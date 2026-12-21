import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View, Text, ScrollView, Pressable, StyleSheet, KeyboardAvoidingView, Platform, BackHandler } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as Location from "expo-location";
import { bloodGroups } from "../src/theme/tokens";
import { Card as DCard, DetailHeader, LargeButton, SectionLabel, Toggle } from "../src/components/DesignKit";
import Dropdown from "../src/components/Dropdown";
import DonorRow from "../src/components/DonorRow";
import { useLifecycleDiscovery } from "../src/hooks/useLifecycleDiscovery";
import { getStartMethod, isStartMethod, setStartMethod, START_METHODS, type StartMethod } from "../src/utils/lifecycleStartMethod";
import SeekerCoachMarks from "../src/components/SeekerCoachMarks";
import { useAvailabilityNotify, AvailabilityPatch } from "../src/hooks/useAvailabilityNotify";
import AppModal from "../src/components/AppModal";
import { seekerApi } from "../src/api/seeker";
import { miscApi } from "../src/api/misc";
import { pakistanLocations as fallbackLocations, provinces as fallbackProvinces } from "../src/data/pakistanLocations";
import { apiError } from "../src/api/client";
import { useFeatureFlag } from "../src/context/FeatureFlagContext";
import { useAuth } from "../src/context/AuthContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";
import { useDonorRequests } from "../src/context/DonorRequestsContext";
import { useDesign } from "../src/theme/redesign";
import { F } from "../src/theme/fonts";
import { textStyle, textScale } from "../src/theme/typography";
import Icon from "../src/components/Icon";

type Donor = {
  _id: string;
  fullName: string;
  bloodType: string;
  district: string;
  isAvailable: boolean;
  distanceKm?: number | null;
  distanceBand?: string | null;
  requestStatus?: string | null;
  requestId?: string | null;
  donorType?: "VOLUNTARY" | "COMPENSATION";
  badge?: "VOLUNTARY_HERO" | null;
  // Resting donors: UTC instant they return + whether this seeker asked to be notified.
  isResting?: boolean;
  nextAvailableDate?: string | null;
  daysRemaining?: number;
  isSubscribed?: boolean;
};
type Region = { province: string; provinceUr?: string; cities: string[]; citiesUr?: string[] };

// Same selectable chip as the Seeker Home quick-search row (40px, radius 10,
// teal when selected).
function GroupChip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  const d = useDesign();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? d.buttonBottom : d.surface, borderColor: selected ? d.buttonBottom : d.border, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <Text style={{ fontFamily: selected ? F.monoSemi : F.monoMed, ...textScale("body"), color: selected ? "#FFFFFF" : d.ink }}>{label}</Text>
    </Pressable>
  );
}

export default function GuidedSearch() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const lifecycleButtons = useLifecycleDiscovery();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const bloodGroupCoachRef = useRef<View>(null);
  const liveLocationCoachRef = useRef<View>(null);
  const manualAreaCoachRef = useRef<View>(null);
  // Optional presets (from a resting donor's profile -> "Find similar donors"):
  // same blood group in the same area, searched immediately.
  const { preBlood, preProvince, preCity, method: methodParam } = useLocalSearchParams<{ preBlood?: string; preProvince?: string; preCity?: string; method?: string }>();
  // New engine: the method step comes first (UI/UX D, boards 07, 09); Send request on a
  // result then opens the New request flow with this method preselected.
  const [method, setMethodState] = useState<StartMethod>(() => (isStartMethod(methodParam) ? methodParam : getStartMethod() ?? "simple"));
  const chooseMethod = (m: StartMethod) => {
    setMethodState(m);
    setStartMethod(m);
  };
  useEffect(() => {
    if (lifecycleButtons) setStartMethod(method);
  }, [lifecycleButtons, method]);
  const liveLocationEnabled = useFeatureFlag("live_location_search");
  const { notifying, mergeStatuses, sendDirectRequest, clearPendingNotify } = useDonorRequests();
  const align = isRTL ? ("right" as const) : ("left" as const);
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);

  // Real backend-driven region list (admin dashboard's "Regions & Cities" screen
  // controls this directly) — falls back to the static bundled list only if the
  // network call fails, so the screen never breaks offline.
  const [locations, setLocations] = useState<Record<string, string[]>>(fallbackLocations);
  const [provinceList, setProvinceList] = useState<string[]>(fallbackProvinces);
  // Urdu display names, keyed by the English name (the English name stays the
  // actual value used for search — donor records only store English
  // province/city, so matching must keep using that). Empty until the
  // backend regions include a Urdu translation for that entry.
  const [provinceLabels, setProvinceLabels] = useState<Record<string, string>>({});
  const [cityLabels, setCityLabels] = useState<Record<string, string>>({});

  // Urdu label if one exists and Urdu is selected, otherwise the original
  // English name — so untranslated regions still show something sensible.
  const label = (name: string | null, map: Record<string, string>) => {
    if (!name) return name;
    if (name === "Near you") return t("nearYouLabel");
    if (name === "within 30km") return t("within30kmLabel");
    return isRTL && map[name] ? map[name] : name;
  };

  const [province, setProvince] = useState<string | null>(null);
  const [city, setCity] = useState<string | null>(null);
  const [group, setGroup] = useState<string | null>(null);
  const [results, setResults] = useState<Donor[] | null>(null);
  // What the CURRENT results were searched for (header text). Kept apart from the
  // province/city dropdown state so a live-location search never touches the form.
  const [resultsFor, setResultsFor] = useState<{ group: string; province: string; city: string } | null>(null);
  // Only the newest search may write results: a slow earlier response (or one that
  // finishes after the seeker went back) is dropped.
  const searchSeq = useRef(0);
  // Which search path is running. ONE action at a time: only that path's button shows a spinner,
  // the other stays idle (just disabled) and cannot start a second search. `actionRef` mirrors the
  // state so a fast double tap is rejected before React re-renders.
  const [action, setActionState] = useState<"location" | "area" | null>(null);
  const actionRef = useRef<"location" | "area" | null>(null);
  const setAction = (a: "location" | "area" | null) => {
    actionRef.current = a;
    setActionState(a);
  };
  const locating = action === "location";
  const loading = action === "area";
  // Compensation-based donors stay hidden unless the seeker switches this on (the backend enforces it).
  const [includeComp, setIncludeComp] = useState(false);

  // Notify feedback on the donors list (per-card loading lives in the shared
  // DonorRequests layer; this is only the failure / "add address" messaging).
  const [errorModal, setErrorModal] = useState<{ title: string; message: string } | null>(null);
  const [addressPromptVisible, setAddressPromptVisible] = useState(false);

  useEffect(() => {
    miscApi.getRegions().then((res) => {
      const regions: Region[] = res.data.regions ?? [];
      if (regions.length > 0) {
        const map = Object.fromEntries(regions.map((r) => [r.province, r.cities]));
        setLocations(map);
        setProvinceList(regions.map((r) => r.province));

        const pLabels: Record<string, string> = {};
        const cLabels: Record<string, string> = {};
        regions.forEach((r) => {
          if (r.provinceUr) pLabels[r.province] = r.provinceUr;
          (r.cities || []).forEach((c, i) => {
            const cUr = r.citiesUr?.[i];
            if (cUr) cLabels[c] = cUr;
          });
        });
        setProvinceLabels(pLabels);
        setCityLabels(cLabels);
      }
    }).catch(() => {
      // Backend unreachable or no regions seeded yet — keep the bundled fallback list.
    });
  }, []);

  const failSearch = (err: unknown) =>
    setErrorModal({ title: t("gsSearchFailedTitle"), message: apiError(err).message });

  // Option 1 - current location, fixed 30 km radius. Needs a blood group; goes
  // straight to the results (no intermediate step).
  const searchByLocation = async () => {
    if (!group) return alert(t("pickBloodGroupTitle"), t("pickBloodGroupBody"));
    if (actionRef.current) return;
    const seq = ++searchSeq.current;
    setAction("location");
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        alert(t("permissionNeededTitle"), t("locationAccessBody"));
        return;
      }
      let pos: Location.LocationObject;
      try {
        pos = await Location.getCurrentPositionAsync({});
      } catch {
        alert(t("couldntGetLocationTitle"), t("couldntGetLocationBody"));
        return;
      }
      if (seq !== searchSeq.current) return;
      // Strict radius: only donors with a known position inside 30 km (no area fallback).
      const res = await seekerApi.searchDonors({
        bloodType: group,
        userLat: pos.coords.latitude,
        userLng: pos.coords.longitude,
        maxDistanceKm: 30,
        includeCompensation: includeComp || undefined,
        limit: 30,
      });
      if (seq !== searchSeq.current) return;
      setResultsFor({ group, province: "Near you", city: "within 30km" });
      setResults(res.data.donors ?? []);
    } catch (err) {
      if (seq === searchSeq.current) failSearch(err);
    } finally {
      // Only clear the flag this run owns (a newer run / closeResults may have taken over).
      if (seq === searchSeq.current) setAction(null);
    }
  };

  useEffect(() => {
    if (!preBlood || !preProvince || !preCity) return;
    setGroup(preBlood);
    setProvince(preProvince);
    setCity(preCity);
    setAction("area");
    const seq = ++searchSeq.current;
    seekerApi
      .searchDonors({ province: preProvince, district: preCity, bloodType: preBlood, availableOnly: true, limit: 30, includeCompensation: includeComp || undefined })
      .then((res) => {
        if (seq !== searchSeq.current) return;
        setResultsFor({ group: preBlood, province: preProvince, city: preCity });
        setResults(res.data.donors ?? []);
      })
      .catch(() => {})
      .finally(() => {
        if (seq === searchSeq.current) setAction(null);
      });
  }, [preBlood, preProvince, preCity]);

  // Option 2 - exact province + city (no radius anywhere).
  const search = async () => {
    if (!province || !city || !group || actionRef.current) return;
    const seq = ++searchSeq.current;
    setAction("area");
    try {
      const res = await seekerApi.searchDonors({ province, district: city, bloodType: group, limit: 30, includeCompensation: includeComp || undefined });
      if (seq !== searchSeq.current) return;
      setResultsFor({ group, province, city });
      setResults(res.data.donors ?? []);
    } catch (err) {
      if (seq === searchSeq.current) failSearch(err);
    } finally {
      if (seq === searchSeq.current) setAction(null);
    }
  };

  // Leaving the results view: any search still in flight must not bring it back.
  const closeResults = useCallback(() => {
    searchSeq.current++;
    setAction(null);
    setResults(null);
    setResultsFor(null);
  }, []);

  // Shared request status overlaid on this list's own fetch, so a request sent
  // from here or from a Donor Profile is reflected on every card at once.
  const shownResults = useMemo(() => (results ? mergeStatuses(results) : null), [results, mergeStatuses]);

  // "Notify me when available" on resting cards: apply the server-confirmed
  // change to this screen's own result list.
  const patchAvailability = useCallback(
    (donorId: string, patch: AvailabilityPatch) =>
      setResults((prev) => (prev ? prev.map((x) => (x._id === donorId ? { ...x, ...patch } : x)) : prev)),
    [],
  );
  const availability = useAvailabilityNotify(patchAvailability);

  const notify = async (donorId: string, bloodType: string) => {
    const result = await sendDirectRequest(donorId, bloodType);
    if (result.ok) return; // card flips to "Notified" through the shared state
    if (result.requiresAddress) {
      setAddressPromptVisible(true);
      return;
    }
    if (!result.message) return; // duplicate tap while this card was already sending
    setErrorModal({ title: t("couldNotSendRequest"), message: result.message });
  };

  const goHome = useCallback(() => {
    // Invalidate any search still in flight before leaving setup.
    searchSeq.current++;
    actionRef.current = null;
    setActionState(null);
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/home");
  }, [router]);

  // Match the header arrow exactly: on the results view Android back returns to
  // Guided Search setup; on setup it returns to the Home screen.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (results !== null) {
          closeResults();
          return true;
        }
        goHome();
        return true;
      });
      return () => sub.remove();
    }, [results, closeResults, goHome]),
  );
  const pillLabel = (name: string, map: Record<string, string>) => label(name, map) ?? name;

  // ---------------------------------------------------------------- Donors list
  if (shownResults) {
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader
          title={`${resultsFor?.group ?? group} ${t("donorsIn")} ${label(resultsFor?.city ?? city, cityLabels)}`}
          subtitle={`${label(resultsFor?.province ?? province, provinceLabels)} → ${label(resultsFor?.city ?? city, cityLabels)} → ${resultsFor?.group ?? group} · ${shownResults.length} ${t("foundLabel")}`}
          onBack={closeResults}
        />
        <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 18, paddingBottom: 40 + insets.bottom }} showsVerticalScrollIndicator={false}>
          {shownResults.length === 0 ? (
            <DCard style={{ alignItems: "center", paddingVertical: 30, paddingHorizontal: 16 }}>
              <Icon name="search-outline" size={30} tone="secondary" style={{ marginBottom: 10 }} />
              <Text style={{ ...textStyle("body"), color: d.text2, textAlign: "center" }}>{t("noDonorsExactCombo")}</Text>
            </DCard>
          ) : (
            shownResults.map((donor, i) => (
              <DonorRow
                key={donor._id}
                donor={donor}
                index={i}
                total={shownResults.length}
                districtLabel={label(donor.district, cityLabels) ?? donor.district}
                notifying={!!notifying[donor._id]}
                onNotify={notify}
                onPress={() => router.push({ pathname: "/donor-profile/[id]", params: { id: donor._id } })}
                onChat={(requestId) => router.push({ pathname: "/chat/[requestId]", params: { requestId } })}
                // Completing a donation (with its rating) is done from Seeker
                // Home; from here the card opens the donor's profile instead.
                onComplete={() => router.push({ pathname: "/donor-profile/[id]", params: { id: donor._id } })}
                onToggleAvailabilityNotify={availability.toggle}
                availabilityBusy={!!availability.busy[donor._id]}
                lifecycle={lifecycleButtons}
              />
            ))
          )}
        </ScrollView>

        <AppModal
          visible={addressPromptVisible}
          onClose={() => { setAddressPromptVisible(false); clearPendingNotify(); }}
          tone="warning"
          icon="location-outline"
          title={t("addressRequiredTitle")}
          message={t("addressRequiredBody")}
          buttons={[
            { label: t("cancelLabel"), variant: "outline", onPress: () => { setAddressPromptVisible(false); clearPendingNotify(); } },
            {
              label: t("addAddressAction"),
              onPress: () => {
                setAddressPromptVisible(false);
                router.push({ pathname: "/manage-addresses", params: { openForm: "1" } });
              },
            },
          ]}
        />
        <AppModal
          visible={!!errorModal}
          onClose={() => setErrorModal(null)}
          tone="danger"
          title={errorModal?.title ?? ""}
          message={errorModal?.message}
        />
        {availability.ui}
      </View>
    );
  }

  // -------------------------------------------------------------- Guided Search
  const sectionHeader = (text: string, extra?: object) => (
    <View style={[styles.sectionLine, { flexDirection: rowDir }, extra]}>
      <SectionLabel>{text}</SectionLabel>
      <View style={[styles.hairline, { backgroundColor: d.divider }, isRTL ? { marginRight: 10 } : { marginLeft: 10 }]} />
    </View>
  );
  const areaReady = !!group && !!province && !!city;
  const busy = loading || locating;

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("findNearbyDonors")} onBack={goHome} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 18, paddingBottom: 40 + insets.bottom }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {lifecycleButtons ? (
            <View testID="gs-method-step" style={{ marginBottom: 18 }}>
              {sectionHeader(t("lc2NewMethod"))}
              {START_METHODS.map((m) => {
                const on = m === method;
                return (
                  <Pressable
                    key={m}
                    testID={`gs-method-${m}`}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    onPress={() => chooseMethod(m)}
                    style={{ borderWidth: on ? 2 : 1, borderColor: on ? d.teal : d.border, backgroundColor: d.surface, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, minHeight: 44, marginBottom: 8 }}
                  >
                    <Text style={{ ...textStyle("body"), fontFamily: F.sansSemi, color: d.ink, textAlign: align }}>
                      {t(m === "simple" ? "lc2MethodSimple" : m === "streak" ? "lc2MethodStreak" : "lc2MethodAppointment")}
                    </Text>
                    <Text style={{ ...textStyle("bodySmall"), color: d.text2, textAlign: align }}>
                      {t(m === "simple" ? "lc2MethodSimpleDesc" : m === "streak" ? "lc2MethodStreakDesc" : "lc2MethodAppointmentDesc")}
                    </Text>
                  </Pressable>
                );
              })}
              {method === "appointment" ? (
                <Text style={{ ...textStyle("caption"), color: d.muted, textAlign: align }}>{t("lc2StartAppointmentNote")}</Text>
              ) : null}
            </View>
          ) : null}
          <SectionLabel style={{ marginBottom: 12 }}>{t("gsChangeYourFilters")}</SectionLabel>
          {/* Compensation-based donors: off unless the seeker switches it on; applies to BOTH search paths. */}
          <View style={{ flexDirection: rowDir, alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
            <Text style={[styles.intro, { color: d.ink, textAlign: align, flex: 1, marginBottom: 0 }, isRTL ? { marginLeft: 14 } : { marginRight: 14 }]}>{t("showCompensationDonors")}</Text>
            <Toggle value={includeComp} onChange={setIncludeComp} />
          </View>

          {/* The ONE blood-group selector, shared by both options below. */}
          {sectionHeader(t("gsBloodGroup"))}
          <View ref={bloodGroupCoachRef} collapsable={false} style={styles.chipGrid}>
            {bloodGroups.map((g) => (
              <GroupChip key={g} label={g} selected={group === g} onPress={() => setGroup(g)} />
            ))}
          </View>

          {/* Option 1: current location, 30 km. */}
          {liveLocationEnabled && (
            <>
              {sectionHeader(t("gsOptionLocation"), { marginTop: 16 })}
              <View ref={liveLocationCoachRef} collapsable={false}>
              <DCard style={styles.optionCard}>
                <View style={{ flexDirection: rowDir, alignItems: "center", marginBottom: 8 }}>
                  <Icon symbol="locationOn" size="medium" tone="secondary" />
                  <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }, isRTL ? { marginRight: 8 } : { marginLeft: 8 }]}>{t("gsLocationCardTitle")}</Text>
                </View>
                <Text style={[styles.cardBody, { color: d.text2, textAlign: align }]}>{t("gsLocationCardBody")}</Text>
                <LargeButton
                  label={locating ? t("gettingLocation") : t("gsUseMyLocation")}
                  icon={<Icon symbol="locationOn" size="medium" tone="white" />}
                  onPress={searchByLocation}
                  loading={locating}
                  disabled={busy && !locating}
                  style={{ marginTop: 14 }}
                />
              </DCard>
              </View>
            </>
          )}

          {/* Option 2: exact province + city. No radius. */}
          {sectionHeader(t("gsOptionArea"), { marginTop: 16 })}
          <View ref={manualAreaCoachRef} collapsable={false}>
          <DCard style={styles.optionCard}>
            <Dropdown
              compact
              label={t("gsProvince")}
              value={province ? pillLabel(province, provinceLabels) : null}
              options={provinceList.map((p) => pillLabel(p, provinceLabels))}
              onSelect={(v) => {
                const match = provinceList.find((p) => pillLabel(p, provinceLabels) === v) ?? v;
                if (match !== province) {
                  setProvince(match);
                  setCity(null); // a city belongs to one province
                }
              }}
            />
            <View style={{ marginTop: 12 }}>
              {/* City lists can run into the hundreds, so this stays the searchable Dropdown. Disabled until a province is chosen. */}
              <Dropdown
                compact
                disabled={!province}
                label={province ? t("gsCity") : t("gsSelectProvinceFirst")}
                value={city ? pillLabel(city, cityLabels) : null}
                options={(province ? locations[province] ?? [] : []).map((c) => pillLabel(c, cityLabels))}
                onSelect={(v) => {
                  const match = (province ? locations[province] ?? [] : []).find((c) => pillLabel(c, cityLabels) === v) ?? v;
                  setCity(match);
                }}
              />
            </View>
            {areaReady && (
              <LargeButton
                label={loading ? t("searchingDonors") : t("gsShowDonorsIn").replace("{group}", group as string).replace("{city}", pillLabel(city as string, cityLabels))}
                onPress={search}
                loading={loading}
                disabled={busy && !loading}
                style={{ marginTop: 16 }}
              />
            )}
          </DCard>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <SeekerCoachMarks
        active
        storageKey={`@blood-donation/coach/guided-search/${user?.userId ?? "guest"}`}
        steps={[
          { title: t("coachGuidedBloodTitle"), description: t("coachGuidedBloodBody"), targetRef: bloodGroupCoachRef },
          { title: t("coachGuidedLiveTitle"), description: t("coachGuidedLiveBody"), targetRef: liveLocationCoachRef },
          { title: t("coachGuidedManualTitle"), description: t("coachGuidedManualBody"), targetRef: manualAreaCoachRef },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { ...textStyle("body"), marginBottom: 18 },
  cardTitle: { ...textStyle("button"), flex: 1 },
  cardBody: { ...textStyle("body") },
  sectionLine: { alignItems: "center", marginBottom: 10 },
  hairline: { flex: 1, height: 1 },
  chipGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10, marginBottom: 8 },
  optionCard: { padding: 19, borderRadius: 24, marginTop: 2 },
  chip: { width: "23%", height: 54, minWidth: 0, borderRadius: 16, borderWidth: 1.2, paddingHorizontal: 4, flexDirection: "row", alignItems: "center", justifyContent: "center" },
});
