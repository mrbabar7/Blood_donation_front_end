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
import SeekerCoachMarks from "../components/SeekerCoachMarks";
import Skeleton from "../components/Skeleton";
import AppModal, { AppModalTone } from "../components/AppModal";

import RescueEmergency from "../components/RescueEmergency";
import DirectoryGrid from "../components/DirectoryGrid";
import RatingModal from "../components/RatingModal";
import {
  Card as DCard,
  HomeHeader,
  LargeButton,
  SectionLabel,
} from "../components/DesignKit";
import DonorRow from "../components/DonorRow";
import { useLifecycleDiscovery } from "../hooks/useLifecycleDiscovery";
import LifecycleStartRequest from "../components/LifecycleStartRequest";
import { useLifecycleHome } from "../utils/lifecycleHomeStore";
import {
  useAvailabilityNotify,
  AvailabilityPatch,
} from "../hooks/useAvailabilityNotify";
import { buttonDepth, cardDepth } from "../theme/depth";
import { BUTTON_RADIUS } from "../theme/tokens";
import GlowBackground from "../components/GlowBackground";
import { LinearGradient } from "expo-linear-gradient";
import GradientTile from "../components/GradientTile";
import ModeSwitch from "../components/ModeSwitch";
import NearbyRadar from "../components/NearbyRadar";
import AnimatedNumber from "../components/AnimatedNumber";
import BloodDrop from "../components/BloodDrop";
import { useDesign } from "../theme/redesign";
import { F } from "../theme/fonts";
import { seekerApi } from "../api/seeker";
import { addressApi, Address } from "../api/address";
import { apiError } from "../api/client";
import { useLanguage } from "../context/LanguageContext";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";
import { useDonorRequests } from "../context/DonorRequestsContext";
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
  selectDonorHasMore,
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
import { createCoalescer } from "../utils/coalescer";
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

type DesignTokens = ReturnType<typeof useDesign>;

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

// A selectable blood-group / action chip from the quick search row.
function SearchChip({
  label,
  selected,
  onPress,
  mono,
  icon,
  fill,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  mono?: boolean;
  icon?: React.ReactNode;
  /** Stretch to the width of its grid cell (blood-group grid / Filters + Guided search row). */
  fill?: boolean;
}) {
  const d = useDesign();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => [
        styles.chip,
        fill && { width: "100%", paddingHorizontal: 6 },
        // 3D key: the selected blood group is a raised red key; the others are
        // white keys with a grey ledge. Both sink slightly while pressed.
        selected
          ? {
              backgroundColor: d.buttonBottom,
              borderColor: d.buttonBottom,
              ...buttonDepth(d.buttonBottom, pressed, 4),
            }
          : {
              backgroundColor: d.surface,
              borderColor: d.border,
              transform: [{ scale: pressed ? 0.98 : 1 }],
              ...cardDepth(d.dark, 1),
            },
      ]}
    >
      {icon ? <View style={{ marginRight: 8 }}>{icon}</View> : null}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={{
          fontFamily: mono ? (selected ? F.monoSemi : F.monoMed) : F.sansSemi,
          ...textScale("body"),
          color: selected ? "#FFFFFF" : d.ink,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

// Empty / loading / error body of the donor list. Subscribes to the store
// itself so the (large) dashboard doesn't re-render when only these change.
const DonorListEmpty = React.memo(function DonorListEmpty({
  onRetry,
  groups,
  radiusKm,
}: {
  onRetry: () => void;
  groups: string[];
  radiusKm: number | null;
}) {
  const d = useDesign();
  const { t } = useLanguage();
  const status = useAppSelector(selectDonorStatus);
  const error = useAppSelector(selectDonorError);

  if (status === "error") {
    return (
      <DCard
        style={{
          alignItems: "center",
          paddingVertical: 30,
          paddingHorizontal: 16,
          marginTop: 20,
        }}
      >
        <Icon
          name="cloud-offline-outline"
          size={30}
          tone="secondary"
          style={{ marginBottom: 10 }}
        />
        <Text
          style={{
            ...textStyle("button"),
            color: d.ink,
            marginBottom: 4,
            textAlign: "center",
          }}
        >
          {t("donorsLoadErrorTitle")}
        </Text>
        <Text
          style={{
            ...textStyle("body"),
            color: d.text2,
            textAlign: "center",
            marginBottom: 14,
          }}
        >
          {error && error.kind !== "network"
            ? error.message
            : t("donorsLoadErrorBody")}
        </Text>
        <SearchChip label={t("retryLabel")} onPress={onRetry} />
      </DCard>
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
    <DCard
      style={{
        alignItems: "center",
        paddingVertical: 30,
        paddingHorizontal: 16,
        marginTop: 20,
      }}
    >
      <Icon
        name="search-outline"
        size={30}
        tone="secondary"
        style={{ marginBottom: 10 }}
      />
      <Text
        style={{
          ...textStyle("button"),
          color: d.ink,
          marginBottom: 4,
          textAlign: "center",
        }}
      >
        {t("noDonorsFoundTitle")}
      </Text>
      <Text
        style={{ ...textStyle("body"), color: d.text2, textAlign: "center" }}
      >
        {groups.length > 0 && radiusKm
          ? t("noGroupDonorsWithin")
              .replace("{groups}", groups.join(", "))
              .replace("{km}", String(Math.round(radiusKm)))
          : t("noDonorsFound")}
      </Text>
    </DCard>
  );
});

// Shown instead of the list until at least one blood group is selected.
const PickGroupEmpty = React.memo(function PickGroupEmpty() {
  const d = useDesign();
  const { t } = useLanguage();
  return (
    <DCard
      style={{
        alignItems: "center",
        marginTop: 20,
        paddingVertical: 30,
        paddingHorizontal: 16,
      }}
    >
      <Icon
        name="water-outline"
        size={30}
        tone="secondary"
        style={{ marginBottom: 10 }}
      />
      <Text
        style={{
          ...textStyle("button"),
          color: d.ink,
          marginBottom: 4,
          textAlign: "center",
        }}
      >
        {t("shPickGroupTitle")}
      </Text>
      <Text
        style={{ ...textStyle("body"), color: d.text2, textAlign: "center" }}
      >
        {t("shPickGroupBody").replace("{km}", String(DEFAULT_NEARBY_KM))}
      </Text>
    </DCard>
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
      <DCard
        style={{
          alignItems: "center",
          paddingVertical: 18,
          paddingHorizontal: 16,
          marginTop: 10,
        }}
      >
        <Text
          style={{
            ...textStyle("body"),
            color: d.text2,
            textAlign: "center",
            marginBottom: 12,
          }}
        >
          {t("loadMoreDonorsFailed")}
        </Text>
        <SearchChip label={t("retryLabel")} onPress={onRetry} />
      </DCard>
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
  const lifecycleButtons = useLifecycleDiscovery();
  const { user } = useAuth();
  const bloodGroupCoachRef = useRef<View>(null);
  const locationCoachRef = useRef<View>(null);
  const filtersCoachRef = useRef<View>(null);
  const guidedSearchCoachRef = useRef<View>(null);
  const socket = useSocket();

  const {
    notifying,
    setStatus,
    mergeStatuses,
    reconcile,
    sendDirectRequest,
    queuePendingNotify,
    clearPendingNotify,
  } = useDonorRequests();

  const [infoModal, setInfoModal] = useState<{
    visible: boolean;
    tone: AppModalTone;
    title: string;
    message: string;
  }>({
    visible: false,
    tone: "primary",
    title: "",
    message: "",
  });
  const showInfoModal = useCallback(
    (tone: AppModalTone, title: string, message: string) => {
      setInfoModal({ visible: true, tone, title, message });
    },
    [],
  );
  const closeInfoModal = useCallback(
    () => setInfoModal((m) => ({ ...m, visible: false })),
    [],
  );

  const [addressPromptVisible, setAddressPromptVisible] = useState(false);
  const [locationChoiceVisible, setLocationChoiceVisible] = useState(false);
  const [ratingTarget, setRatingTarget] = useState<{
    requestId: string;
    donorId: string;
  } | null>(null);
  const [ratingSubmitting, setRatingSubmitting] = useState(false);

  const dispatch = useAppDispatch();
  const store = useAppStore();
  // Results, filters and pagination live in the Redux store (src/store/
  // donorSearchSlice.ts) - one source of truth, selective subscriptions.
  const donors = useAppSelector(selectDonorItems);
  const donorsRef = useRef<NearbyDonor[]>([]);
  donorsRef.current = donors;
  const donorsView = useMemo(
    () => mergeStatuses(donors),
    [mergeStatuses, donors],
  );
  const hasMore = useAppSelector(selectDonorHasMore);
  // "Notify me when available" on resting cards. The patch goes into the store
  // so the card (and the cached feed) reflect the server-confirmed state.
  const patchAvailability = useCallback(
    (donorId: string, patch: AvailabilityPatch) =>
      dispatch(donorPatched({ donorId, patch })),
    [dispatch],
  );
  const availability = useAvailabilityNotify(patchAvailability);
  const [stats, setStats] = useState({ active: 0, fulfilled: 0 });
  // New Request Lifecycle (D): the Active requests stat is the dock's number, and
  // Fulfilled adds the new engine's completed cards. Null while the switch is off.
  const lcHome = useLifecycleHome("seeker");
  // The 0s above are only a placeholder: until the first request resolves the
  // strip shows skeletons, and a failed first load shows "—", never fake zeros.
  const [statsState, setStatsState] = useState<"loading" | "ready" | "error">(
    "loading",
  );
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

  // Drops request-status overrides the server has now caught up with (see
  // DonorRequestsContext.reconcile) once a fetch that started at `startedAt`
  // has delivered rows.
  const syncOverrides = useCallback(
    (startedAt: number, firstPage: boolean) => {
      const st = store.getState().donorSearch;
      if (st.status !== "success") return;
      if (
        firstPage &&
        (st.fromCache || st.fetchedAt == null || st.fetchedAt < startedAt)
      )
        return;
      reconcile(
        startedAt,
        st.items.map((x) => x._id),
      );
    },
    [store, reconcile],
  );

  // Runs a search for `activeFilters` (default: what the chips show). The
  // store decides what is actually needed: nothing (fresh data), a silent
  // revalidation (stale data), or a reset with skeletons (new query).
  const loadDonors = useCallback(
    async (activeFilters?: Filters, force = false) => {
      const target = activeFilters ?? store.getState().donorSearch.draftFilters;
      const startedAt = Date.now();
      await dispatch(openDonorSearch(target, { force }));
      syncOverrides(startedAt, true);
    },
    [dispatch, store, syncOverrides],
  );

  const onEndReached = useCallback(() => {
    const startedAt = Date.now();
    const request = dispatch(loadMoreDonors());
    request?.then(() => syncOverrides(startedAt, false));
  }, [dispatch, syncOverrides]);

  const onRetryNextPage = useCallback(() => {
    dispatch(retryNextPage());
  }, [dispatch]);

  const loadRequests = useCallback(async (opts?: { fresh?: boolean }) => {
    try {
      // The strip only shows two numbers: ask for those, not the whole history.
      const { active, completed } = await seekerApi.myRequestCounts(opts);
      setStats({ active, fulfilled: completed });
      setStatsState("ready");
    } catch (err: any) {
      // not fatal — dashboard still usable for browsing donors. Keep resolved
      // numbers if we have them; otherwise mark as failed (not zero).
      setStatsState((cur) => (cur === "ready" ? cur : "error"));
    }
  }, []);

  // Socket-driven refreshes of the stats strip: a burst of status events (one per
  // lifecycle step, often several within a second) used to start one full
  // /seeker/my-requests call each. Now they collapse into one call, and a call
  // already running is never doubled (the extra ask becomes one follow-up).
  const loadRequestsRef = useRef(loadRequests);
  loadRequestsRef.current = loadRequests;
  const statsRefresh = useMemo(
    () => createCoalescer(() => loadRequestsRef.current(), 350),
    [],
  );
  useEffect(() => () => statsRefresh.cancel(), [statsRefresh]);

  useEffect(() => {
    if (!socket) return;
    const handleStatusUpdate = (payload: {
      requestId?: string;
      status?: string;
      donorId?: string;
      seekerId?: string;
    }) => {
      if (!payload?.requestId || !payload?.status) return;

      if (payload.seekerId && user?.userId && payload.seekerId !== user.userId)
        return;
      const targetId =
        payload.donorId ??
        donorsRef.current.find((x) => x.requestId === payload.requestId)?._id;

      const cancelled = payload.status === "cancelled_by_seeker";
      if (targetId)
        setStatus(targetId, payload.status as any, payload.requestId);
      dispatch(
        donorPatched({
          requestId: payload.requestId,
          donorId: payload.donorId,
          patch: cancelled
            ? { requestStatus: null, requestId: null }
            : { requestStatus: payload.status },
        }),
      );
      statsRefresh.schedule();
    };
    socket.on("blood_request_status_updated", handleStatusUpdate);
    return () => {
      socket.off("blood_request_status_updated", handleStatusUpdate);
    };
  }, [socket, user?.userId, statsRefresh, setStatus, dispatch]);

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

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      // Independent requests: run side by side; one failing never blocks the other.
      const tasks: Promise<unknown>[] = [loadRequests({ fresh: true })];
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

  const promptAddAddress = useCallback(() => {
    setAddressPromptVisible(true);
  }, []);

  const notify = useCallback(
    async (donorId: string, bloodType: string) => {
      // Known upfront (no primary address saved) — avoid a doomed round trip
      // and send the seeker straight to add one.
      if (hasAddress === false) {
        queuePendingNotify(donorId, bloodType);
        promptAddAddress();
        return;
      }
      // Per-card loading + the shared status update both live in
      // sendDirectRequest, so only this donor's card shows "Notifying…" and every
      // screen sees the new "Notified" state immediately.
      const result = await sendDirectRequest(donorId, bloodType);
      if (result.ok) {
        dispatch(
          donorPatched({
            donorId,
            patch: { requestStatus: "pending", requestId: result.requestId },
          }),
        );
        loadRequests();
        showInfoModal("success", t("requestSentTitle"), t("requestSentBody"));
        return;
      }
      // Fallback for a stale/unchecked local hasAddress state — the backend
      // is the source of truth (sendBloodRequest.js sets requiresAddress: true).
      if (result.requiresAddress) {
        setHasAddress(false);
        promptAddAddress();
        return;
      }
      if (!result.message) return; // duplicate tap while this card was already sending
      showInfoModal("danger", t("couldNotSendRequest"), result.message);
    },
    [
      t,
      loadRequests,
      hasAddress,
      promptAddAddress,
      showInfoModal,
      sendDirectRequest,
      queuePendingNotify,
      dispatch,
    ],
  );

  // Opens the star-rating modal for this donor — the actual API call happens
  // in submitRating below once the seeker picks a rating and taps Submit.
  const completeRequest = useCallback((requestId: string, donorId: string) => {
    setRatingTarget({ requestId, donorId });
  }, []);

  // Same rating flow used on the Requests tab — the backend's
  // POST /seeker/complete takes { requestId, rating } together.
  const submitRating = useCallback(
    async (stars: number) => {
      if (!ratingTarget) return;
      setRatingSubmitting(true);
      try {
        await seekerApi.completeDonation(ratingTarget.requestId, stars);
        setStatus(ratingTarget.donorId, "completed", ratingTarget.requestId);
        dispatch(
          donorPatched({
            donorId: ratingTarget.donorId,
            patch: { requestStatus: "completed" },
          }),
        );
        loadRequests();
        setRatingTarget(null);
        showInfoModal(
          "success",
          t("thankYouTitle"),
          t("markedCompleteStaySafe"),
        );
      } catch (err: any) {
        setRatingTarget(null);
        showInfoModal("danger", t("couldntComplete"), apiError(err).message);
      } finally {
        setRatingSubmitting(false);
      }
    },
    [ratingTarget, loadRequests, t, showInfoModal, setStatus, dispatch],
  );

  const openChat = useCallback(
    (requestId: string) => {
      router.push({ pathname: "/chat/[requestId]", params: { requestId } });
    },
    [router],
  );

  // DonorRow rounds the first/last card corners from index/total. Passing the
  // real list length would change `total` for EVERY row each time a page is
  // appended and defeat React.memo; only the last row gets an exact total, all
  // others a value that is constant while the list grows.
  const listLength = useRef(0);
  listLength.current = donorsView.length;
  const renderItem = useCallback(
    ({ item, index }: { item: NearbyDonor; index: number }) => (
      <DonorRow
        donor={item}
        index={index}
        total={index === listLength.current - 1 ? index + 1 : index + 2}
        onNotify={notify}
        onChat={openChat}
        onComplete={completeRequest}
        notifying={!!notifying[item._id]}
        onToggleAvailabilityNotify={availability.toggle}
        availabilityBusy={!!availability.busy[item._id]}
        lifecycle={lifecycleButtons}
      />
    ),
    [
      lifecycleButtons,
      notify,
      openChat,
      completeRequest,
      notifying,
      availability.toggle,
      availability.busy,
    ],
  );

  // Re-render rows when either a request or a subscription call changes state.
  const listExtra = useMemo(
    () => ({ notifying, busy: availability.busy }),
    [notifying, availability.busy],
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

  const header = useMemo(
    () => (
      <View>
        {hasAddress === null && !addressError && (
          <DCard style={{ padding: 14, marginBottom: 12 }}>
            <Skeleton width="55%" height={14} style={{ marginBottom: 8 }} />
            <Skeleton width="80%" height={12} />
          </DCard>
        )}

        {hasAddress === null && addressError && (
          <DCard
            style={{
              padding: 14,
              marginBottom: 12,
              flexDirection: rowDir,
              alignItems: "center",
            }}
          >
            <Icon name="cloud-offline-outline" size="medium" tone="secondary" />
            <Text
              style={[
                {
                  flex: 1,
                  ...textStyle("body"),
                  color: d.text2,
                  textAlign: align,
                },
                isRTL ? { marginRight: 12 } : { marginLeft: 12 },
              ]}
            >
              {t("addressLoadErrorTitle")}
            </Text>
            <Text
              onPress={loadPrimaryAddress}
              suppressHighlighting
              style={{ ...textStyle("label", "semibold"), color: d.teal }}
            >
              {t("retryLabel")}
            </Text>
          </DCard>
        )}

        {hasAddress === false && (
          <View
            style={[
              styles.warnCard,
              { backgroundColor: d.warnBg, borderColor: d.warnBorder },
            ]}
          >
            <View
              style={{
                flexDirection: rowDir,
                alignItems: "center",
                marginBottom: 6,
              }}
            >
              <Icon symbol="locationOn" size="medium" color={d.warnIcon} />
              <Text
                style={[
                  styles.warnTitle,
                  { color: d.warnText, textAlign: align },
                  isRTL ? { marginRight: 10 } : { marginLeft: 10 },
                ]}
              >
                {t("addAddressPromptTitle")}
              </Text>
            </View>
            <Text
              style={[styles.warnBody, { color: d.warnText, textAlign: align }]}
            >
              {t("addAddressPromptBody")}
            </Text>
            <LargeButton
              label={t("addAddressAction")}
              height={46}
              onPress={() =>
                router.push({
                  pathname: "/manage-addresses",
                  params: { openForm: "1" },
                })
              }
              style={{ marginTop: 12 }}
            />
          </View>
        )}

        {hasAddress === true && (
          <Pressable
            onPress={() => router.push("/manage-addresses")}
            accessibilityRole="button"
            style={{ marginBottom: 8 }}
          >
            <DCard style={[styles.addressCard, { flexDirection: rowDir }]}>
              <Icon symbol="locationOn" size="medium" color={d.teal} />
              <View
                style={[
                  { flex: 1 },
                  isRTL ? { marginRight: 12 } : { marginLeft: 12 },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.addressName,
                    { color: d.ink, textAlign: align },
                  ]}
                >
                  {primaryAddress
                    ? `${primaryAddress.city}, ${primaryAddress.province}`
                    : t("manageAddressesLabel")}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.addressNote,
                    { color: d.muted, textAlign: align },
                  ]}
                >
                  {t("shPrimaryNote")}
                </Text>
              </View>
              <View
                style={[
                  styles.changeBtn,
                  cardDepth(d.dark, 1),
                  { backgroundColor: d.surface, borderColor: d.border },
                ]}
              >
                <Text style={[styles.changeText, { color: d.ink }]}>
                  {t("shChange")}
                </Text>
              </View>
            </DCard>
          </Pressable>
        )}

        {/* Hero: selected blood group, Guided search + Filters (new design) */}
        <View
          style={[
            styles.heroCard,
            { borderColor: d.dark ? d.border : "#BFE6DC" },
          ]}
        >
          <LinearGradient
            pointerEvents="none"
            colors={d.dark ? ["#0F2B27", d.surface] : ["#C9EEE5", "#F6FCFA"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={{ flexDirection: rowDir }}>
            <View style={{ flex: 1 }}>
              {filters.bloodGroups.length > 0 && (
                <View
                  style={[
                    styles.heroPill,
                    {
                      backgroundColor: d.tealTint,
                      alignSelf: isRTL ? "flex-end" : "flex-start",
                    },
                  ]}
                >
                  <Text
                    style={{
                      ...textStyle("bodySmall", "semibold"),
                      color: d.teal,
                    }}
                  >
                    {filters.bloodGroups.join(", ")} {t("shSelected")}
                  </Text>
                </View>
              )}
              <Text
                style={[
                  styles.heroTitle,
                  { color: d.ink, textAlign: align },
                  isRTL && { lineHeight: 42 },
                ]}
              >
                {donorHeading}
              </Text>
              <Text
                style={[
                  { ...textStyle("bodySmall"), color: d.text2, marginTop: 4 },
                  { textAlign: align },
                ]}
              >
                {donors.length > 0
                  ? t(lcHome ? "lc2HeroCanRequest" : "shDonorsAvailableArea").replace(
                      "{n}",
                      `${totalDonorCount == null ? "…" : totalDonorCount}`,
                    )
                  : t("shDonorsAvailableNone")}
              </Text>
            </View>
            <BloodDrop
              width={98}
              label={
                filters.bloodGroups.length === 1
                  ? filters.bloodGroups[0]
                  : undefined
              }
            />
          </View>
          <View style={[{ flexDirection: rowDir, marginTop: 14 }]}>
            <View ref={guidedSearchCoachRef} collapsable={false} style={{ flex: 1.1 }}>
              <LargeButton
                label={t("guidedSearchLabel")}
                height={46}
                icon={
                  <Icon name="compass-outline" size="small" color="#FFFFFF" />
                }
                onPress={() => router.push("/guided-search")}
              />
            </View>
            <View style={{ width: 6 }} />
            <View ref={filtersCoachRef} collapsable={false} style={{ flex: 1 }}>
              <LargeButton
                label={
                  activeFilterCount > 0
                    ? `${t("shFilterCount")} ${activeFilterCount}`
                    : t("shFilterCount")
                }
                variant="outline"
                height={46}
                icon={
                  <Icon name="options-outline" size="small" tone="primary" />
                }
                onPress={() => setSheetOpen(true)}
              />
            </View>
          </View>
        </View>

        {/* Status tiles — active / fulfilled / donors shown (design: three separate tiles). */}
        <View style={[styles.statsRow, { flexDirection: rowDir }]}>
          {[
            { v: lcHome ? lcHome.activeCount : stats.active, l: t(lcHome ? "lc2StatActiveRequests" : "reqTabActive"), s: lcHome ? "ready" : statsState },
            { v: stats.fulfilled + (lcHome?.completedCount ?? 0), l: t("fulfilledLabel"), s: statsState },
            {
              v: totalDonorCount == null ? "…" : String(totalDonorCount),
              l: t("donorsShown"),
              // No group -> informative placeholder (no skeleton, nothing is fetched).
              // Skeleton only while a fetch for the selected group is really running
              // (or about to start: the live position is being resolved / debounce).
              s: !hasGroup
                ? "placeholder"
                : donors.length === 0 &&
                    (donorStatus === "loading" ||
                      (donorStatus === "idle" && canShowNearby) ||
                      locationStatus === "checking")
                  ? "loading"
                  : donors.length === 0 &&
                      (donorStatus === "error" || !canShowNearby)
                    ? "error"
                    : "ready",
            },
          ].map((it, i) => (
            <DCard
              key={it.l}
              style={[
                styles.statTile,
                i > 0 && (isRTL ? { marginRight: 10 } : { marginLeft: 10 }),
              ]}
            >
              {it.s === "placeholder" ? (
                <View
                  style={[
                    styles.statValue,
                    {
                      justifyContent: "center",
                      alignItems: isRTL ? "flex-end" : "flex-start",
                    },
                  ]}
                >
                  <Icon name="water-outline" size="medium" tone="secondary" />
                </View>
              ) : it.s === "loading" ? (
                <View style={[styles.statValue, { justifyContent: "center" }]}>
                  <Skeleton
                    width={36}
                    height={20}
                    style={{ alignSelf: isRTL ? "flex-end" : "flex-start" }}
                  />
                </View>
              ) : (
                <AnimatedNumber
                  value={it.s === "error" ? "—" : it.v}
                  style={[
                    styles.statValue,
                    { color: i === 1 ? d.teal : d.ink, textAlign: align },
                  ]}
                />
              )}
              <Text
                numberOfLines={it.s === "placeholder" ? 3 : 1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={[styles.statLabel, { color: d.text2, textAlign: align }]}
              >
                {it.s === "placeholder" ? t("donorsShownPickGroup") : it.l}
              </Text>
            </DCard>
          ))}
        </View>

        {/* Order: address -> card (hero + stats) -> directories -> search donors -> donors list.
            Directories (with the Rescue shortcut that always travelled with them) live up here,
            OUTSIDE the donor list, so the donors below are one continuous, uninterrupted list. */}
        {/* Start a request (new engine only): Simple, Streak, Appointment (board 03) */}
        {lifecycleButtons ? <LifecycleStartRequest /> : null}
        <DirectoryGrid />
        <RescueEmergency />

        {/* Search donors */}
        <View style={[styles.sectionLine, { flexDirection: rowDir }]}>
          <SectionLabel>{t("shSearchDonors")}</SectionLabel>
          <View
            style={[
              styles.hairline,
              { backgroundColor: d.divider },
              isRTL ? { marginRight: 10 } : { marginLeft: 10 },
            ]}
          />
        </View>
        {/* Blood groups: an even 4-column grid, so every key is the same size on every phone. */}
        <View ref={bloodGroupCoachRef} collapsable={false} style={[styles.keyGrid, { flexDirection: rowDir }]}>
          {QUICK_GROUPS.map((g) => (
            <View key={g} style={styles.keyCell}>
              <SearchChip
                fill
                label={g}
                mono
                selected={filters.bloodGroups.includes(g)}
                onPress={() => toggleQuickGroup(g)}
              />
            </View>
          ))}
        </View>
        <View ref={locationCoachRef} collapsable={false}>
          <DCard style={{ paddingHorizontal: 13, paddingVertical: 11, marginTop: 8, marginBottom: 8 }}>
            <View style={{ flexDirection: rowDir, alignItems: "center" }}>
              <Icon symbol="locationOn" size="small" tone="primary" />
              <View style={{ flex: 1, marginHorizontal: 9 }}>
                <Text style={{ ...textStyle("label", "semibold"), color: d.ink, textAlign: align }}>
                  {locationSummary}
                </Text>
              </View>
              <Pressable onPress={() => setLocationChoiceVisible(true)} accessibilityRole="button" hitSlop={8}>
                <Text style={{ ...textStyle("button"), color: d.teal }}>{t("shChange")}</Text>
              </Pressable>
            </View>
          </DCard>
        </View>
        {/* Results heading: title + "sorted by distance" on the left, "N+ FOUND" pill on the right. */}
        {canShowNearby && (
          <View style={[styles.resultsHead, { flexDirection: rowDir }]}>
            <View style={{ flex: 1 }}>
              <Text
                numberOfLines={1}
                style={[
                  styles.resultsTitle,
                  { color: d.ink, textAlign: align },
                ]}
              >
                {donorHeading}
              </Text>
              {locationStatus === "granted" && !!filters.userLocation && (
                <Text
                  style={[
                    styles.sortedNote,
                    { color: d.text2, textAlign: align },
                  ]}
                >
                  {t("shSortedByDistance")}
                </Text>
              )}
            </View>
            <View
              style={[
                styles.foundPill,
                { backgroundColor: d.okBg, borderColor: d.okBorder },
                isRTL ? { marginRight: 10 } : { marginLeft: 10 },
              ]}
            >
              <Text style={[styles.foundText, { color: d.okText }]}>
                {totalDonorCount == null ? "…" : totalDonorCount} {t("shFound").toUpperCase()}
              </Text>
            </View>
          </View>
        )}
        {canShowNearby && donors.length > 0 && (
          <NearbyRadar donors={donors.slice(0, 3)} />
        )}

        {hasGroup && locationStatus === "checking" && !hasManualFilter && (
          <DCard style={{ padding: 14, marginTop: 6, marginBottom: 8 }}>
            <Text
              style={{
                ...textStyle("body"),
                color: d.text2,
                textAlign: align,
              }}
            >
              {t("checkingLocation")}
            </Text>
          </DCard>
        )}
        {hasGroup && !canShowNearby && locationStatus === "error" && (
          <DCard style={{ padding: 16, marginTop: 6 }}>
            <View
              style={{
                flexDirection: rowDir,
                alignItems: "center",
                marginBottom: 6,
              }}
            >
              <Icon name="locate-outline" size="medium" tone="primary" />
              <Text
                style={[
                  styles.warnTitle,
                  { color: d.ink, textAlign: align },
                  isRTL ? { marginRight: 10 } : { marginLeft: 10 },
                ]}
              >
                {t("locationUnavailableTitle")}
              </Text>
            </View>
            <Text
              style={{
                ...textStyle("body"),
                color: d.text2,
                marginBottom: 14,
                textAlign: align,
              }}
            >
              {t("locationUnavailableBody")}
            </Text>
            <LargeButton
              label={t("retryLabel")}
              height={46}
              onPress={resolveLocation}
              style={{ marginBottom: 8 }}
            />
            <LargeButton
              label={t("setFiltersManually")}
              height={46}
              onPress={() => setSheetOpen(true)}
            />
          </DCard>
        )}
        {hasGroup && !canShowNearby && locationStatus === "denied" && (
          <DCard style={{ padding: 16, marginTop: 6 }}>
            <View
              style={{
                flexDirection: rowDir,
                alignItems: "center",
                marginBottom: 6,
              }}
            >
              <Icon name="locate-outline" size="medium" tone="primary" />
              <Text
                style={[
                  styles.warnTitle,
                  { color: d.ink, textAlign: align },
                  isRTL ? { marginRight: 10 } : { marginLeft: 10 },
                ]}
              >
                {t("locationOffTitle")}
              </Text>
            </View>
            <Text
              style={{
                ...textStyle("body"),
                color: d.text2,
                marginBottom: 14,
                textAlign: align,
              }}
            >
              {t("locationOffBody")}
            </Text>
            <LargeButton
              label={t("permOpenSettings")}
              height={46}
              onPress={openAppSettings}
              style={{ marginBottom: 8 }}
            />
            <LargeButton
              label={t("setFiltersManually")}
              height={46}
              onPress={() => setSheetOpen(true)}
            />
          </DCard>
        )}
      </View>
    ),
    [
      d,
      stats,
      statsState,
      donorStatus,
      loadPrimaryAddress,
      addressError,
      donors.length,
      totalDonorCount,
      hasMore,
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
    ],
  );

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <GlowBackground color={d.red} dark={d.dark} />
      <HomeHeader compact />
      <ModeSwitch />
      <FlatList
        data={canShowNearby ? donorsView : []}
        extraData={listExtra}
        keyExtractor={(x) => x._id}
        renderItem={renderItem}
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 6,
          paddingBottom: 100,
        }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListHeaderComponent={header}
        ListEmptyComponent={
          !hasGroup ? (
            <PickGroupEmpty />
          ) : canShowNearby ? (
            <DonorListEmpty
              onRetry={retryFeed}
              groups={filters.bloodGroups}
              radiusKm={
                filters.userLocation
                  ? (filters.maxDistanceKm ?? DEFAULT_NEARBY_KM)
                  : null
              }
            />
          ) : locationStatus === "checking" ? (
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
        lifecycle={!!lifecycleButtons}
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

      <AppModal
        visible={addressPromptVisible}
        onClose={() => {
          setAddressPromptVisible(false);
          clearPendingNotify();
        }}
        tone="warning"
        icon="location-outline"
        title={t("addressRequiredTitle")}
        message={t("addressRequiredBody")}
        buttons={[
          {
            label: t("cancelLabel"),
            variant: "outline",
            onPress: () => {
              setAddressPromptVisible(false);
              clearPendingNotify();
            },
          },
          {
            label: t("addAddressAction"),
            onPress: () => {
              setAddressPromptVisible(false);
              router.push({
                pathname: "/manage-addresses",
                params: { openForm: "1" },
              });
            },
          },
        ]}
      />

      <RatingModal
        visible={!!ratingTarget}
        onClose={() => setRatingTarget(null)}
        onSubmit={submitRating}
        submitting={ratingSubmitting}
        title={t("donationCompleteTitle")}
        message={t("rateThisDonorBody")}
      />

      <AppModal
        visible={infoModal.visible}
        onClose={closeInfoModal}
        tone={infoModal.tone}
        title={infoModal.title}
        message={infoModal.message}
      />

      {availability.ui}
      <SeekerCoachMarks
        active={locationStatus !== "checking"}
        storageKey={`@blood-donation/coach/seeker-home/${user?.userId ?? "guest"}`}
        steps={[
          { title: t("coachHomeBloodTitle"), description: t("coachHomeBloodBody"), targetRef: bloodGroupCoachRef },
          { title: t("coachHomeLocationTitle"), description: t("coachHomeLocationBody"), targetRef: locationCoachRef },
          { title: t("coachHomeFiltersTitle"), description: t("coachHomeFiltersBody"), targetRef: filtersCoachRef },
          { title: t("coachHomeGuidedTitle"), description: t("coachHomeGuidedBody"), targetRef: guidedSearchCoachRef },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  statsCard: { marginBottom: 12, overflow: "hidden" },
  statsRow: { marginBottom: 16 },
  statTile: { flex: 1, paddingHorizontal: 14, paddingVertical: 14 },
  changeBtn: {
    borderWidth: 1,
    borderRadius: BUTTON_RADIUS,
    paddingHorizontal: 16,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  foundPill: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  heroCard: {
    borderWidth: 1,
    borderRadius: 24,
    padding: 16,
    marginVertical: 14,
    overflow: "hidden",
  },
  heroPill: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 8,
  },
  heroTitle: { ...textStyle("h2", "bold"), lineHeight: 30 },
  statCell: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 14,
    alignItems: "center",
  },
  statValue: { ...textStyle("h2") },
  statLabel: {
    ...textStyle("bodySmall"),
    marginTop: 1,
  },

  addressCard: {
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  addressName: { ...textStyle("button") },
  addressNote: {
    ...textStyle("bodySmall"),
    marginTop: 1,
  },
  changeText: { ...textStyle("body", "semibold") },

  warnCard: { borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 8 },
  warnTitle: {
    flex: 1,
    ...textStyle("button"),
  },
  warnBody: { ...textStyle("body") },

  sectionLine: { alignItems: "center", marginBottom: 10 },
  hairline: { flex: 1, height: 1 },
  chipRow: { flexWrap: "wrap", gap: 8, marginBottom: 8 },
  keyGrid: { flexWrap: "wrap", justifyContent: "space-between" },
  keyCell: { width: "23.5%", marginBottom: 10 },
  toolRow: { gap: 10, marginBottom: 8 },
  toolCell: { flex: 1, minWidth: 0 },
  chip: {
    height: 52,
    minWidth: 48,
    borderRadius: BUTTON_RADIUS,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },

  resultsHead: {
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
    marginBottom: 6,
  },
  resultsTitle: {
    flex: 1,
    ...textStyle("h3"),
  },
  foundText: {
    ...textStyle("bodySmall", "bold"),
  },
  sortedNote: { ...textStyle("label", "regular") },

  rowWrap: { borderLeftWidth: 1, borderRightWidth: 1 },
  rowInner: {
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  donorName: { ...textStyle("button") },
  donorGroup: { ...textStyle("label", "semibold", "mono") },
  donorDistance: { ...textStyle("label", "regular", "mono") },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  donorStatus: { ...textStyle("bodySmall", "medium") },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
