import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  RefreshControl,
  Pressable,
  AppState,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import * as Location from "expo-location";
import FilterSheet, { Filters } from "../components/FilterSheet";
import CoachMarks from "../components/CoachMarks";
import { dockCoachTarget } from "../components/coachTargets";
import { useCoachScroll } from "../hooks/useCoachScroll";
import Skeleton from "../components/Skeleton";
import AppModal from "../components/AppModal";

import RescueEmergency from "../components/RescueEmergency";
import DirectoryGrid from "../components/DirectoryGrid";
import { HomeHeader } from "../components/DesignKit";
import AppText from "../components/AppText";
import { HOME_GAP, HomeIcon, HomeNotice, HomePanel, HomeTitle } from "../components/HomeKit";
import LifecycleButton from "../components/LifecycleButton";
import DonorRow from "../components/DonorRow";
import { useLifecycleDiscovery } from "../hooks/useLifecycleDiscovery";
import LifecycleStartRequest from "../components/LifecycleStartRequest";
import { useLifecycleHome } from "../utils/lifecycleHomeStore";
import {
  useAvailabilityNotify,
  AvailabilityPatch,
} from "../hooks/useAvailabilityNotify";
import ModeSwitch from "../components/ModeSwitch";
import { useDesign } from "../theme/redesign";
import { F } from "../theme/fonts";
import { seekerApi } from "../api/seeker";
import { getDataVersion } from "../api/requestSharing";
import { addressApi, Address } from "../api/address";
import { useLanguage } from "../context/LanguageContext";
import { useAuth } from "../context/AuthContext";
import { useAppDispatch, useAppSelector, useAppStore } from "../store";
import {
  NearbyDonor,
  donorPatched,
  cancelDonorSearch,
  draftFiltersEdited,
  feedCleared,
  loadMoreDonors,
  openDonorSearch,
  retryNextPage,
  selectDonorDraftFilters,
  selectDonorError,
  selectDonorFooter,
  selectDonorItems,
  selectDonorStatus,
} from "../store/donorSearchSlice";
import {
  PAGE_SIZE,
  DEFAULT_NEARBY_KM,
  canSearchDonors,
  toggleSingleGroup,
  buildNearbyParams,
} from "../store/donorSearchLogic";
import { textStyle, textScale } from "../theme/typography";
import Icon from "../components/Icon";
import { openAppSettings } from "../services/permissionService";

// ---- live-position helpers (first-launch fix) --------------------------------
type Fix = { latitude: number; longitude: number };

const isUsableFix = (
  c?: { latitude?: number; longitude?: number } | null,
): c is Fix =>
  !!c &&
  Number.isFinite(c.latitude) &&
  Number.isFinite(c.longitude) &&
  // (0, 0) is what an unfinished fix looks like; never search around it.
  !(c.latitude === 0 && c.longitude === 0);

// A GPS call that never answers must not hang the screen: each attempt gets its own deadline.
function withDeadline<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("location timeout")), ms);
    work.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

/**
 * Current position with automatic retries. On a brand-new install the OS has no cached fix and
 * the first balanced request can come back empty or never answer (it only "wakes up" after the
 * location switch is toggled - the old workaround). So an empty / failed / timed-out first
 * attempt is retried at once with a fresh high-accuracy request, and a recent cached position is
 * the last resort. Returns null only when every attempt failed.
 */
async function readCurrentFix(): Promise<Fix | null> {
  const attempts: [Location.Accuracy, number][] = [
    [Location.Accuracy.Balanced, 8000],
    [Location.Accuracy.High, 12000],
  ];
  for (const [accuracy, ms] of attempts) {
    try {
      const pos = await withDeadline(
        Location.getCurrentPositionAsync({ accuracy }),
        ms,
      );
      if (isUsableFix(pos?.coords)) return pos.coords;
    } catch {
      // fall through to the next attempt
    }
  }
  try {
    const last = await Location.getLastKnownPositionAsync({
      maxAge: 10 * 60_000,
    });
    if (isUsableFix(last?.coords)) return last!.coords;
  } catch {
    // no cached position either
  }
  return null;
}

// The quick-search row shows all eight blood groups, positive and negative.
const QUICK_GROUPS = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];

const DonorRowSkeleton = ({
  first,
  last,
}: {
  first: boolean;
  last: boolean;
}) => {
  const d = useDesign();
  return (
    <View
      style={[
        styles.rowWrap,
        {
          backgroundColor: d.surface,
          borderColor: d.border,
          borderTopWidth: first ? 1 : 0,
          borderBottomWidth: last ? 1 : 0,
          borderTopLeftRadius: first ? 14 : 0,
          borderTopRightRadius: first ? 14 : 0,
          borderBottomLeftRadius: last ? 14 : 0,
          borderBottomRightRadius: last ? 14 : 0,
        },
      ]}
    >
      <View
        style={[
          styles.rowInner,
          !first && { borderTopWidth: 1, borderTopColor: d.divider },
        ]}
      >
        <Skeleton width={40} height={40} radius={20} />
        <View style={{ flex: 1, marginLeft: 12, marginRight: 10 }}>
          <Skeleton width="55%" height={13} style={{ marginBottom: 8 }} />
          <Skeleton width="35%" height={10} />
        </View>
      </View>
    </View>
  );
};

// One key of the blood-group grid.
const GroupKey = React.memo(function GroupKey({ group, selected, onPress }: { group: string; selected: boolean; onPress: (g: string) => void }) {
  const d = useDesign();
  return (
    <Pressable
      testID={`home-group-${group}`}
      onPress={() => onPress(group)}
      accessibilityRole="radio"
      accessibilityLabel={group}
      accessibilityState={{ selected, checked: selected }}
      style={({ pressed }) => ({ width: "23.5%", height: 46, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center", backgroundColor: selected ? d.teal : d.segment, borderColor: selected ? d.teal : d.border, opacity: pressed ? 0.75 : 1 })}
    >
      <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: selected ? F.monoSemi : F.monoMed, ...textScale("body"), color: selected ? d.onTeal : d.ink }}>{group}</Text>
    </Pressable>
  );
});

// Empty / loading / error body of the donor list. Subscribes to the store
// itself so the (large) dashboard doesn't re-render when only these change.
const DonorListEmpty = React.memo(function DonorListEmpty({
  onRetry,
  onFilters,
  groups,
  radiusKm,
}: {
  onRetry: () => void;
  onFilters: () => void;
  groups: string[];
  radiusKm: number | null;
}) {
  const { t } = useLanguage();
  const status = useAppSelector(selectDonorStatus);
  const error = useAppSelector(selectDonorError);

  if (status === "error") {
    return (
      <HomeNotice
        testID="home-donors-error"
        icon={{ name: "cloud-offline-outline" }}
        title={t("donorsLoadErrorTitle")}
        body={error && error.kind !== "network" ? error.message : t("donorsLoadErrorBody")}
        actions={[{ label: t("retryLabel"), onPress: onRetry }]}
      />
    );
  }
  if (status === "idle" || status === "loading") {
    return (
      <View>
        <DonorRowSkeleton first last={false} />
        <DonorRowSkeleton first={false} last={false} />
        <DonorRowSkeleton first={false} last={false} />
        <DonorRowSkeleton first={false} last={false} />
        <DonorRowSkeleton first={false} last />
      </View>
    );
  }
  return (
    <HomeNotice
      testID="home-donors-none"
      icon={{ name: "search-outline" }}
      title={t("noDonorsFoundTitle")}
      body={
        groups.length > 0 && radiusKm
          ? t("noGroupDonorsWithin").replace("{groups}", groups.join(", ")).replace("{km}", String(Math.round(radiusKm)))
          : t("noDonorsFound")
      }
      actions={[{ label: t("shFilterCount"), onPress: onFilters }]}
    />
  );
});

// Skeleton rows while the live position is being resolved for a freshly picked group.
const LocatingSkeleton = React.memo(function LocatingSkeleton() {
  return (
    <View>
      <DonorRowSkeleton first last={false} />
      <DonorRowSkeleton first={false} last={false} />
      <DonorRowSkeleton first={false} last />
    </View>
  );
});

// Pagination footer: skeleton rows while the next page loads, an inline retry
// when it failed, and an end-of-list note once everything has been shown.
const DonorListFooter = React.memo(function DonorListFooter({
  onRetry,
}: {
  onRetry: () => void;
}) {
  const d = useDesign();
  const { t } = useLanguage();
  const { pageStatus, hasMore, hasItems } = useAppSelector(selectDonorFooter);
  const count = useAppSelector((st) => st.donorSearch.items.length);

  if (pageStatus === "loading") {
    return (
      <View>
        <DonorRowSkeleton first={false} last={false} />
        <DonorRowSkeleton first={false} last />
      </View>
    );
  }
  if (pageStatus === "error") {
    return (
      <View style={{ marginTop: 10 }}>
        <HomeNotice icon={{ name: "cloud-offline-outline" }} title={t("loadMoreDonorsFailed")} actions={[{ label: t("retryLabel"), onPress: onRetry }]} />
      </View>
    );
  }
  if (hasItems && !hasMore && count > PAGE_SIZE) {
    return (
      <Text
        style={{
          ...textStyle("bodySmall"),
          color: d.muted,
          textAlign: "center",
          marginTop: 14,
        }}
      >
        {t("allDonorsLoaded")}
      </Text>
    );
  }
  return null;
});

export default function SeekerDashboard() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const router = useRouter();
  const lifecycleButtons = useLifecycleDiscovery(null, null, "simple");
  const { user } = useAuth();
  const firstName = (user?.name ?? "").trim().split(/\s+/)[0];
  const bloodGroupCoachRef = useRef<View>(null);
  const locationCoachRef = useRef<View>(null);
  const filtersCoachRef = useRef<View>(null);
  const guidedSearchCoachRef = useRef<View>(null);
  const startCoachRef = useRef<View>(null);
  const directoriesCoachRef = useRef<View>(null);
  const resultsCoachRef = useRef<View>(null);
  const listRef = useRef<View>(null);
  const coachScroll = useCoachScroll();
  // The list is below the other sections: bring it up under the header.
  const showList = useCallback(() => {
    listRef.current?.measureInWindow((_x, y) => coachScroll.scroller.by(y - 130));
  }, [coachScroll.scroller]);

  const [locationChoiceVisible, setLocationChoiceVisible] = useState(false);
  const dispatch = useAppDispatch();
  const store = useAppStore();
  // Results, filters and pagination live in the Redux store (src/store/
  // donorSearchSlice.ts) - one source of truth, selective subscriptions.
  const donors = useAppSelector(selectDonorItems);
  // "Notify me when available" on resting cards. The patch goes into the store
  // so the card (and the cached feed) reflect the server-confirmed state.
  const patchAvailability = useCallback(
    (donorId: string, patch: AvailabilityPatch) =>
      dispatch(donorPatched({ donorId, patch })),
    [dispatch],
  );
  const availability = useAvailabilityNotify(patchAvailability);
  // The Home numbers are the dock's (UI/UX D). Until the first answer arrives the strip
  // shows skeletons, never fake zeros.
  const lcHome = useLifecycleHome("seeker");
  const donorStatus = useAppSelector(selectDonorStatus);
  const [refreshing, setRefreshing] = useState(false);
  // What the chips / sheet show right now (updates instantly on every tap).
  const filters = useAppSelector(selectDonorDraftFilters) as Filters;
  const [sheetOpen, setSheetOpen] = useState(false);

  // "denied" = permission refused; "error" = permission OK but no fix could be
  // obtained (GPS off / timeout). Starts "granted" when a previous visit to this
  // screen already has a location in the store, so the cached list shows at once.
  const [locationStatus, setLocationStatus] = useState<
    "idle" | "checking" | "granted" | "denied" | "error"
  >(
    () =>
      store.getState().donorSearch.draftFilters.userLocation
        ? "granted"
        : "idle", // no prompt until the seeker picks a blood group
  );
  const [liveCityLabel, setLiveCityLabel] = useState("");
  const [hasManualFilter, setHasManualFilter] = useState(
    () => !!(filters.province || filters.city),
  );
  // Nothing is shown (or fetched) until at least one blood group is selected.
  const hasGroup = canSearchDonors(filters);
  const hasLiveLocation = !!filters.userLocation && locationStatus === "granted";
  const canShowNearby = hasGroup && (hasManualFilter || hasLiveLocation);
  const [totalDonorCount, setTotalDonorCount] = useState<number | null>(null);
  const countSequence = useRef(0);

  const [primaryAddress, setPrimaryAddress] = useState<Address | null>(null);
  const [hasAddress, setHasAddress] = useState<boolean | null>(null);
  // A real failure (network/5xx) is not "no address saved" - tracked separately.
  const [addressError, setAddressError] = useState(false);

  const loadPrimaryAddress = useCallback(async () => {
    try {
      const res = await addressApi.getPrimary();
      setHasAddress(true);
      setPrimaryAddress(res.data.data ?? null);
      setAddressError(false);
    } catch (err: any) {
      // 404 here just means "no address saved yet" — not a real failure.
      if (err?.response?.status === 404) {
        setHasAddress(false);
        setPrimaryAddress(null);
        setAddressError(false);
      } else {
        // Anything else: don't claim "no address". Keep the last resolved value.
        setAddressError(true);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadPrimaryAddress();
    }, [loadPrimaryAddress]),
  );

  const searchVersion = useRef<number | null>(null);
  // Runs a search for `activeFilters` (default: what the chips show). The
  // store decides what is actually needed: nothing (fresh data), a silent
  // revalidation (stale data), or a reset with skeletons (new query).
  const loadDonors = useCallback(
    async (activeFilters?: Filters, force = false) => {
      // A request sent or answered since the last search changes what the donor cards offer.
      const version = getDataVersion();
      const changed = searchVersion.current !== null && searchVersion.current !== version;
      searchVersion.current = version;
      const target = activeFilters ?? store.getState().donorSearch.draftFilters;
      await dispatch(openDonorSearch(target, { force: force || changed }));
    },
    [dispatch, store],
  );

  const onEndReached = useCallback(() => {
    dispatch(loadMoreDonors());
  }, [dispatch]);

  const onRetryNextPage = useCallback(() => {
    dispatch(retryNextPage());
  }, [dispatch]);

  const locationRun = useRef(0);
  const locationBusy = useRef(false);
  const locationPromptAttempted = useRef(false);
  const locationDisabledByUser = useRef(false);
  const lastFixAt = useRef(0);
  const hasManualRef = useRef(false);
  hasManualRef.current = hasManualFilter;

  // Resolves the seeker's CURRENT position and (when a blood group is chosen) loads donors
  // within the radius around it.
  //  - silent: used on open / focus / return from Settings. It only CHECKS the permission (no
  //    system prompt) and, when it is already granted, fetches the position straight away - so a
  //    seeker whose location was ON before the first launch gets donors without any workaround.
  //  - not silent: a deliberate action (blood-group tap, Retry) - may ask for the permission.
  const resolveLocation = useCallback(
    async (silent: boolean | unknown = false) => {
      const quiet = silent === true;
      if (!quiet) locationDisabledByUser.current = false;
      // Focus / foreground events never start a second lookup while one is running.
      if (quiet && locationBusy.current) return;
      const run = ++locationRun.current;
      const stale = () => run !== locationRun.current;
      locationBusy.current = true;
      if (!quiet)
        setLocationStatus((cur) => (cur === "granted" ? cur : "checking"));
      try {
        // 1) Permission: check first, ask only when it is genuinely undetermined.
        let perm = await Location.getForegroundPermissionsAsync();
        if (stale()) return;
        if (perm.status !== "granted") {
          if (quiet) {
            setLocationStatus(perm.status === "denied" ? "denied" : "idle");
            return;
          }
          if (perm.status === "denied" && perm.canAskAgain === false) {
            setLocationStatus("denied");
            return;
          }
          perm = await Location.requestForegroundPermissionsAsync();
          if (stale()) return;
          if (perm.status !== "granted") {
            setLocationStatus("denied");
            return;
          }
        }
        // 2) Fresh position, with automatic high-accuracy retry (see readCurrentFix).
        if (quiet)
          setLocationStatus((cur) => (cur === "granted" ? cur : "checking"));
        const fix = await readCurrentFix();
        if (stale()) return;
        if (!fix) {
          setLocationStatus("error");
          return;
        }
        lastFixAt.current = Date.now();
        const { latitude, longitude } = fix;
        void Location.reverseGeocodeAsync({ latitude, longitude })
          .then((places) => {
            if (stale()) return;
            const place = places?.[0];
            setLiveCityLabel(place?.city || place?.district || place?.subregion || place?.region || "");
          })
          .catch(() => {
            if (!stale()) setLiveCityLabel("");
          });
        const current = store.getState().donorSearch.draftFilters;
        const nextFilters: Filters = {
          ...current,
          // Donors within 12 km of the seeker's CURRENT location; a radius the seeker chose
          // themselves in the filter sheet is kept. No reverse-geocoded area fallback: only donors
          // with a known position inside the radius are listed.
          maxDistanceKm: current.maxDistanceKm ?? DEFAULT_NEARBY_KM,
          userLocation: { latitude, longitude },
          geoProvince: null,
          geoCity: null,
        };
        setLocationStatus("granted");
        setHasManualFilter(false);
        // The group may have been deselected while the position was being resolved. With no
        // group the position is only remembered, so the first tap on a group searches at once.
        if (canSearchDonors(nextFilters)) loadDonors(nextFilters);
        else dispatch(draftFiltersEdited(nextFilters));
      } catch {
        if (!stale()) setLocationStatus("error");
      } finally {
        if (!stale()) locationBusy.current = false;
      }
    },
    [store, dispatch, loadDonors],
  );

  // Always the latest resolver, so the focus / foreground listeners below can stay registered once.
  const resolveLocationRef = useRef(resolveLocation);
  resolveLocationRef.current = resolveLocation;
  const screenFocused = useRef(false);

  // Runs every time the Seeker Home comes into focus (the first mount included): the permission is
  // re-checked and, when granted, the position is refreshed and the donors are re-fetched. A fix
  // younger than a minute is reused; the store itself skips a search whose data is still fresh.
  useFocusEffect(
    useCallback(() => {
      screenFocused.current = true;
      const st = store.getState().donorSearch.draftFilters;
      const haveFix = !!st.userLocation;
      if (!(hasManualRef.current && !haveFix) && !locationDisabledByUser.current) {
        if (!haveFix && !hasManualRef.current && !locationPromptAttempted.current) {
          // The first seeker-home visit establishes the default live-location
          // filter (12 km). Later focus/foreground checks stay silent.
          locationPromptAttempted.current = true;
          resolveLocationRef.current(false);
        } else if (!haveFix || Date.now() - lastFixAt.current > 60_000) {
          resolveLocationRef.current(true);
        } else if (canSearchDonors(st)) {
          loadDonors(undefined);
        }
      }
      return () => {
        screenFocused.current = false;
      };
    }, [store, loadDonors]),
  );

  // Back from the system Settings (location just switched on): re-check without any tap.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active" || !screenFocused.current) return;
      if (locationDisabledByUser.current) return;
      if (
        hasManualRef.current &&
        !store.getState().donorSearch.draftFilters.userLocation
      ) return;
      resolveLocationRef.current(true);
    });
    return () => sub.remove();
  }, [store]);

  useEffect(
    () => () => {
      locationRun.current++; // ignore a result that lands after unmount
    },
    [],
  );

  // Keep the displayed total in sync with the exact server-side result set.
  // The feed is paginated, so donors.length is only the loaded page and must not
  // be presented as the total number of matching donors.
  useEffect(() => {
    const seq = ++countSequence.current;
    setTotalDonorCount(null);
    if (!canShowNearby || !hasGroup) {
      setTotalDonorCount(0);
      return;
    }
    const params = buildNearbyParams(filters);
    const timer = setTimeout(() => {
      seekerApi.nearbyDonorCount(params).then((res) => {
        if (countSequence.current === seq) {
          setTotalDonorCount(Math.max(0, Number(res.data?.count) || 0));
        }
      }).catch(() => {
        if (countSequence.current === seq) setTotalDonorCount(null);
      });
    }, 220);
    return () => {
      clearTimeout(timer);
      if (countSequence.current === seq) countSequence.current += 1;
    };
  }, [filters, canShowNearby, hasGroup]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      const tasks: Promise<unknown>[] = [loadPrimaryAddress()];
      if (canShowNearby) tasks.push(loadDonors(undefined, true));
      await Promise.allSettled(tasks);
    } finally {
      setRefreshing(false);
    }
  };

  const toggleQuickGroup = useCallback(
    (g: string) => {
      // Single-select: another group replaces the previous one (only the new group is
      // searched); tapping the selected group again deselects it.
      const nextFilters: Filters = {
        ...filters,
        bloodGroups: toggleSingleGroup(filters.bloodGroups, g),
      };
      dispatch(draftFiltersEdited(nextFilters));
      if (!canSearchDonors(nextFilters)) {
        // Last group deselected: clear results, back to the empty state.
        cancelDonorSearch();
        dispatch(feedCleared(nextFilters));
        return;
      }
      if (!nextFilters.userLocation && !hasManualFilter) {
        // If a first-time location request is already running, it will search
        // as soon as the fix arrives. Otherwise let the seeker choose a mode.
        if (locationStatus === "checking") return;
        setLocationChoiceVisible(true);
        return;
      }
      // Query changes are applied immediately. The Redux search layer aborts
      // superseded requests and rejects stale responses.
      loadDonors(nextFilters);
    },
    [
      filters,
      dispatch,
      hasManualFilter,
      locationStatus,
      loadDonors,
    ],
  );

  const renderItem = useCallback(
    ({ item }: { item: NearbyDonor }) => (
      <DonorRow
        donor={item}
        onToggleAvailabilityNotify={availability.toggle}
        availabilityBusy={!!availability.busy[item._id]}
        lifecycle={lifecycleButtons}
      />
    ),
    [
      lifecycleButtons,
      availability.toggle,
      availability.busy,
    ],
  );

  const retryFeed = useCallback(() => {
    loadDonors(undefined, true);
  }, [loadDonors]);

  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  // Number of filter categories currently narrowing the search.
  const activeFilterCount =
    (filters.bloodGroups.length > 0 ? 1 : 0) +
    (filters.availableOnly ? 1 : 0) +
    (filters.includeCompensation ? 1 : 0) +
    (filters.province || filters.city ? 1 : 0) +
    (filters.userLocation ? 1 : 0);
  const manualAreaLabel = [filters.province, filters.city].filter(Boolean).join(", ");
  const donorHeading = !hasGroup
    ? t("nearbyDonors")
    : filters.userLocation
      ? t("shLiveNearbyTitle").replace("{group}", filters.bloodGroups[0]).replace("{city}", liveCityLabel || filters.geoCity || t("yourCurrentArea"))
      : manualAreaLabel
        ? `${filters.bloodGroups[0]} ${t("donorsIn")} ${manualAreaLabel}`
        : `${filters.bloodGroups[0]} ${t("shDonorsNearby")}`;
  const locationSummary = filters.userLocation
    ? t("shLiveLocationSummary").replace("{city}", liveCityLabel || filters.geoCity || t("yourCurrentArea")).replace("{km}", String(filters.maxDistanceKm ?? DEFAULT_NEARBY_KM))
    : manualAreaLabel
      ? t("shManualLocationSummary").replace("{area}", manualAreaLabel)
      : t("shChooseLocationSummary");

  const openRequests = useCallback((tab: "active" | "history", chip?: string) => router.push({ pathname: "/(tabs)/requests", params: { lcTab: tab, ...(chip ? { lcChip: chip } : {}), n: String(Date.now()) } } as any), [router]);

  const donorsReady = canShowNearby && donors.length > 0;
  const openSheet = useCallback(() => setSheetOpen(true), []);

  const header = useMemo(
    () => (
      <View style={{ gap: HOME_GAP, marginBottom: 10 }}>
        {/* Welcome: who, where, and my requests at a glance */}
        <View style={{ gap: 14 }}>
          <View>
            <AppText variant="h2" weight="bold" numberOfLines={1} accessibilityRole="header" style={{ color: d.ink, textAlign: align }}>
              {firstName ? t("homeHello").replace("{name}", firstName) : t("welcomeBack")}
            </AppText>
            {hasAddress ? (
              <Pressable
                testID="home-address"
                onPress={() => router.push("/manage-addresses")}
                accessibilityRole="button"
                accessibilityHint={t("shPrimaryNote")}
                hitSlop={8}
                style={({ pressed }) => [styles.addressLine, { flexDirection: rowDir, opacity: pressed ? 0.6 : 1 }]}
              >
                <Icon symbol="locationOn" size={16} color={d.teal} />
                <AppText variant="bodySmall" numberOfLines={1} style={{ color: d.text2, flexShrink: 1 }}>
                  {primaryAddress ? `${primaryAddress.city}, ${primaryAddress.province}` : t("manageAddressesLabel")}
                </AppText>
                <AppText variant="bodySmall" weight="bold" style={{ color: d.teal }}>{t("shChange")}</AppText>
              </Pressable>
            ) : (
              <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{t("homeSeekerSub")}</AppText>
            )}
          </View>
          {hasAddress === null && addressError ? (
            <HomeNotice icon={{ name: "cloud-offline-outline" }} title={t("addressLoadErrorTitle")} actions={[{ label: t("retryLabel"), onPress: loadPrimaryAddress }]} />
          ) : null}
          {hasAddress === false ? (
            <HomeNotice
              testID="home-add-address"
              tone="warn"
              icon={{ symbol: "locationOn" }}
              title={t("addAddressPromptTitle")}
              body={t("addAddressPromptBody")}
              actions={[{ label: t("addAddressAction"), onPress: () => router.push({ pathname: "/manage-addresses", params: { openForm: "1" } }) }]}
            />
          ) : null}
        </View>

        {/* Find a donor: blood group, place, filters; or let Guided Search help */}
        <View>
          <HomeTitle title={t("homeFindTitle")} hint={t("homeFindHint")} />
          <HomePanel testID="home-find" style={{ padding: 14 }}>
            <View ref={bloodGroupCoachRef} collapsable={false} accessibilityRole="radiogroup" style={{ flexDirection: rowDir, flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 }}>
              {QUICK_GROUPS.map((g) => (
                <GroupKey key={g} group={g} selected={filters.bloodGroups.includes(g)} onPress={toggleQuickGroup} />
              ))}
            </View>
            <View ref={locationCoachRef} collapsable={false} style={{ flexDirection: rowDir, alignItems: "center", gap: 8, minHeight: 48, marginTop: 6 }}>
              <Icon name="navigate-outline" size={18} color={d.teal} />
              <AppText variant="bodySmall" style={{ color: d.ink, textAlign: align, flex: 1 }}>{locationSummary}</AppText>
              <Pressable testID="home-location" onPress={() => setLocationChoiceVisible(true)} accessibilityRole="button" accessibilityLabel={`${t("shChange")}: ${locationSummary}`} hitSlop={8} style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
                <AppText variant="label" weight="bold" style={{ color: d.teal }}>{t("shChange")}</AppText>
              </Pressable>
            </View>
            <View style={{ flexDirection: rowDir, gap: 8, marginTop: 4 }}>
              <View ref={filtersCoachRef} collapsable={false} style={{ flex: 1 }}>
                <LifecycleButton testID="home-filters" label={activeFilterCount > 0 ? `${t("shFilterCount")} (${activeFilterCount})` : t("shFilterCount")} onPress={openSheet} />
              </View>
              {hasGroup ? (
                <View testID="home-see-donors" style={{ flex: 1.4 }}>
                  <LifecycleButton
                    kind="primary"
                    label={totalDonorCount ? t("homeSeeNDonors").replace("{n}", String(totalDonorCount)) : t("homeSeeDonors")}
                    busy={!donorsReady && (donorStatus === "loading" || locationStatus === "checking")}
                    onPress={showList}
                  />
                </View>
              ) : null}
            </View>
          </HomePanel>
          <View ref={guidedSearchCoachRef} collapsable={false} style={{ marginTop: 10 }}>
            <Pressable
              testID="home-guided"
              onPress={() => router.push("/guided-search")}
              accessibilityRole="button"
              style={({ pressed }) => ({ flexDirection: rowDir, alignItems: "center", gap: 12, borderRadius: 18, backgroundColor: d.tealTint, borderWidth: 1, borderColor: d.teal + "40", paddingHorizontal: 14, paddingVertical: 12, opacity: pressed ? 0.8 : 1 })}
            >
              <HomeIcon icon={{ name: "compass-outline" }} bg={d.teal} fg={d.onTeal} />
              <View style={{ flex: 1 }}>
                <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: align }}>{t("guidedSearchLabel")}</AppText>
                <AppText variant="caption" style={{ color: d.text2, textAlign: align }}>{t("homeGuidedShort")}</AppText>
              </View>
              <Icon name={isRTL ? "chevron-back" : "chevron-forward"} size={18} color={d.teal} />
            </Pressable>
          </View>
        </View>

        {/* My requests: the same numbers as the Requests screen */}
        <View>
          <HomeTitle title={t("homeMyRequests")} />
          <HomePanel style={{ flexDirection: rowDir, paddingVertical: 4 }}>
            {([
              { id: "home-active", n: lcHome?.activeCount, label: t("lc2StatActiveRequests"), tab: "active" },
              { id: "home-needs-you", n: lcHome?.needsYouCount, label: t("lc2GroupNeedsYou"), tab: "active", chip: "needs_you", hot: true },
              { id: "home-fulfilled", n: lcHome ? (lcHome.completedCount ?? 0) : undefined, label: t("fulfilledLabel"), tab: "history" },
            ] as const).map((it, i) => (
              <Pressable
                key={it.id}
                testID={it.id}
                accessibilityRole="button"
                accessibilityLabel={`${it.label}: ${it.n ?? "…"}`}
                onPress={() => openRequests(it.tab, "chip" in it ? it.chip : undefined)}
                style={({ pressed }) => ({ flex: 1, alignItems: "center", gap: 2, paddingHorizontal: 4, paddingVertical: 10, opacity: pressed ? 0.6 : 1, [isRTL ? "borderRightWidth" : "borderLeftWidth"]: i ? 1 : 0, borderColor: d.divider })}
              >
                {it.n === undefined ? (
                  <Skeleton width={28} height={22} style={{ marginVertical: 3 }} />
                ) : (
                  <AppText variant="h3" weight="bold" style={{ color: "hot" in it && it.n > 0 ? d.red : d.ink }}>{it.n}</AppText>
                )}
                <AppText variant="caption" numberOfLines={2} maxFontSizeMultiplier={1.15} style={{ color: d.text2, textAlign: "center" }}>{it.label}</AppText>
              </Pressable>
            ))}
          </HomePanel>
        </View>

        {/* Start a request: Simple, Streak, Appointment (board 03) */}
        <View ref={startCoachRef} collapsable={false}>
          <LifecycleStartRequest />
        </View>

        <View>
          <View ref={directoriesCoachRef} collapsable={false}>
            <DirectoryGrid />
          </View>
          <RescueEmergency />
        </View>

        {/* The donors of the chosen blood group: last, so the list runs on without a break */}
        {hasGroup ? (
          <View ref={listRef} collapsable={false}>
            <View ref={resultsCoachRef} collapsable={false} style={{ flexDirection: rowDir, alignItems: "center", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <AppText variant="h3" weight="bold" accessibilityRole="header" style={{ color: d.ink, textAlign: align }}>{donorHeading}</AppText>
                {canShowNearby && locationStatus === "granted" && !!filters.userLocation ? (
                  <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{t("shSortedByDistance")}</AppText>
                ) : null}
              </View>
              {canShowNearby ? (
                <View testID="home-donors" style={{ borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, backgroundColor: d.okBg }}>
                  <AppText variant="caption" weight="bold" style={{ color: d.okText }}>{totalDonorCount == null ? "…" : totalDonorCount} {t("shFound")}</AppText>
                </View>
              ) : null}
            </View>
            {locationStatus === "checking" && !hasManualFilter ? (
              <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align, marginTop: 6 }}>{t("checkingLocation")}</AppText>
            ) : null}
            {!canShowNearby && (locationStatus === "error" || locationStatus === "denied") ? (
              <View style={{ marginTop: 10 }}>
                <HomeNotice
                  testID="home-location-problem"
                  icon={{ name: "locate-outline" }}
                  title={t(locationStatus === "error" ? "locationUnavailableTitle" : "locationOffTitle")}
                  body={t(locationStatus === "error" ? "locationUnavailableBody" : "locationOffBody")}
                  actions={[
                    locationStatus === "error" ? { label: t("retryLabel"), onPress: () => void resolveLocation() } : { label: t("permOpenSettings"), onPress: openAppSettings },
                    { label: t("setFiltersManually"), onPress: openSheet },
                  ]}
                />
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    ),
    [
      d,
      lcHome,
      donorStatus,
      loadPrimaryAddress,
      addressError,
      donorsReady,
      totalDonorCount,
      firstName,
      openSheet,
      filters,
      donorHeading,
      locationSummary,
      locationStatus,
      hasManualFilter,
      canShowNearby,
      hasGroup,
      router,
      toggleQuickGroup,
      t,
      isRTL,
      hasAddress,
      primaryAddress,
      activeFilterCount,
      rowDir,
      align,
      resolveLocation,
      showList,
      openRequests,
    ],
  );

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <HomeHeader compact />
      <ModeSwitch />
      <FlatList
        {...coachScroll.props}
        data={canShowNearby ? donors : []}
        extraData={availability.busy}
        keyExtractor={(x) => x._id}
        renderItem={renderItem}
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 10,
          paddingBottom: 32,
        }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListHeaderComponent={header}
        ListEmptyComponent={
          canShowNearby ? (
            <DonorListEmpty
              onRetry={retryFeed}
              onFilters={openSheet}
              groups={filters.bloodGroups}
              radiusKm={
                filters.userLocation
                  ? (filters.maxDistanceKm ?? DEFAULT_NEARBY_KM)
                  : null
              }
            />
          ) : hasGroup && locationStatus === "checking" ? (
            <LocatingSkeleton />
          ) : null
        }
        ListFooterComponent={
          <View>
            {canShowNearby ? (
              <DonorListFooter onRetry={onRetryNextPage} />
            ) : null}
          </View>
        }
        onEndReached={onEndReached}
        onEndReachedThreshold={0.6}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={7}
        removeClippedSubviews
        keyboardShouldPersistTaps="handled"
      />
      <FilterSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        initial={filters}
        resultCount={totalDonorCount ?? donors.length}
        userId={user?.userId}
        onApply={(f) => {
          // A deliberate "Apply": search now, no debounce.
          dispatch(draftFiltersEdited(f));
          const manual = !f.userLocation && !!(f.province || f.city);
          setHasManualFilter(manual);
          if (manual || (!f.userLocation && !manual)) setLiveCityLabel("");
          locationDisabledByUser.current = !f.userLocation && !manual;
          if (f.userLocation) setLocationStatus("granted");
          else if (manual) setLocationStatus("idle");
          loadDonors(f);
        }}
      />

      <AppModal
        visible={locationChoiceVisible}
        onClose={() => setLocationChoiceVisible(false)}
        tone="primary"
        icon="location-outline"
        title={t("shChooseLocationTitle")}
        message={t("shChooseLocationBody")}
        buttons={[
          {
            label: `${filters.userLocation ? "✓  " : ""}${t("shUseLiveLocation")}`,
            variant: filters.userLocation ? "primary" : "outline",
            onPress: () => {
              setLocationChoiceVisible(false);
              setHasManualFilter(false);
              locationDisabledByUser.current = false;
              resolveLocation();
            },
          },
          {
            label: `${!filters.userLocation && (filters.province || filters.city) ? "✓  " : ""}${t("shSelectManually")}`,
            variant: !filters.userLocation && (filters.province || filters.city) ? "primary" : "outline",
            onPress: () => {
              setLocationChoiceVisible(false);
              setSheetOpen(true);
            },
          },
        ]}
      />

      {availability.ui}
      <CoachMarks
        active={locationStatus !== "checking" && !locationChoiceVisible && !sheetOpen}
        screen="seeker-home"
        scroller={coachScroll.scroller}
        steps={[
          { title: t("coachHomeGuidedTitle"), description: t("coachHomeGuidedBody"), target: guidedSearchCoachRef },
          { title: t("coachHomeFiltersTitle"), description: t("coachHomeFiltersBody"), target: filtersCoachRef },
          { title: t("coachHomeStartTitle"), description: t("coachHomeStartBody"), target: startCoachRef },
          { title: t("coachHomeDirectoriesTitle"), description: t("coachHomeDirectoriesBody"), target: directoriesCoachRef },
          { title: t("coachHomeBloodTitle"), description: t("coachHomeBloodBody"), target: bloodGroupCoachRef },
          { title: t("coachHomeLocationTitle"), description: t("coachHomeLocationBody"), target: locationCoachRef },
          { title: t("coachHomeResultsTitle"), description: t("coachHomeResultsBody"), target: resultsCoachRef },
          { title: t("lc2CoachDockTitle"), description: t("lc2CoachDockBody"), target: dockCoachTarget, fixed: true, covers: "lc-dock" },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  addressLine: { alignItems: "center", gap: 6, minHeight: 28 },
  rowWrap: { borderLeftWidth: 1, borderRightWidth: 1 },
  rowInner: {
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
});
