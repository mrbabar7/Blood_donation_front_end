// Guided Search: a guided way to discover donors. The seeker compares the request types,
// chooses a blood group and where to look, and sees who can help. A donor chosen here
// opens a request of that type with everything already filled in. For a Streak or an
// Appointment the units are set here too, with one donor chosen for each, all at once if
// wanted; nothing is sent before the review. Starting a request directly is the job of Seeker Home.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import LifecycleMoreDonors from "../src/components/LifecycleMoreDonors";
import LifecycleUnitSlots, { UnitProgress } from "../src/components/LifecycleUnitSlots";
import Skeleton from "../src/components/Skeleton";
import UnitCounter from "../src/components/UnitCounter";
import { useAvailabilityNotify, type AvailabilityPatch } from "../src/hooks/useAvailabilityNotify";
import { useCoachScroll } from "../src/hooks/useCoachScroll";
import { useDonorPages } from "../src/hooks/useDonorPages";
import { useDonorPicking } from "../src/hooks/useDonorPicking";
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
import { DONOR_PAGE } from "../src/utils/donorPager";
import type { PickedDonor } from "../src/utils/donorSelection";
import { MAX_UNITS, MIN_UNITS } from "../src/utils/lifecycleCampaignModel";
import { lifecycleCardState } from "../src/utils/lifecycleListModel";
import { isStartMethod, METHOD_LOOK, START_METHODS, type StartMethod } from "../src/utils/lifecycleStartMethod";

type Region = { province: string; provinceUr?: string; cities: string[]; citiesUr?: string[] };
type SearchParams = Parameters<typeof seekerApi.nearbyDonors>[0];
type Where = "near" | "area";
/** What the search screen shows; null while the seeker is still choosing. */
type Phase = null | "locating" | "denied" | "no_position" | "donors";
const NEAR_KM = 30;
/** Standing still, within about 100 m, is the same search. */
const round = (x: number) => Math.round(x * 1000) / 1000;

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
  const [streakUnits, setStreakUnits] = useState(MIN_UNITS);
  const [apptUnits, setApptUnits] = useState(1);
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
  /** What the donors on screen were searched for. Another search starts another list. */
  const [params, setParams] = useState<SearchParams | null>(null);
  const list = useDonorPages<DonorRowData>(params && JSON.stringify(params), async (cursor, signal) => {
    const { data } = await seekerApi.nearbyDonors({ ...params!, limit: DONOR_PAGE, cursor: cursor ?? undefined }, signal);
    return { donors: data.donors ?? [], nextCursor: data.pagination?.nextCursor ?? null };
  });
  const { donors, status, refresh, patch } = list;
  /** One donor per unit, for a Streak and an Appointment. */
  const [picked, setPicked] = useState<PickedDonor[]>([]);
  // Only the newest search may go on: a position that comes after the seeker went back,
  // or searched for something else, is dropped.
  const seq = useRef(0);
  const readAt = useRef(0);

  const search = async (at: Where = where) => {
    if (!group || (at === "area" && (!province || !city))) return;
    const mine = ++seq.current;
    const current = () => mine === seq.current;
    let next: SearchParams = { bloodType: group, includeCompensation: includeComp || undefined };
    if (at === "area") next = { ...next, province: province!, district: city! };
    else {
      setPhase("locating");
      try {
        const { status: allowed } = await Location.requestForegroundPermissionsAsync();
        if (!current()) return;
        if (allowed !== "granted") return setPhase("denied");
        const pos = await Location.getCurrentPositionAsync({});
        // Only donors with a known position inside the radius
        next = { ...next, userLat: round(pos.coords.latitude), userLng: round(pos.coords.longitude), maxDistanceKm: NEAR_KM };
      } catch {
        if (current()) setPhase("no_position");
        return;
      }
      if (!current()) return;
    }
    readAt.current = getDataVersion();
    // The same search again keeps the donors chosen; another one starts without any
    if (JSON.stringify(next) === JSON.stringify(params)) refresh();
    else {
      setPicked([]);
      setParams(next);
    }
    setPhase("donors");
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
      if (phase !== "donors" || readAt.current === getDataVersion()) return;
      readAt.current = getDataVersion();
      refresh();
    }, [phase, refresh]),
  );
  // A chosen donor who can't be asked any more leaves the selection
  useEffect(() => {
    const gone = new Set(donors.filter((x) => !canAsk(x)).map((x) => x._id));
    setPicked((cur) => (cur.some((p) => gone.has(p.id)) ? cur.filter((p) => !gone.has(p.id)) : cur));
  }, [donors]);

  const change = useCallback(() => {
    seq.current += 1;
    setPhase(null);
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
  const patchAvailability = useCallback((id: string, change: AvailabilityPatch) => patch(id, change), [patch]);
  const availability = useAvailabilityNotify(patchAvailability);

  // ---------------------------------------------------------------- choosing donors for the units
  const searchedCity = where === "area" ? city : null;
  const lifecycleButtons = useLifecycleDiscovery(method, searchedCity);
  /** Null for a Simple Request: it goes to one donor, who can be asked at once. */
  const units = method === "streak" ? streakUnits : method === "appointment" ? apptUnits : null;
  const setUnits = (n: number) => {
    (method === "streak" ? setStreakUnits : setApptUnits)(n);
    setPicked((cur) => (cur.length > n ? cur.slice(0, n) : cur)); // the last donors have no unit
  };
  const pickMethod = (m: StartMethod) => {
    setMethod(m);
    const n = m === "streak" ? streakUnits : m === "appointment" ? apptUnits : 0;
    setPicked((cur) => (cur.length > n ? cur.slice(0, n) : cur));
  };
  const { limit } = useSendLimit(picked.length);
  const eligible = useMemo(() => donors.filter(canAsk).map((x) => ({ id: x._id, name: x.fullName })), [donors]);
  const chosenIds = useMemo(() => new Set(picked.map((x) => x.id)), [picked]);
  const free = eligible.filter((x) => !chosenIds.has(x.id)).length;
  const picking = useDonorPicking({
    units,
    limitLeft: limit?.remaining ?? null,
    value: picked,
    onChange: setPicked,
    known: status === "ready" && !list.hasMore ? free : null,
    eligible,
    // Donors who are resting or already asked are in the list too, so it reads until enough can be asked
    fill: async (count) => ((await list.fill((pool) => pool.filter((x) => canAsk(x) && !chosenIds.has(x._id)).length >= count - picked.length)) ?? []).filter(canAsk).map((x) => ({ id: x._id, name: x.fullName })),
  });
  const { tap } = picking;
  const pick = useCallback((x: DonorRowData) => tap({ id: x._id, name: x.fullName }), [tap]);
  const goOn = () =>
    router.push({ pathname: "/lifecycle/new", params: { method, bloodGroup: group!, units: String(units ?? 1), donors: JSON.stringify(picked), ...(searchedCity ? { city: searchedCity } : {}) } } as any);

  const placeName = where === "near" ? t("gsNearPlace") : city ? named(city) : "";
  const bar = { borderTopWidth: 1, borderTopColor: d.divider, backgroundColor: d.surface, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12 + insets.bottom, gap: 8 } as const;

  // ================================================================ the donors
  if (phase) {
    const toArea = () => {
      setWhere("area");
      change();
    };
    const searching = phase === "locating" || (phase === "donors" && status === "loading");
    const ready = phase === "donors" && donors.length > 0;
    const state =
      phase === "denied" ? (
        <LifecycleMessage testID="gs-denied" symbol="locationOn" title={t("gsDeniedTitle")} body={t("gsDeniedBody")} action={{ label: t("permOpenSettings"), onPress: () => Linking.openSettings().catch(() => {}) }} />
      ) : phase === "no_position" ? (
        <LifecycleMessage testID="gs-no-position" symbol="locationOn" title={t("couldntGetLocationTitle")} body={t("gsNoPositionBody")} action={{ label: t("retryLabel"), onPress: () => search() }} />
      ) : status === "error" ? (
        <LifecycleMessage testID="gs-error" symbol="error" title={t("gsSearchFailedTitle")} body={apiError(list.error).message} action={{ label: t("retryLabel"), onPress: list.retry }} />
      ) : (
        <LifecycleMessage testID="gs-empty" symbol="search" title={tr("gsEmptyTitle", { group: `\u200E${group}\u200E` })} body={t(where === "near" ? "gsEmptyNear" : "gsEmptyArea")} action={{ label: t("gsChangeSearch"), onPress: change }} />
      );
    const found = donors.length === 1 && !list.hasMore ? t("gsFoundOne") : tr("gsFoundN", { n: `\u200E${donors.length}${list.hasMore ? "+" : ""}\u200E` });
    // The one line above Continue, always on screen while the list is scrolled
    const { target, fullNote, status: chosen } = picking;
    const line = target
      ? tr("gsReplacing", { name: target.name })
      : fullNote
        ? chosen.open ? tr("selLimit", { n: picking.cap }) : t("gsUnitsFull")
        : units === null
          ? ""
          : [tr("selCount", { n: picked.length, units }), chosen.open === 0 ? "" : tr("gsMoreNeeded", { n: chosen.open })].filter(Boolean).join(isRTL ? "\u200F · \u200F" : " · ");
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("gsResultsTitle")} onBack={change} />
        <FlatList
          testID="gs-donors"
          data={ready ? donors : []}
          extraData={[picked, availability.busy]}
          keyExtractor={(x) => x._id}
          contentContainerStyle={{ padding: 16, paddingBottom: 24 + insets.bottom }}
          onEndReached={list.nearEnd}
          onEndReachedThreshold={0.6}
          initialNumToRender={6}
          maxToRenderPerBatch={6}
          windowSize={9}
          ListHeaderComponent={
            <View style={{ gap: 12, marginBottom: 14 }}>
              {/* What was searched for, the approach, and the way to change them */}
              <View testID="gs-summary" style={{ flexDirection: row, alignItems: "center", gap: 12, backgroundColor: d.surface, borderWidth: 1, borderColor: d.border, borderRadius: 18, padding: 14 }}>
                <View style={{ minWidth: 48, height: 48, borderRadius: 16, paddingHorizontal: 8, backgroundColor: d.redTint, alignItems: "center", justifyContent: "center" }}>
                  <AppText mono variant="body" weight="bold" style={{ color: d.red }}>{`\u200E${group}\u200E`}</AppText>
                </View>
                <View style={{ flex: 1 }}>
                  <AppText testID="gs-approach" variant="body" weight="bold" style={{ color: d.ink, textAlign: align }}>{tr(METHOD_LOOK[method].name)}</AppText>
                  <AppText testID="gs-count" accessibilityLiveRegion="polite" variant="caption" style={{ color: d.text2, textAlign: align }}>
                    {[placeName, searching ? t("searchingDonors") : ready ? found : ""].filter(Boolean).join(isRTL ? "\u200F · \u200F" : " · ")}
                  </AppText>
                </View>
                <LifecycleButton testID="gs-change" label={t("lc2ChangeLocation")} onPress={change} />
              </View>
              {ready && units !== null ? (
                <>
                  <View testID="gs-units" style={{ gap: 10, backgroundColor: d.surface, borderWidth: 1, borderColor: d.border, borderRadius: 18, padding: 14 }}>
                    <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: align }}>{t("newUnitsQuestion")}</AppText>
                    <UnitCounter id="gs-units-count" value={units} min={method === "streak" ? MIN_UNITS : 1} max={method === "streak" ? MAX_UNITS : undefined} onChange={setUnits} />
                    <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{method === "streak" ? tr("gsStreakUnits", { min: MIN_UNITS, max: MAX_UNITS }) : t(units === 1 ? "gsApptOneUnit" : "gsPickMany")}</AppText>
                  </View>
                  <LifecycleUnitSlots units={units} value={picked} picking={picking} canSelectAll={free > 0 || list.hasMore} />
                </>
              ) : ready ? (
                <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{t("gsPickOne")}</AppText>
              ) : null}
            </View>
          }
          renderItem={({ item, index }) => (
            <FadeUp delay={index < DONOR_PAGE ? index * 30 : 0}>
              <DonorRow
                donor={item}
                districtLabel={named(item.district)}
                onPress={lifecycleButtons.onViewProfile}
                onToggleAvailabilityNotify={availability.toggle}
                availabilityBusy={!!availability.busy[item._id]}
                lifecycle={lifecycleButtons}
                selected={chosenIds.has(item._id)}
                onSelect={units === null ? undefined : pick}
              />
            </FadeUp>
          )}
          ListFooterComponent={ready ? <LifecycleMoreDonors more={list.more} hasMore={list.hasMore} shown={donors.length} onMore={list.showMore} /> : null}
          ListEmptyComponent={
            searching ? (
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
        {ready && units !== null ? (
          <View testID="gs-picked-bar" style={bar}>
            <AppText testID="gs-picked-count" accessibilityLiveRegion="polite" variant="label" weight="semibold" style={{ color: fullNote ? d.warnText : d.ink, textAlign: "center" }}>{line}</AppText>
            <UnitProgress chosen={picked.length} units={units} percent={chosen.percent} />
            <LifecycleButton testID="gs-continue" kind="primary" label={picked.length ? tr("gsReviewN", { n: picked.length }) : t("gsContinue")} disabled={!picked.length} onPress={goOn} style={{ minHeight: 50 }} />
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
            {START_METHODS.map((m) => <LifecycleMethodCard key={m} method={m} selected={m === method} testID={`gs-method-${m}`} onPress={() => pickMethod(m)} />)}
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
