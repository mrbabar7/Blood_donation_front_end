import React, { useEffect, useRef, useState } from "react";
import { View, Text, Modal, Pressable, StyleSheet, ScrollView, PanResponder, LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Location from "expo-location";
import { bloodGroups, BUTTON_RADIUS } from "../theme/tokens";
import { DonorSortBy, singleGroupList, toggleSingleGroup, buildNearbyParams } from "../store/donorSearchLogic";
import { seekerApi } from "../api/seeker";
import { useDesign } from "../theme/redesign";
import Dropdown from "./Dropdown";
import { SectionLabel, Toggle } from "./DesignKit";
import { miscApi } from "../api/misc";
import { pakistanLocations as fallbackLocations, provinces as fallbackProvinces } from "../data/pakistanLocations";
import { resolveAreaFromCoords } from "../utils/geo";
import { useLanguage } from "../context/LanguageContext";
import { useAlert } from "../context/AlertContext";
import { textStyle } from "../theme/typography";
import Icon from "./Icon";
import CoachMarks from "./CoachMarks";
import { useCoachScroll } from "../hooks/useCoachScroll";

const MIN_KM = 1;
const MAX_KM = 30;
const DEFAULT_KM = 12;
const THUMB = 30;

// Distance slider drawn to the design: 6px track, teal fill, 30px white thumb
// with a teal ring. When distance filtering is still off (no GPS fix yet) a
// touch calls `onActivate` instead, which asks for location permission.
function DistanceSlider({
  value,
  active,
  onChange,
  onActivate,
}: {
  value: number;
  active: boolean;
  onChange: (v: number) => void;
  onActivate: () => void;
}) {
  const d = useDesign();
  const [width, setWidth] = useState(0);
  const widthRef = useRef(0);
  const startX = useRef(0);
  const activeRef = useRef(active);
  const onChangeRef = useRef(onChange);
  const onActivateRef = useRef(onActivate);
  activeRef.current = active;
  onChangeRef.current = onChange;
  onActivateRef.current = onActivate;

  const toValue = (x: number) => {
    const usable = Math.max(1, widthRef.current - THUMB);
    const ratio = Math.min(1, Math.max(0, (x - THUMB / 2) / usable));
    return Math.round(MIN_KM + ratio * (MAX_KM - MIN_KM));
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        if (!activeRef.current) {
          onActivateRef.current();
          return;
        }
        startX.current = e.nativeEvent.locationX;
        onChangeRef.current(toValue(startX.current));
      },
      onPanResponderMove: (_e, g) => {
        if (!activeRef.current) return;
        onChangeRef.current(toValue(startX.current + g.dx));
      },
    })
  ).current;

  const onLayout = (e: LayoutChangeEvent) => {
    widthRef.current = e.nativeEvent.layout.width;
    setWidth(e.nativeEvent.layout.width);
  };

  const usable = Math.max(0, width - THUMB);
  const ratio = (Math.min(MAX_KM, Math.max(MIN_KM, value)) - MIN_KM) / (MAX_KM - MIN_KM);
  const left = ratio * usable;

  return (
    <View
      onLayout={onLayout}
      {...pan.panHandlers}
      accessibilityRole="adjustable"
      accessibilityValue={{ min: MIN_KM, max: MAX_KM, now: value }}
      style={[styles.sliderHit, { opacity: active ? 1 : 0.5 }]}
    >
      <View pointerEvents="none" style={[styles.track, { backgroundColor: d.track }]} />
      <View pointerEvents="none" style={[styles.trackFill, { backgroundColor: d.buttonBottom, width: left + THUMB / 2 }]} />
      <View pointerEvents="none" style={[styles.thumb, { left, borderColor: d.teal, backgroundColor: "#FFFFFF" }]} />
    </View>
  );
}

// PDF screen 13 "Filter Sheet" — real distance slider, backed by the seeker's own
// live device GPS (captured when they enable it here) compared against each
// donor's saved location on the backend. If a seeker skips this, distance
// filtering simply stays off and results fall back to city/province text matching.
export type Filters = {
  bloodGroups: string[];
  availableOnly: boolean;
  province: string | null;
  city: string | null;
  maxDistanceKm: number | null;
  includeCompensation: boolean;
  userLocation: { latitude: number; longitude: number } | null;
  // Best-effort province/city reverse-geocoded from `userLocation` — never
  // shown as its own filter chip, only forwarded to the backend so donors
  // with no saved GPS still surface for a live-location search.
  geoProvince: string | null;
  geoCity: string | null;
  sortBy?: DonorSortBy;
};

export default function FilterSheet({
  visible,
  onClose,
  initial,
  onApply,
  resultCount,
  userId,
}: {
  visible: boolean;
  onClose: () => void;
  initial: Filters;
  onApply: (f: Filters) => void;
  resultCount?: number;
  userId?: string;
}) {
  const d = useDesign();
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const [groups, setGroups] = useState<string[]>(singleGroupList(initial.bloodGroups));
  const [availableOnly, setAvailableOnly] = useState(initial.availableOnly);
  const [province, setProvince] = useState<string | null>(initial.province ?? null);
  const [city, setCity] = useState<string | null>(initial.city ?? null);
  const [maxDistanceKm, setMaxDistanceKm] = useState(Math.min(MAX_KM, initial.maxDistanceKm ?? DEFAULT_KM));
  const [distanceOn, setDistanceOn] = useState(!!initial.userLocation);
  const [userLocation, setUserLocation] = useState(initial.userLocation);
  const [geoProvince, setGeoProvince] = useState<string | null>(initial.geoProvince ?? null);
  const [geoCity, setGeoCity] = useState<string | null>(initial.geoCity ?? null);
  const [locating, setLocating] = useState(false);
  const [includeCompensation, setIncludeCompensation] = useState(!!initial.includeCompensation);
  const [sortBy, setSortBy] = useState<DonorSortBy>(initial.sortBy ?? "distance");
  const [draftCount, setDraftCount] = useState<number | null>(resultCount ?? null);
  const [draftCountLoading, setDraftCountLoading] = useState(false);
  const countRun = useRef(0);
  const bloodGroupsCoachRef = useRef<View>(null);
  const locationCoachRef = useRef<View>(null);
  const radiusCoachRef = useRef<View>(null);
  const coachScroll = useCoachScroll();

  // Real backend-driven region list, same source as guided-search.tsx — falls
  // back to the bundled static list if the network call fails so the dropdowns
  // are never left empty.
  const [locations, setLocations] = useState<Record<string, string[]>>(fallbackLocations);
  const [provinceList, setProvinceList] = useState<string[]>(fallbackProvinces);
  const [provinceLabels, setProvinceLabels] = useState<Record<string, string>>({});
  const [cityLabels, setCityLabels] = useState<Record<string, string>>({});
  const label = (name: string, map: Record<string, string>) => (isRTL && map[name] ? map[name] : name);

  useEffect(() => {
    miscApi.getRegions().then((res) => {
      const regions = res.data.regions ?? [];
      if (regions.length > 0) {
        setLocations(Object.fromEntries(regions.map((r: any) => [r.province, r.cities])));
        setProvinceList(regions.map((r: any) => r.province));
        const pLabels: Record<string, string> = {};
        const cLabels: Record<string, string> = {};
        regions.forEach((r: any) => {
          if (r.provinceUr) pLabels[r.province] = r.provinceUr;
          (r.cities || []).forEach((c: string, i: number) => {
            if (r.citiesUr?.[i]) cLabels[c] = r.citiesUr[i];
          });
        });
        setProvinceLabels(pLabels);
        setCityLabels(cLabels);
      }
    }).catch(() => {
      // Backend unreachable or no regions seeded yet — keep the bundled fallback list.
    });
  }, []);

  // This sheet is mounted once and only toggled via the `visible` prop (see
  // SeekerDashboard), so its local state does NOT reset on its own between
  // opens — without this, a distance filter captured elsewhere (e.g. the
  // dashboard's own startup location grab) would silently appear "off" the
  // first time this sheet is opened, and applying would wipe it out. Re-sync
  // every field from `initial` each time the sheet becomes visible.
  useEffect(() => {
    if (!visible) return;
    setGroups(singleGroupList(initial.bloodGroups));
    setAvailableOnly(initial.availableOnly);
    setIncludeCompensation(!!initial.includeCompensation);
    setSortBy(initial.sortBy ?? "distance");
    const live = !!initial.userLocation;
    setProvince(live ? null : initial.province ?? null);
    setCity(live ? null : initial.city ?? null);
    setMaxDistanceKm(Math.min(MAX_KM, initial.maxDistanceKm ?? DEFAULT_KM));
    setDistanceOn(live);
    setUserLocation(live ? initial.userLocation : null);
    setGeoProvince(live ? initial.geoProvince ?? null : null);
    setGeoCity(live ? initial.geoCity ?? null : null);
    setDraftCount(resultCount ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Live draft count: this calls the same server-side donor matching rules as
  // the feed, but returns the full matching total rather than the loaded page.
  // A sequence guard prevents an older response replacing a newer draft count.
  useEffect(() => {
    if (!visible) return;
    const run = ++countRun.current;
    setDraftCount(null);
    setDraftCountLoading(true);
    const draft: Filters = {
      bloodGroups: singleGroupList(groups),
      availableOnly,
      province: distanceOn ? null : province,
      city: distanceOn ? null : city,
      maxDistanceKm: distanceOn ? maxDistanceKm : null,
      includeCompensation,
      userLocation: distanceOn ? userLocation : null,
      geoProvince: distanceOn ? geoProvince : null,
      geoCity: distanceOn ? geoCity : null,
    };
    const incompleteManualArea = !distanceOn && (!!province || !!city) && !(!!province && !!city);
    if (!draft.bloodGroups.length || incompleteManualArea || (!draft.userLocation && !draft.province && !draft.city)) {
      setDraftCount(0);
      setDraftCountLoading(false);
      return;
    }
    const timer = setTimeout(() => {
      seekerApi.nearbyDonorCount(buildNearbyParams(draft)).then((res) => {
        if (countRun.current === run) {
          setDraftCount(Math.max(0, Number(res.data?.count) || 0));
          setDraftCountLoading(false);
        }
      }).catch(() => {
        if (countRun.current === run) {
          setDraftCount(null);
          setDraftCountLoading(false);
        }
      });
    }, 250);
    return () => {
      clearTimeout(timer);
      if (countRun.current === run) countRun.current += 1;
    };
  }, [visible, groups, availableOnly, province, city, maxDistanceKm, distanceOn, userLocation, geoProvince, geoCity, includeCompensation]);

  // Single-select: choosing another group replaces the previous one; tapping the selected
  // group again clears it. Mirrors the home chips (same helper, same rule).
  const toggleGroup = (g: string) => setGroups((prev) => toggleSingleGroup(prev, g));

  const reset = () => {
    setGroups([]);
    setAvailableOnly(false);
    setIncludeCompensation(false);
    setProvince(null);
    setCity(null);
    setDistanceOn(false);
    setMaxDistanceKm(DEFAULT_KM);
    setUserLocation(null);
    setGeoProvince(null);
    setGeoCity(null);
    setSortBy("distance");
    setDraftCount(0);
  };

  const enableDistance = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        alert(t("permissionNeededTitle"), t("locationPermissionBody"));
        return;
      }
      const pos = await Location.getCurrentPositionAsync({});
      const { latitude, longitude } = pos.coords;
      setUserLocation({ latitude, longitude });
      setDistanceOn(true);
      setProvince(null);
      setCity(null);

      // Reverse-geocode is best-effort and must never block turning distance
      // filtering on — run it after the coordinates are already saved, and
      // swallow any failure inside resolveAreaFromCoords itself.
      const area = await resolveAreaFromCoords(latitude, longitude, provinceList, locations);
      setGeoProvince(area.province);
      setGeoCity(area.city);
    } catch {
      // getCurrentPositionAsync can reject (GPS off, timeout, emulator with no
      // fix) — this previously went unhandled, so the button silently reverted
      // with no feedback at all, looking like "distance filtering doesn't work".
      alert(t("couldntGetLocationTitle"), t("couldntGetLocationBody"));
    } finally {
      setLocating(false);
    }
  };

  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const canon = (g: string) => g.replace("-", "−");
  const chipRows = [bloodGroups.slice(0, 4), bloodGroups.slice(4)];
  const groupHeading =
    groups.length > 0 ? `${t("bloodGroupLabel")} · ${t("fsSelected").replace("{n}", String(groups.length))}` : t("bloodGroupLabel");

  return (
    <>
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={[styles.overlay, { backgroundColor: d.scrim }]} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: d.surface, paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
        <View style={[styles.handle, { backgroundColor: d.dot }]} />
        <View style={[styles.header, { flexDirection: rowDir }]}>
          <Text style={[styles.title, { color: d.ink }]}>{t("fsTitle")}</Text>
          <Pressable onPress={reset} hitSlop={10} accessibilityRole="button">
            <Text style={[styles.resetText, { color: d.teal }]}>{t("fsResetAll")}</Text>
          </Pressable>
        </View>

        <ScrollView {...coachScroll.props} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" scrollEnabled>
          <SectionLabel style={{ marginBottom: 10 }}>{groupHeading}</SectionLabel>
          <View ref={bloodGroupsCoachRef} collapsable={false}>
          {chipRows.map((row, ri) => (
            <View key={ri} style={[styles.groupRow, { flexDirection: rowDir }]}>
              {row.map((g) => {
                const on = groups.includes(g);
                return (
                  <Pressable
                    key={g}
                    onPress={() => toggleGroup(g)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={[styles.groupBtn, { backgroundColor: on ? d.buttonBottom : d.surface, borderColor: on ? d.buttonBottom : d.border }]}
                  >
                    <Text style={{ ...textStyle("button"), color: on ? "#FFFFFF" : d.ink }}>{canon(g)}</Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
          </View>

          <View style={[styles.rule, { backgroundColor: d.divider }]} />

          <View style={[styles.toggleRow, { flexDirection: rowDir }]}>
            <View style={[{ flex: 1 }, isRTL ? { marginLeft: 14 } : { marginRight: 14 }]}>
              <Text style={[styles.toggleTitle, { color: d.ink, textAlign: align }]}>{t("fsAvailableOnly")}</Text>
              <Text style={[styles.toggleSub, { color: d.muted, textAlign: align }]}>{t("fsHidesResting")}</Text>
            </View>
            <Toggle value={availableOnly} onChange={setAvailableOnly} />
          </View>

          <View style={[styles.rule, { backgroundColor: d.divider }]} />

          <View style={[styles.toggleRow, { flexDirection: rowDir }]}>
            <View style={[{ flex: 1 }, isRTL ? { marginLeft: 14 } : { marginRight: 14 }]}>
              <Text style={[styles.toggleTitle, { color: d.ink, textAlign: align }]}>{t("showCompensationDonors")}</Text>
              <Text style={[styles.toggleSub, { color: d.muted, textAlign: align }]}>{t("showCompensationHint")}</Text>
            </View>
            <Toggle value={includeCompensation} onChange={setIncludeCompensation} />
          </View>

          <View style={[styles.rule, { backgroundColor: d.divider }]} />

          <View ref={locationCoachRef} collapsable={false}>
          <SectionLabel style={{ marginBottom: 10 }}>{t("fsLocation")}</SectionLabel>
          <View style={[styles.dropRow, { flexDirection: rowDir }]}>
            <View style={{ flex: 1 }}>
              <Dropdown
                compact
                label={t("provinceLabel")}
                value={province ? label(province, provinceLabels) : null}
                options={provinceList.map((p) => label(p, provinceLabels))}
                onSelect={(v) => {
                  const match = provinceList.find((p) => label(p, provinceLabels) === v) ?? v;
                  setProvince(match);
                  setCity(null);
                  setDistanceOn(false);
                  setUserLocation(null);
                  setGeoProvince(null);
                  setGeoCity(null);
                }}
              />
              {!!province && (
                <Pressable
                  onPress={() => { setProvince(null); setCity(null); }}
                  accessibilityRole="button"
                  style={{ alignSelf: isRTL ? "flex-start" : "flex-end", paddingTop: 5 }}
                >
                  <Text style={{ ...textStyle("label", "medium"), color: d.teal }}>{t("fsClearProvince")}</Text>
                </Pressable>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Dropdown
                compact
                label={t("cityLabel")}
                value={city ? label(city, cityLabels) : null}
                options={(province ? locations[province] ?? [] : []).map((c) => label(c, cityLabels))}
                onSelect={(v) => {
                  const match = (locations[province ?? ""] ?? []).find((c) => label(c, cityLabels) === v) ?? v;
                  setCity(match);
                  setDistanceOn(false);
                  setUserLocation(null);
                  setGeoProvince(null);
                  setGeoCity(null);
                }}
                disabled={!province}
              />
              {!!city && (
                <Pressable
                  onPress={() => setCity(null)}
                  accessibilityRole="button"
                  style={{ alignSelf: isRTL ? "flex-start" : "flex-end", paddingTop: 5 }}
                >
                  <Text style={{ ...textStyle("label", "medium"), color: d.teal }}>{t("fsClearCity")}</Text>
                </Pressable>
              )}
            </View>
          </View>
          {!distanceOn && province && !city && (
            <Text style={[styles.distHint, { color: d.red, textAlign: align, marginTop: -2, marginBottom: 10 }]}>
              {t("selectProvinceCity")}
            </Text>
          )}

          <Pressable
            onPress={() => {
              if (distanceOn) {
                setDistanceOn(false);
                setUserLocation(null);
                setGeoProvince(null);
                setGeoCity(null);
              } else if (!locating) {
                enableDistance();
              }
            }}
            accessibilityRole="button"
            style={[styles.locBtn, { borderColor: distanceOn ? d.teal : d.border, flexDirection: rowDir }]}
          >
            <Icon name={distanceOn ? "checkmark-circle-outline" : "locate-outline"} size="medium" tone="active" />
            <Text style={[styles.locText, { color: d.teal }, isRTL ? { marginRight: 10 } : { marginLeft: 10 }]}>
              {locating ? t("gettingLocation") : distanceOn ? t("fsUsingCurrent") : t("fsUseCurrent")}
            </Text>
          </Pressable>
          </View>

          <View style={[styles.rule, { backgroundColor: d.divider, marginTop: 18 }]} />

          <View ref={radiusCoachRef} collapsable={false}>
          <View style={[styles.distHead, { flexDirection: rowDir }]}>
            <SectionLabel>{t("fsMaxDistance")}</SectionLabel>
            <Text style={[styles.distValue, { color: distanceOn ? d.ink : d.muted }]}>
              {Math.round(maxDistanceKm)} {t("km").toLowerCase()}
            </Text>
          </View>
          <DistanceSlider value={maxDistanceKm} active={distanceOn} onChange={setMaxDistanceKm} onActivate={() => !locating && enableDistance()} />
          <View style={[styles.distEnds, { flexDirection: rowDir }]}>
            <Text style={[styles.distEnd, { color: d.muted }]}>{MIN_KM} {t("km").toLowerCase()}</Text>
            <Text style={[styles.distEnd, { color: d.muted }]}>{MAX_KM} {t("km").toLowerCase()}</Text>
          </View>
          {!distanceOn && (
            <Text style={[styles.distHint, { color: d.muted, textAlign: align }]}>{t("enableDistanceFiltering")}</Text>
          )}
          </View>

          <View testID="fs-sort-by">
            <View style={[styles.rule, { backgroundColor: d.divider, marginTop: 18 }]} />
            <SectionLabel style={{ marginBottom: 10 }}>{t("lc2SortBy")}</SectionLabel>
            <View style={[styles.groupRow, { flexDirection: rowDir }]}>
              {(["distance", "seekability"] as const).map((k) => {
                const on = sortBy === k;
                return (
                  <Pressable
                    key={k}
                    testID={`fs-sort-${k}`}
                    onPress={() => setSortBy(k)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    style={[styles.groupBtn, { flex: 1, backgroundColor: on ? d.buttonBottom : d.surface, borderColor: on ? d.buttonBottom : d.border }]}
                  >
                    <Text style={{ ...textStyle("button"), color: on ? "#FFFFFF" : d.ink }}>
                      {t(k === "distance" ? "lc2SortDistance" : "lc2SortSeekability")}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {sortBy === "seekability" ? (
              <Text style={[styles.distHint, { color: d.muted, textAlign: align }]}>{t("lc2SortSeekabilityHint")}</Text>
            ) : null}
          </View>
          <Text testID="fs-note" style={[styles.distHint, { color: d.muted, textAlign: align, marginTop: 14 }]}>{t("lc2FiltersNote")}</Text>
        </ScrollView>

        <View style={[styles.footer, { flexDirection: rowDir }]}>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            style={[styles.footBtn, { flex: 1, borderWidth: 1, borderColor: d.border, backgroundColor: d.surface }]}
          >
            <Text style={{ ...textStyle("bodyLarge", "semibold"), color: d.ink }}>{t("cancelLabel")}</Text>
          </Pressable>
          <Pressable
            disabled={!distanceOn && (!!province || !!city) && !(!!province && !!city)}
            onPress={() => {
              if (!distanceOn && (!!province || !!city) && !(!!province && !!city)) return;
              onApply({
                bloodGroups: groups,
                availableOnly,
                province,
                city,
                maxDistanceKm: distanceOn ? maxDistanceKm : null,
                includeCompensation,
                userLocation: distanceOn ? userLocation : null,
                geoProvince: distanceOn ? geoProvince : null,
                geoCity: distanceOn ? geoCity : null,
                sortBy: sortBy === "seekability" ? "seekability" : undefined,
              });
              onClose();
            }}
            accessibilityRole="button"
            style={[styles.footBtn, { flex: 2.1, backgroundColor: d.buttonBottom, opacity: !distanceOn && (!!province || !!city) && !(!!province && !!city) ? 0.42 : 1 }]}
          >
            <Text numberOfLines={1} style={{ ...textStyle("bodyLarge", "semibold"), color: "#FFFFFF" }}>
              {draftCountLoading
                ? t("countingDonors")
                : draftCount != null
                  ? `${t("showLabel")} ${draftCount} ${draftCount === 1 ? t("donorWord") : t("donorsWord")}`
                  : t("applyFilters")}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
    <CoachMarks
      active={visible}
      screen="seeker-filters"
      scroller={coachScroll.scroller}
      steps={[
        { title: t("coachFilterBloodTitle"), description: t("coachFilterBloodBody"), target: bloodGroupsCoachRef },
        { title: t("coachFilterLocationTitle"), description: t("coachFilterLocationBody"), target: locationCoachRef },
        { title: t("coachFilterRadiusTitle"), description: t("coachFilterRadiusBody"), target: radiusCoachRef },
      ]}
    />
    </>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1 },
  sheet: { position: "absolute", bottom: 0, left: 0, right: 0, maxHeight: "92%", borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 20, paddingTop: 10 },
  handle: { width: 44, height: 4, borderRadius: 2, alignSelf: "center", marginBottom: 18 },
  header: { justifyContent: "space-between", alignItems: "center", marginBottom: 18 },
  title: { ...textStyle("h2") },
  resetText: { ...textStyle("button") },

  groupRow: { gap: 8, marginBottom: 8 },
  groupBtn: { flex: 1, height: 48, borderRadius: BUTTON_RADIUS, borderWidth: 1, alignItems: "center", justifyContent: "center" },

  rule: { height: 1, marginVertical: 14 },
  toggleRow: { alignItems: "center", justifyContent: "space-between" },
  toggleTitle: { ...textStyle("bodyLarge", "semibold") },
  toggleSub: { ...textStyle("label", "regular"), marginTop: 1 },

  dropRow: { gap: 10, marginBottom: 10 },
  locBtn: { height: 54, borderWidth: 1, borderRadius: BUTTON_RADIUS, alignItems: "center", justifyContent: "center" },
  locText: { ...textStyle("button") },

  distHead: { alignItems: "center", justifyContent: "space-between", marginBottom: 6 },
  distValue: { ...textStyle("bodyLarge", "semibold", "mono") },
  distEnds: { justifyContent: "space-between", marginTop: 2 },
  distEnd: { ...textStyle("bodySmall", "regular", "mono") },
  distHint: { ...textStyle("bodySmall"), marginTop: 8 },

  sliderHit: { height: 40, justifyContent: "center" },
  track: { position: "absolute", left: 0, right: 0, height: 6, borderRadius: 3 },
  trackFill: { position: "absolute", left: 0, height: 6, borderRadius: 3 },
  thumb: { position: "absolute", width: THUMB, height: THUMB, borderRadius: THUMB / 2, borderWidth: 2.5 },

  footer: { gap: 10, marginTop: 16 },
  footBtn: { height: 56, borderRadius: BUTTON_RADIUS, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
});
