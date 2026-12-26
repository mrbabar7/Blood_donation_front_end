// Guided Search: a guided way to discover donors. The seeker compares the request types,
// chooses a blood group and where to look, and sees who can help. A donor chosen here
// opens a request of that type with everything already filled in; for a Streak several
// donors can be chosen at once. Starting a request directly is the job of Seeker Home.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, FlatList, Linking, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import * as Location from "expo-location";
import AppText from "../src/components/AppText";
import BloodGroupPicker from "../src/components/BloodGroupPicker";
import CoachMarks from "../src/components/CoachMarks";
import { DetailHeader, Toggle } from "../src/components/DesignKit";
import DonorRow, { type DonorRowData } from "../src/components/DonorRow";
import Dropdown from "../src/components/Dropdown";
import FadeUp from "../src/components/FadeUp";
import Icon from "../src/components/Icon";
import LifecycleButton from "../src/components/LifecycleButton";
import LifecycleMessage from "../src/components/LifecycleMessage";
import LifecycleMethodCard from "../src/components/LifecycleMethodCard";
import Skeleton from "../src/components/Skeleton";
import { useAvailabilityNotify, type AvailabilityPatch } from "../src/hooks/useAvailabilityNotify";
import { useCoachScroll } from "../src/hooks/useCoachScroll";
import { useLifecycleDiscovery } from "../src/hooks/useLifecycleDiscovery";
import { useSendLimit } from "../src/hooks/useSendLimit";
import { useFeatureFlag } from "../src/context/FeatureFlagContext";
import { useLanguage } from "../src/context/LanguageContext";
import type { TranslationKey } from "../src/i18n/translations";
import { apiError } from "../src/api/client";
import { miscApi } from "../src/api/misc";
import { getDataVersion } from "../src/api/requestSharing";
import { seekerApi } from "../src/api/seeker";
import { pakistanLocations as fallbackLocations, provinces as fallbackProvinces } from "../src/data/pakistanLocations";
import { useDesign } from "../src/theme/redesign";
import { selectAll, selectionCap, tapDonor, type PickedDonor } from "../src/utils/donorSelection";
import { MAX_UNITS } from "../src/utils/lifecycleCampaignModel";
import { lifecycleCardState } from "../src/utils/lifecycleListModel";
import { isStartMethod, METHOD_LOOK, START_METHODS, type StartMethod } from "../src/utils/lifecycleStartMethod";

type Region = { province: string; provinceUr?: string; cities: string[]; citiesUr?: string[] };
type SearchParams = Parameters<typeof seekerApi.searchDonors>[0];
type Where = "near" | "area";
/** What the search screen shows; null while the seeker is still choosing. */
type Phase = null | "searching" | "results" | "error" | "denied" | "no_position";
const NEAR_KM = 30;
const DONORS_AT_ONCE = 30;

export default function GuidedSearch() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const tr = (k: string, vars: Record<string, string | number> = {}) =>
    Object.entries(vars).reduce((s, [name, v]) => s.split(`{${name}}`).join(String(v)), t(k as TranslationKey));
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";
  // From a resting donor's profile ("Find similar donors"): the same blood group in the
  // same area, searched at once.
  const { preBlood, preProvince, preCity, method: methodParam } = useLocalSearchParams<{ preBlood?: string; preProvince?: string; preCity?: string; method?: string }>();
  const liveLocationEnabled = useFeatureFlag("live_location_search");
  const groupCoachRef = useRef<View>(null);
  const typeCoachRef = useRef<View>(null);
  const whereCoachRef = useRef<View>(null);
  const coachScroll = useCoachScroll();

  const [method, setMethod] = useState<StartMethod>(isStartMethod(methodParam) ? methodParam : "simple");
  const [group, setGroup] = useState<string | null>(preBlood ?? null);
  const [whereChoice, setWhere] = useState<Where>(preProvince ? "area" : "near");
  const where: Where = liveLocationEnabled ? whereChoice : "area";
  const [province, setProvince] = useState<string | null>(preProvince ?? null);
  const [city, setCity] = useState<string | null>(preCity ?? null);
  // Compensation-based donors stay hidden unless the seeker switches this on (the backend enforces it).
  const [includeComp, setIncludeComp] = useState(false);

  // Regions from the admin dashboard; the bundled list only when they can't be loaded.
  // Donor records hold the English names, so those are searched for; Urdu names are shown.
  const [locations, setLocations] = useState<Record<string, string[]>>(fallbackLocations);
  const [provinceList, setProvinceList] = useState<string[]>(fallbackProvinces);
  const [urduNames, setUrduNames] = useState<Record<string, string>>({});
  const named = (name: string) => (isRTL && urduNames[name]) || name;
  useEffect(() => {
    miscApi
      .getRegions()
      .then((res) => {
        const regions: Region[] = res.data.regions ?? [];
        if (!regions.length) return;
        setLocations(Object.fromEntries(regions.map((r) => [r.province, r.cities])));
        setProvinceList(regions.map((r) => r.province));
        const names: Record<string, string> = {};
        for (const r of regions) {
          if (r.provinceUr) names[r.province] = r.provinceUr;
          (r.cities || []).forEach((c, i) => {
            if (r.citiesUr?.[i]) names[c] = r.citiesUr[i];
          });
        }
        setUrduNames(names);
      })
      .catch(() => {});
  }, []);

  // ---------------------------------------------------------------- the search
  const [phase, setPhase] = useState<Phase>(null);
  const [donors, setDonors] = useState<DonorRowData[]>([]);
  const [failure, setFailure] = useState("");
  /** The donors chosen for a Streak. */
  const [picked, setPicked] = useState<PickedDonor[]>([]);
  // Only the newest search may write results: a slow earlier answer, or one that comes
  // after the seeker went back, is dropped.
  const seq = useRef(0);
  const last = useRef<{ params: SearchParams; version: number } | null>(null);

  const search = async (at: Where = where) => {
    if (!group || (at === "area" && (!province || !city))) return;
    const mine = ++seq.current;
    const current = () => mine === seq.current;
    setPicked([]);
    setDonors([]);
    setPhase("searching");
    try {
      let params: SearchParams = { bloodType: group, limit: DONORS_AT_ONCE, includeCompensation: includeComp || undefined };
      if (at === "area") params = { ...params, province: province!, district: city! };
      else {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (!current()) return;
        if (status !== "granted") return setPhase("denied");
        let pos: Location.LocationObject;
        try {
          pos = await Location.getCurrentPositionAsync({});
        } catch {
          if (current()) setPhase("no_position");
          return;
        }
        // Only donors with a known position inside the radius
        params = { ...params, userLat: pos.coords.latitude, userLng: pos.coords.longitude, maxDistanceKm: NEAR_KM };
      }
      if (!current()) return;
      const res = await seekerApi.searchDonors(params);
      if (!current()) return;
      last.current = { params, version: getDataVersion() };
      setDonors(res.data.donors ?? []);
      setPhase("results");
    } catch (err) {
      if (!current()) return;
      setFailure(apiError(err).message);
      setPhase("error");
    }
  };
  const searchedAtOnce = useRef(false);
  useEffect(() => {
    if (searchedAtOnce.current || !preBlood || !preProvince || !preCity) return;
    searchedAtOnce.current = true;
    search("area");
  });

  // Back from a profile or a sent request: the donors' buttons may have changed.
  useFocusEffect(
    useCallback(() => {
      const x = last.current;
      if (phase !== "results" || !x || x.version === getDataVersion()) return;
      const mine = seq.current;
      x.version = getDataVersion();
      seekerApi
        .searchDonors(x.params)
        .then((res) => {
          if (mine !== seq.current) return;
          const fresh: DonorRowData[] = res.data.donors ?? [];
          setDonors(fresh);
          setPicked((cur) => cur.filter((p) => fresh.some((y) => y._id === p.id && canAsk(y))));
        })
        .catch(() => {});
    }, [phase]),
  );

  const change = useCallback(() => {
    seq.current += 1;
    setPhase(null);
    setPicked([]);
  }, []);
  const leave = useCallback(() => {
    seq.current += 1;
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/home");
  }, [router]);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (phase) change();
        else leave();
        return true;
      });
      return () => sub.remove();
    }, [phase, change, leave]),
  );

  // "Notify me when available" on resting donors
  const patchAvailability = useCallback((id: string, patch: AvailabilityPatch) => setDonors((cur) => cur.map((x) => (x._id === id ? { ...x, ...patch } : x))), []);
  const availability = useAvailabilityNotify(patchAvailability);

  // ---------------------------------------------------------------- choosing donors for a Streak
  const searchedCity = where === "area" ? city : null;
  const lifecycleButtons = useLifecycleDiscovery(method, searchedCity);
  const { limit } = useSendLimit(picked.length);
  const cap = selectionCap(MAX_UNITS, limit?.remaining ?? null);
  const eligible = donors.filter(canAsk).map((x) => ({ id: x._id, name: x.fullName }));
  const many = method === "streak";
  const full = picked.length >= cap;
  const [capNote, setCapNote] = useState(false);
  const toggle = (x: DonorRowData) => {
    const r = tapDonor(picked, { id: x._id, name: x.fullName }, cap);
    setCapNote(r.full);
    setPicked(r.list);
  };
  const allPicked = eligible.length > 0 && (full || eligible.every((x) => picked.some((p) => p.id === x.id)));
  const goOn = () =>
    router.push({ pathname: "/lifecycle/new", params: { method, bloodGroup: group!, donors: JSON.stringify(picked), ...(searchedCity ? { city: searchedCity } : {}) } } as any);

  const placeName = where === "near" ? t("gsNearPlace") : city ? named(city) : "";
  const bar = { borderTopWidth: 1, borderTopColor: d.divider, backgroundColor: d.surface, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12 + insets.bottom, gap: 8 } as const;

  // ================================================================ the donors
  if (phase) {
    const toArea = () => {
      setWhere("area");
      change();
    };
    const state =
      phase === "error" ? (
        <LifecycleMessage testID="gs-error" symbol="error" title={t("gsSearchFailedTitle")} body={failure} action={{ label: t("retryLabel"), onPress: () => search() }} />
      ) : phase === "denied" ? (
        <LifecycleMessage testID="gs-denied" symbol="locationOn" title={t("gsDeniedTitle")} body={t("gsDeniedBody")} action={{ label: t("permOpenSettings"), onPress: () => Linking.openSettings().catch(() => {}) }} />
      ) : phase === "no_position" ? (
        <LifecycleMessage testID="gs-no-position" symbol="locationOn" title={t("couldntGetLocationTitle")} body={t("gsNoPositionBody")} action={{ label: t("retryLabel"), onPress: () => search() }} />
      ) : phase === "results" && !donors.length ? (
        <LifecycleMessage testID="gs-empty" symbol="search" title={tr("gsEmptyTitle", { group: `\u200E${group}\u200E` })} body={t(where === "near" ? "gsEmptyNear" : "gsEmptyArea")} action={{ label: t("gsChangeSearch"), onPress: change }} />
      ) : null;
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("gsResultsTitle")} onBack={change} />
        <FlatList
          data={phase === "results" ? donors : []}
          extraData={[picked, availability.busy]}
          keyExtractor={(x) => x._id}
          contentContainerStyle={{ padding: 16, paddingBottom: 24 + insets.bottom }}
          ListHeaderComponent={
            <View style={{ gap: 12, marginBottom: 14 }}>
              {/* What was searched for, and the way to change it */}
              <View testID="gs-summary" style={{ flexDirection: row, alignItems: "center", gap: 12, backgroundColor: d.surface, borderWidth: 1, borderColor: d.border, borderRadius: 18, padding: 14 }}>
                <View style={{ minWidth: 48, height: 48, borderRadius: 16, paddingHorizontal: 8, backgroundColor: d.redTint, alignItems: "center", justifyContent: "center" }}>
                  <AppText mono variant="body" weight="bold" style={{ color: d.red }}>{`\u200E${group}\u200E`}</AppText>
                </View>
                <View style={{ flex: 1 }}>
                  <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: align }}>{placeName}</AppText>
                  <AppText testID="gs-count" accessibilityLiveRegion="polite" variant="caption" style={{ color: d.text2, textAlign: align }}>
                    {[tr(METHOD_LOOK[method].name), phase === "searching" ? t("searchingDonors") : phase === "results" ? (donors.length === 1 ? t("gsFoundOne") : tr("gsFoundN", { n: donors.length })) : ""].filter(Boolean).join(" · ")}
                  </AppText>
                </View>
                <LifecycleButton testID="gs-change" label={t("lc2ChangeLocation")} onPress={change} />
              </View>
              {phase === "results" && donors.length ? (
                <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
                  <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align, flex: 1 }}>{t(many ? "gsPickMany" : "gsPickOne")}</AppText>
                  {many && eligible.length ? (
                    <LifecycleButton
                      testID={allPicked ? "gs-clear-all" : "gs-select-all"}
                      label={t(allPicked ? "selClear" : "selAll")}
                      disabled={!allPicked && !cap}
                      onPress={() => { setCapNote(false); setPicked(allPicked ? [] : selectAll(picked, eligible, cap)); }}
                    />
                  ) : null}
                </View>
              ) : null}
            </View>
          }
          renderItem={({ item, index }) => (
            <FadeUp delay={Math.min(index, 8) * 45}>
              <DonorRow
                donor={item}
                districtLabel={named(item.district)}
                onPress={() => lifecycleButtons.onViewProfile(item)}
                onToggleAvailabilityNotify={availability.toggle}
                availabilityBusy={!!availability.busy[item._id]}
                lifecycle={lifecycleButtons}
                select={many ? { on: picked.some((x) => x.id === item._id), toggle } : undefined}
              />
            </FadeUp>
          )}
          ListEmptyComponent={
            phase === "searching" ? (
              <View testID="gs-searching" accessible accessibilityLabel={t("searchingDonors")} style={{ gap: 12 }}>
                {[0, 1, 2, 3].map((i) => (
                  <View key={i} style={{ backgroundColor: d.surface, borderWidth: 1, borderColor: d.border, borderRadius: 22, padding: 14, gap: 14 }}>
                    <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
                      <Skeleton width={46} height={46} radius={23} />
                      <View style={{ flex: 1, gap: 8 }}>
                        <Skeleton width="55%" height={15} />
                        <Skeleton width="80%" height={11} />
                      </View>
                    </View>
                    <Skeleton height={40} radius={20} />
                  </View>
                ))}
              </View>
            ) : (
              <View style={{ gap: 4 }}>
                {state}
                {where === "near" ? <LifecycleButton testID="gs-to-area" label={t("gsSearchArea")} onPress={toArea} style={{ alignSelf: "center", paddingHorizontal: 24 }} /> : null}
              </View>
            )
          }
        />
        {many && phase === "results" && eligible.length ? (
          <View testID="gs-picked-bar" style={bar}>
            <AppText testID="gs-picked-count" accessibilityLiveRegion="polite" variant="label" weight="semibold" style={{ color: capNote ? d.warnText : d.ink, textAlign: "center" }}>
              {capNote ? (cap < MAX_UNITS ? tr("selLimit", { n: cap }) : tr("gsMaxDonors", { n: MAX_UNITS })) : picked.length === 0 ? t("gsPickedNone") : picked.length === 1 ? t("gsPickedOne") : tr("gsPickedN", { n: picked.length })}
            </AppText>
            <LifecycleButton testID="gs-continue" kind="primary" label={t("gsContinue")} disabled={!picked.length} onPress={goOn} style={{ minHeight: 50 }} />
          </View>
        ) : null}
        {availability.ui}
      </View>
    );
  }

  // ================================================================ the guide
  const why = !group ? t("newNeedGroup") : where === "area" && !province ? t("gsNeedProvince") : where === "area" && !city ? t("gsNeedCity") : null;
  const heading = (n: number, title: string, hint: string) => (
    <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: d.teal, alignItems: "center", justifyContent: "center" }}>
        <AppText variant="label" weight="bold" maxFontSizeMultiplier={1} style={{ color: d.onTeal }}>{String(n)}</AppText>
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="body" weight="bold" accessibilityRole="header" style={{ color: d.ink, textAlign: align }}>{title}</AppText>
        <AppText variant="caption" style={{ color: d.text2, textAlign: align }}>{hint}</AppText>
      </View>
    </View>
  );
  const box = { backgroundColor: d.surface, borderWidth: 1, borderColor: d.border, borderRadius: 18, padding: 14, gap: 12 } as const;
  const cities = province ? locations[province] ?? [] : [];

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("guidedSearchLabel")} onBack={leave} />
      <ScrollView {...coachScroll.props} contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 22 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={{ borderRadius: 24, overflow: "hidden", padding: 18, flexDirection: row, alignItems: "center", gap: 14, borderWidth: 1, borderColor: d.border }}>
          <LinearGradient pointerEvents="none" colors={d.dark ? ["#0F2B27", d.surface] : ["#C9EEE5", "#F6FCFA"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          <View style={{ flex: 1, gap: 4 }}>
            <AppText variant="h2" weight="bold" style={{ color: d.ink, textAlign: align }}>{t("gsIntroTitle")}</AppText>
            <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{t("gsIntroBody")}</AppText>
          </View>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: d.surface, alignItems: "center", justifyContent: "center" }}>
            <Icon name="compass-outline" size={28} color={d.teal} />
          </View>
        </View>

        <View ref={typeCoachRef} collapsable={false} testID="gs-method-step" style={{ gap: 12 }}>
          {heading(1, t("gsTypeTitle"), t("gsTypeHint"))}
          <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
            {START_METHODS.map((m) => <LifecycleMethodCard key={m} method={m} selected={m === method} testID={`gs-method-${m}`} onPress={() => setMethod(m)} />)}
          </View>
        </View>

        <View ref={groupCoachRef} collapsable={false} style={{ gap: 12 }}>
          {heading(2, t("gsGroupTitle"), t("gsGroupHint"))}
          <View style={box}><BloodGroupPicker value={group} onChange={setGroup} /></View>
        </View>

        <View ref={whereCoachRef} collapsable={false} style={{ gap: 12 }}>
          {heading(3, t("gsWhereTitle"), t("gsWhereHint"))}
          <View style={box}>
            {liveLocationEnabled ? (
              <View accessibilityRole="radiogroup" style={{ flexDirection: row, backgroundColor: d.track, borderRadius: 999, padding: 4 }}>
                {(["near", "area"] as const).map((w) => {
                  const on = w === where;
                  return (
                    <Pressable
                      key={w}
                      testID={`gs-where-${w}`}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on, checked: on }}
                      onPress={() => setWhere(w)}
                      style={{ flex: 1, flexDirection: row, minHeight: 44, borderRadius: 999, alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 8, backgroundColor: on ? d.surface : "transparent" }}
                    >
                      <Icon name={w === "near" ? "navigate-outline" : "map-outline"} size={16} color={on ? d.teal : d.text2} />
                      <AppText variant="label" weight="bold" style={{ color: on ? d.teal : d.text2, flexShrink: 1, textAlign: "center" }}>{t(w === "near" ? "gsWhereNear" : "gsWhereArea")}</AppText>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {where === "near" ? (
              <FadeUp key="near" style={{ flexDirection: row, gap: 10, alignItems: "center" }}>
                <Icon symbol="locationOn" size={22} color={d.teal} />
                <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align, flex: 1 }}>{t("gsNearBody")}</AppText>
              </FadeUp>
            ) : (
              <FadeUp key="area" style={{ gap: 10 }}>
                <Dropdown
                  compact
                  label={t("gsProvince")}
                  value={province ? named(province) : null}
                  options={provinceList.map(named)}
                  onSelect={(v) => {
                    const match = provinceList.find((p) => named(p) === v) ?? v;
                    if (match === province) return;
                    setProvince(match);
                    setCity(null); // a city belongs to one province
                  }}
                />
                <Dropdown
                  compact
                  disabled={!province}
                  label={province ? t("gsCity") : t("gsSelectProvinceFirst")}
                  value={city ? named(city) : null}
                  options={cities.map(named)}
                  onSelect={(v) => setCity(cities.find((c) => named(c) === v) ?? v)}
                />
              </FadeUp>
            )}
            <View style={{ flexDirection: row, alignItems: "center", gap: 12, borderTopWidth: 1, borderTopColor: d.divider, paddingTop: 12 }}>
              <AppText variant="bodySmall" style={{ color: d.ink, textAlign: align, flex: 1 }}>{t("showCompensationDonors")}</AppText>
              <Toggle value={includeComp} onChange={setIncludeComp} />
            </View>
          </View>
        </View>
      </ScrollView>
      <View style={bar}>
        <AppText testID="gs-search-line" variant="caption" style={{ color: why ? d.muted : d.text2, textAlign: "center" }}>
          {why ?? [tr(METHOD_LOOK[method].name), `\u200E${group}\u200E`, placeName].join(isRTL ? "\u200F · \u200F" : " · ")}
        </AppText>
        <LifecycleButton testID="gs-search" kind="primary" label={t("gsFindDonors")} disabled={!!why} onPress={() => search()} style={{ minHeight: 50 }} />
      </View>
      <CoachMarks
        active
        screen="guided-search"
        scroller={coachScroll.scroller}
        steps={[
          { title: t("coachGuidedTypeTitle"), description: t("coachGuidedTypeBody"), target: typeCoachRef },
          { title: t("coachGuidedBloodTitle"), description: t("coachGuidedBloodBody"), target: groupCoachRef },
          { title: t("coachGuidedWhereTitle"), description: t("coachGuidedWhereBody"), target: whereCoachRef },
        ]}
      />
    </View>
  );
}

/** A donor this seeker can send a request to now, as the server says. */
function canAsk(x: DonorRowData) {
  return lifecycleCardState(x, Date.now()) === "send";
}
