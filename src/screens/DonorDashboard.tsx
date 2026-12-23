import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  Pressable,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { useFocusRefresh } from "../hooks/useFocusRefresh";
import Skeleton from "../components/Skeleton";
import AppModal from "../components/AppModal";
import RescueEmergency from "../components/RescueEmergency";
import DirectoryGrid from "../components/DirectoryGrid";
import { MaterialSymbolName } from "../theme/materialSymbolPaths";
import {
  Avatar,
  BloodTag,
  Card as DCard,
  HomeHeader,
  IconTile,
  LargeButton,
  SectionLabel,
  SmallButton,
  StatusPill,
} from "../components/DesignKit";
import { useDesign } from "../theme/redesign";
import { timeAgo } from "../utils/timeAgo";
import { donorApi } from "../api/donor";
import { useRequestActions } from "../hooks/useRequestActions";
import { REQUEST_PAGE_SIZE, useRequestList } from "../hooks/useRequestList";
import type { RowRules } from "../utils/requestPaging";
import { useActionToast } from "../components/ActionToast";
import { rowButtonState } from "../utils/requestActionLock";
import { apiError } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { useSocket } from "../context/SocketContext";
import { textStyle } from "../theme/typography";
import Icon from "../components/Icon";
import GlowBackground from "../components/GlowBackground";
import { LinearGradient } from "expo-linear-gradient";
import { cardDepth } from "../theme/depth";
import GradientTile from "../components/GradientTile";
import ModeSwitch from "../components/ModeSwitch";
import LifecycleAvailabilitySwitch from "../components/LifecycleAvailabilitySwitch";
import LifecycleDonorHome from "../components/LifecycleDonorHome";
import { useLifecycleHome } from "../utils/lifecycleHomeStore";
import AnimatedNumber from "../components/AnimatedNumber";
import Svg, {
  Path,
  Defs,
  LinearGradient as SvgGradient,
  Stop,
} from "react-native-svg";

// New design: big red blood drop with the blood group inside (replaces the square tag).
function BloodDrop({ label }: { label: string }) {
  return (
    <View
      style={{
        width: 78,
        height: 102,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg
        width={98}
        height={110}
        viewBox="0 0 78 92"
        style={{ position: "absolute" }}
      >
        <Defs>
          <SvgGradient id="drop" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#F75D73" />
            <Stop offset="1" stopColor="#D2405D" />
          </SvgGradient>
        </Defs>
        <Path
          d="M39 4 C39 4 8 38 8 58 a31 31 0 0 0 62 0 C70 38 39 4 39 4 Z"
          fill="url(#drop)"
        />
        <Path
          d="M22 52 C22 42 28 34 33 28"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth={4}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
      <Text
        style={{
          ...textStyle("h3", "bold", "mono"),
          color: "#FFFFFF",
          marginTop: 20,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

type DonorProfile = {
  fullName: string;
  bloodType: string;
  isAvailable: boolean;
  availabilitySwitch?: boolean | null;
  lastDonationDate: string | null;
  nextAvailableDate: string | null;
  district?: string;
  province?: string;
  livesSaved?: number;
};

type IncomingRequest = {
  _id: string;
  requestedBloodType: string;
  status: string;
  createdAt?: string;
  updatedAt?: string;
  seekerId: {
    fullName: string;
    location: string;
    city?: string;
    profilePicture?: string;
  };
};

// Incoming (waiting) requests are one server-paged list: the newest REQUEST_PAGE_SIZE (10, the app's
// request-list convention) load first, older ones load as the donor scrolls. Everything on this
// list is a waiting request, so every row belongs to the one "waiting" tab.
const WAITING_TABS = ["waiting"];
const WAITING_RULES: RowRules = { tabOf: () => "waiting" };
// How close to the bottom (px) the next page is requested.
const NEAR_BOTTOM_PX = 480;

// Equal-height status tile (screen 11): icon, big mono value, small label.
function StatTile({
  icon,
  value,
  label,
  loading = false,
  tint,
  valueColor,
}: {
  tint?: string;
  valueColor?: string;
  icon: React.ReactNode;
  value: string | number;
  label: string;
  loading?: boolean;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  return (
    <DCard style={styles.statTile}>
      <View style={{ alignItems: isRTL ? "flex-end" : "flex-start" }}>
        <IconTile tint={tint ?? d.teal} size={36}>
          {icon}
        </IconTile>
      </View>
      {loading ? (
        <View style={[styles.statValue, { justifyContent: "center" }]}>
          <Skeleton width="60%" height={18} />
        </View>
      ) : (
        <AnimatedNumber
          value={value}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={[
            styles.statValue,
            { color: valueColor ?? d.ink, textAlign: align },
          ]}
        />
      )}
      <Text
        numberOfLines={1}
        style={[styles.statLabel, { color: d.muted, textAlign: align }]}
      >
        {label}
      </Text>
    </DCard>
  );
}

// One entry in the 2x2 quick-action grid: icon + label on a single row.
function QuickAction({
  icon,
  label,
  color,
  kind = "teal",
  ionIcon,
  onPress,
}: {
  ionIcon?: React.ComponentProps<typeof Icon>["name"];
  icon: MaterialSymbolName;
  label: string;
  color: string;
  kind?: "teal" | "red" | "amber" | "indigo";
  onPress: () => void;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={styles.actionWrap}
    >
      {({ pressed }) => (
        <DCard
          style={[
            styles.actionTile,
            {
              flexDirection: isRTL ? "row-reverse" : "row",
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <GradientTile kind={kind} size={40}>
            {ionIcon ? (
              <Icon name={ionIcon} size="medium" color="#FFFFFF" />
            ) : (
              <Icon symbol={icon} size="medium" color="#FFFFFF" />
            )}
          </GradientTile>
          <Text
            numberOfLines={1}
            style={[
              styles.actionLabel,
              { color: d.ink },
              isRTL ? { marginRight: 12 } : { marginLeft: 12 },
            ]}
          >
            {label}
          </Text>
        </DCard>
      )}
    </Pressable>
  );
}

// Placeholder shown in place of a real incoming-request card while the very
// first fetch of this list is still in flight, so the screen never shows a
// blank gap or an abrupt pop-in once data arrives.
function RequestCardSkeleton() {
  return (
    <DCard style={{ padding: 14, marginBottom: 10 }}>
      <View
        style={{ flexDirection: "row", alignItems: "center", marginBottom: 14 }}
      >
        <Skeleton width={40} height={40} radius={20} />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Skeleton width="55%" height={14} style={{ marginBottom: 8 }} />
          <Skeleton width="75%" height={11} />
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Skeleton width="100%" height={40} radius={10} style={{ flex: 1 }} />
        <Skeleton width="100%" height={40} radius={10} style={{ flex: 1 }} />
      </View>
    </DCard>
  );
}

// Same shape as the status card (blood tag + name/meta, then the eligibility
// band) so nothing jumps when the real data replaces it. Deliberately says
// nothing about eligibility until the status request has actually resolved.
function ProfileCardSkeleton({ rowDir }: { rowDir: "row" | "row-reverse" }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  return (
    <DCard style={{ overflow: "hidden" }}>
      <View style={[styles.profileTop, { flexDirection: rowDir }]}>
        <Skeleton width={48} height={48} radius={11} />
        <View
          style={[
            { flex: 1 },
            isRTL ? { marginRight: 14 } : { marginLeft: 14 },
          ]}
        >
          <Skeleton width="55%" height={16} style={{ marginBottom: 8 }} />
          <Skeleton width="75%" height={12} />
        </View>
      </View>
      <View
        style={[
          styles.band,
          {
            flexDirection: rowDir,
            backgroundColor: d.surface,
          },
        ]}
      >
        <Skeleton width={28} height={28} radius={14} />
        <View
          style={[
            { flex: 1 },
            isRTL ? { marginRight: 12 } : { marginLeft: 12 },
          ]}
        >
          <Skeleton width="50%" height={14} style={{ marginBottom: 6 }} />
          <Skeleton width="70%" height={11} />
        </View>
      </View>
    </DCard>
  );
}

// "Before you decide" accordion on the not-yet-registered screen (11b).
function Accordion({
  items,
  initialOpen,
}: {
  items: { q: string; a: string }[];
  initialOpen: number;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const [open, setOpen] = useState<number | null>(initialOpen);
  return (
    <DCard style={{ overflow: "hidden" }}>
      {items.map((it, i) => {
        const isOpen = open === i;
        return (
          <View
            key={it.q}
            style={
              i > 0
                ? { borderTopWidth: 1, borderTopColor: d.divider }
                : undefined
            }
          >
            <Pressable
              onPress={() => setOpen(isOpen ? null : i)}
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              style={[
                styles.accRow,
                { flexDirection: isRTL ? "row-reverse" : "row" },
              ]}
            >
              <Text
                style={[
                  styles.accQ,
                  { color: d.ink, textAlign: isRTL ? "right" : "left" },
                ]}
              >
                {it.q}
              </Text>
              <Icon
                symbol={isOpen ? "expandLess" : "expandMore"}
                size="medium"
                tone="secondary"
              />
            </Pressable>
            {isOpen && (
              <Text
                style={[
                  styles.accA,
                  { color: d.text2, textAlign: isRTL ? "right" : "left" },
                ]}
              >
                {it.a}
              </Text>
            )}
          </View>
        );
      })}
    </DCard>
  );
}

export default function DonorDashboard() {
  const { t, isRTL, language } = useLanguage();
  const lcHome = useLifecycleHome("donor");
  const { user } = useAuth();
  const router = useRouter();
  const socket = useSocket();

  const [registered, setRegistered] = useState<boolean | null>(null);
  // loading -> first status request in flight; error -> it failed and there is
  // nothing resolved to show; ready -> `registered` is a real, resolved answer.
  const [statusState, setStatusState] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [donor, setDonor] = useState<DonorProfile | null>(null);
  const waitingList = useRequestList({
    tabKeys: WAITING_TABS,
    rules: WAITING_RULES,
    fetchPage: async (_tab, cursor, fresh) => {
      const res = await donorApi.myIncomingRequestsPage({
        tab: "waiting",
        limit: REQUEST_PAGE_SIZE,
        cursor,
        fresh,
      });
      const pg = res.data.pagination;
      return {
        rows: res.data.requests ?? [],
        hasMore: !!pg?.hasMore,
        nextCursor: pg?.nextCursor ?? null,
        counts: res.data.counts ?? null,
        raw: res.data,
      };
    },
  });
  const requests = waitingList.rows as IncomingRequest[];
  const {
    setRows: setRequests,
    upsert: upsertRequest,
    loadFirst: loadWaitingFirst,
    loadMore: loadWaitingMore,
  } = waitingList;
  const waitingTab = waitingList.tabs.waiting;
  // Total waiting on the server (not just the pages loaded so far).
  const waitingTotal = waitingList.counts?.waiting ?? requests.length;

  const [completed, setCompleted] = useState<IncomingRequest[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const [loadingRequests, setLoadingRequests] = useState(true);

  // with the themed pop-up card used app-wide.
  const [errorModal, setErrorModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
  }>({
    visible: false,
    title: "",
    message: "",
  });

  // Whether the last resolved status said "registered": lets later loads fetch the
  // two request lists at the same time as the status instead of after it.
  const knownRegistered = useRef(false);

  const load = useCallback(
    async (
      { fresh }: { fresh: boolean } = { fresh: false },
    ): Promise<boolean> => {
      // The pending and completed lists do not depend on each other, so they are
      // requested together. A failed "completed" list never hides the pending
      // ones (it just stays empty, as before).
      const loadLists = async () => {
        // Only the newest page of waiting requests; a pull-to-refresh (fresh) restarts the list,
        // a plain focus refresh merges into what is on screen (loaded pages are kept).
        const [pending, done] = await Promise.allSettled([
          loadWaitingFirst("waiting", { fresh, replace: fresh }),
          donorApi.myIncomingRequests("completed", { fresh, limit: 2 }),
        ]);
        if (pending.status === "rejected") throw pending.reason;
        setCompleted(
          done.status === "fulfilled" ? (done.value.data.requests ?? []) : [],
        );
      };
      try {
        if (knownRegistered.current) {
          // Registered donor (the usual case on every reload): status + both lists in
          // ONE round trip instead of three sequential ones.
          const [statusR, listsR] = await Promise.allSettled([
            donorApi.checkStatus({ fresh }),
            loadLists(),
          ]);
          // The status is applied first even when a list failed (same as the old
          // sequential order), then the failure is reported.
          if (statusR.status === "rejected") throw statusR.reason;
          setRegistered(statusR.value.data.registered);
          setDonor(statusR.value.data.donor ?? null);
          knownRegistered.current = !!statusR.value.data.registered;
          setStatusState("ready");
          if (listsR.status === "rejected") throw listsR.reason;
        } else {
          const statusRes = await donorApi.checkStatus({ fresh });
          setRegistered(statusRes.data.registered);
          setDonor(statusRes.data.donor ?? null);
          knownRegistered.current = !!statusRes.data.registered;
          setStatusState("ready");
          if (statusRes.data.registered) await loadLists();
        }
        return true;
      } catch (err: any) {
        // A failed request is NOT "not registered". Keep whatever was already
        // resolved (stale data beats a wrong conclusion); only when nothing has
        // resolved yet do we show an explicit error state with a retry.
        setStatusState((cur) => (cur === "ready" ? cur : "error"));
        return false;
      } finally {
        setLoadingRequests(false);
      }
    },
    [],
  );

  // Loads never overlap (extra asks become one follow-up), regaining focus only
  // reloads when something could have changed (>10 s, a mutation, or a request
  // event since the last load), and pull-to-refresh / Retry always hit the network.
  const { refresh } = useFocusRefresh(load);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh(true);
    } finally {
      setRefreshing(false);
    }
  };

  const retryStatus = () => {
    setStatusState("loading");
    setLoadingRequests(true);
    refresh(true);
  };

  useEffect(() => {
    if (!socket) return;
    const handleStatusUpdate = (payload: {
      requestId?: string;
      status?: string;
    }) => {
      if (!payload?.requestId) return;
      // Still pending (e.g. re-notified): the new-request event delivers the card.
      if (payload.status === "pending") return;
      // Accepted / expired at the 12 h deadline / released / ...: no longer a waiting request.
      setRequests((prev) => prev.filter((r) => r._id !== payload.requestId));
    };
    socket.on("blood_request_status_updated", handleStatusUpdate);
    return () => {
      socket.off("blood_request_status_updated", handleStatusUpdate);
    };
  }, [socket, setRequests]);

  useEffect(() => {
    if (!socket) return;
    const handleNewRequest = (payload: IncomingRequest) => {
      if (!payload?._id) return;
      upsertRequest(payload); // already known -> untouched (no duplicates); bumps the waiting total
    };
    socket.on("new_blood_request_received", handleNewRequest);
    return () => {
      socket.off("new_blood_request_received", handleNewRequest);
    };
  }, [socket, upsertRequest]);

  // ---- infinite scroll for incoming requests ----------------------------------------------
  const viewHeightRef = useRef(0);
  const contentHeightRef = useRef(0);
  const loadMoreRef = useRef<() => void>(() => {});
  loadMoreRef.current = () => {
    if (registered) loadWaitingMore("waiting");
  };
  // A short list (few requests, tall screen, or cards just accepted away) produces no scroll
  // events: keep filling until the screen is full or nothing is left.
  const fillIfShort = () => {
    if (
      !waitingTab?.loaded ||
      !waitingTab.hasMore ||
      waitingTab.loadingMore ||
      waitingTab.moreFailed
    )
      return;
    if (
      contentHeightRef.current > 0 &&
      contentHeightRef.current < viewHeightRef.current + NEAR_BOTTOM_PX
    )
      loadMoreRef.current();
  };
  useEffect(() => {
    fillIfShort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    waitingTab?.loaded,
    waitingTab?.hasMore,
    waitingTab?.loadingMore,
    waitingTab?.moreFailed,
    requests.length,
    registered,
  ]);

  // Per-request loading: only the tapped card shows the spinner; other cards stay
  // interactive. A synchronous lock inside run() makes a rapid double tap a no-op.
  const { active: activeActions, run: runAction } = useRequestActions();
  const { toast, showToast } = useActionToast();

  const respond = useCallback(
    async (id: string, action: "accept" | "reject") => {
      const result = await runAction(id, action, () =>
        action === "accept"
          ? donorApi.acceptRequest(id)
          : donorApi.rejectRequest(id),
      );
      if (!result.started) return; // already in flight for this request
      if (result.ok) {
        // Success feedback is unchanged: the card leaves the pending list.
        setRequests((prev) => prev.filter((r) => r._id !== id));
        showToast(
          t(
            action === "accept"
              ? "requestAcceptedToast"
              : "requestRejectedToast",
          ),
        );
        return;
      }
      const err: any = result.error;
      // The request expired (12 h deadline) or changed while this card was on screen:
      // it is no longer a pending request, so drop it.
      if (
        [
          "REQUEST_EXPIRED",
          "REQUEST_CANCELLED",
          "INVALID_STATE",
          "NOT_FOUND",
        ].includes(err?.response?.data?.code)
      ) {
        setRequests((prev) => prev.filter((r) => r._id !== id));
      }
      setErrorModal({
        visible: true,
        title: t("errorTitle"),
        message: apiError(err).message,
      });
    },
    [runAction, showToast, t],
  );

  const d = useDesign();
  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const dateLocale = language === "ur" ? "ur-PK" : "en-GB";
  const shortDate = (iso: string) =>
    new Date(iso).toLocaleDateString(dateLocale, {
      day: "numeric",
      month: "short",
    });
  const slotDate = (iso: string) =>
    new Date(iso).toLocaleDateString(language === "ur" ? "ur-PK" : "en-US", {
      month: "short",
      day: "numeric",
    });

  if (statusState === "ready" && registered === false) {
    const steps: { label: string; done: boolean }[] = [
      { label: t("dhStepAccount"), done: true },
      { label: t("dhStepBlood"), done: false },
      { label: t("dhStepLocation"), done: false },
    ];
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <HomeHeader showBell={false} compact />
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
        >
          <DCard style={{ padding: 16 }}>
            <View style={{ flexDirection: rowDir, alignItems: "center" }}>
              <Icon symbol="badge" size="medium" color={d.amber} />
              <Text
                style={[
                  styles.incomplete,
                  { color: d.amber },
                  isRTL ? { marginRight: 10 } : { marginLeft: 10 },
                ]}
              >
                {t("dhIncomplete").toUpperCase()}
              </Text>
            </View>
            <Text
              style={[styles.finishTitle, { color: d.ink, textAlign: align }]}
            >
              {t("dhFinishTitle")}
            </Text>
            <Text
              style={[styles.finishBody, { color: d.text2, textAlign: align }]}
            >
              {t("dhFinishBody")}
            </Text>
            <View style={{ marginTop: 14, marginBottom: 16 }}>
              {steps.map((st) => (
                <View
                  key={st.label}
                  style={{
                    flexDirection: rowDir,
                    alignItems: "center",
                    marginTop: 9,
                  }}
                >
                  {st.done ? (
                    <Icon symbol="checkCircle" size="medium" color={d.green} />
                  ) : (
                    <View style={[styles.stepCircle, { borderColor: d.dot }]} />
                  )}
                  <Text
                    style={[
                      styles.stepLabel,
                      { color: st.done ? d.text2 : d.ink },
                      isRTL ? { marginRight: 10 } : { marginLeft: 10 },
                    ]}
                  >
                    {st.label}
                  </Text>
                </View>
              ))}
            </View>
            <LargeButton
              label={t("registerAsDonor")}
              onPress={() => router.push("/(tabs)/profile")}
              height={52}
            />
          </DCard>

          <SectionLabel style={{ marginTop: 22, marginBottom: 10 }}>
            {t("dhBeforeYouDecide")}
          </SectionLabel>
          <Accordion
            initialOpen={1}
            items={[
              { q: t("dhFaqSafeQ"), a: t("dhFaqSafeA") },
              { q: t("dhFaqEligibleQ"), a: t("dhFaqEligibleA") },
              { q: t("dhFaqNumberQ"), a: t("dhFaqNumberA") },
            ]}
          />
        </ScrollView>
      </View>
    );
  }

  const eligible = !!donor?.isAvailable;
  const lastDate = donor?.lastDonationDate
    ? shortDate(donor.lastDonationDate)
    : null;
  const clearedDate = donor?.nextAvailableDate
    ? shortDate(donor.nextAvailableDate)
    : null;
  const bandSub = eligible
    ? lastDate && clearedDate
      ? t("dhClearedSince")
          .replace("{last}", lastDate)
          .replace("{since}", clearedDate)
      : lastDate
        ? `${t("lastDonationOn")} ${lastDate}`
        : t("dhNoDonationYet")
    : clearedDate
      ? t("dhEligibleAgain").replace("{date}", clearedDate)
      : lastDate
        ? `${t("lastDonationOn")} ${lastDate}`
        : "";
  const place = donor?.district ?? donor?.province ?? "";
  const meta = [
    place,
    t("dhDonationsCount").replace("{n}", String(donor?.livesSaved ?? 0)),
  ]
    .filter(Boolean)
    .join(" · ");
  const completedRecent = completed.slice(0, 2);

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <GlowBackground color={d.teal} dark={d.dark} />
      <HomeHeader compact />
      <ModeSwitch />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        scrollEventThrottle={100}
        onScroll={(e) => {
          const m = e.nativeEvent;
          if (
            m.layoutMeasurement.height + m.contentOffset.y >=
            m.contentSize.height - NEAR_BOTTOM_PX
          )
            loadMoreRef.current();
        }}
        onLayout={(e) => {
          viewHeightRef.current = e.nativeEvent.layout.height;
          fillIfShort();
        }}
        onContentSizeChange={(_w, h) => {
          contentHeightRef.current = h;
          fillIfShort();
        }}
      >
        {/* Status band — blood group, name and eligibility sit where a
            returning user looks first. */}
        {statusState === "loading" ? (
          <ProfileCardSkeleton rowDir={rowDir} />
        ) : statusState === "error" ? (
          <DCard style={{ padding: 16, alignItems: "center" }}>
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
              {t("homeLoadErrorTitle")}
            </Text>
            <Text
              style={{
                ...textStyle("body"),
                color: d.text2,
                textAlign: "center",
                marginBottom: 14,
              }}
            >
              {t("donorsLoadErrorBody")}
            </Text>
            <SmallButton
              label={t("retryLabel")}
              variant="outline"
              ink
              height={40}
              onPress={retryStatus}
            />
          </DCard>
        ) : (
          <DCard
            style={{
              overflow: "hidden",
              borderColor: d.dark ? d.border : "#BFE6DC",
            }}
          >
            <LinearGradient
              pointerEvents="none"
              colors={d.dark ? ["#0F2B27", d.surface] : ["#C9EEE5", "#F6FCFA"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={[styles.profileTop, { flexDirection: rowDir }]}>
              <BloodDrop label={donor?.bloodType ?? "—"} />
              <View
                style={[
                  { flex: 1 },
                  isRTL ? { marginRight: 14 } : { marginLeft: 14 },
                ]}
              >
                <View
                  style={[
                    styles.donorPill,
                    {
                      backgroundColor: "#D2405D",
                      alignSelf: isRTL ? "flex-end" : "flex-start",
                    },
                  ]}
                >
                  <Text
                    style={{
                      ...textStyle("bodySmall", "bold"),
                      color: d.onTeal,
                      fontSize: 11,
                    }}
                  >
                    {t("donorPillLabel")}
                  </Text>
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.profileName,
                    { color: d.ink, textAlign: align },
                  ]}
                >
                  {user?.name ?? donor?.fullName ?? t("donorFallbackName")}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.profileMeta,
                    { color: d.muted, textAlign: align },
                  ]}
                >
                  {meta}
                </Text>
              </View>
            </View>
            <View
              style={[
                styles.band,
                {
                  flexDirection: rowDir,
                  backgroundColor: eligible ? d.okBg : d.warnBg,
                  borderColor: eligible ? d.okBorder : d.warnBorder,
                  overflow: "hidden",
                },
              ]}
            >
              <LinearGradient
                colors={[d.surface, d.surface]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={StyleSheet.absoluteFill}
              />
              {eligible ? (
                <Icon
                  name="checkmark-circle-outline"
                  size={34}
                  color={d.logoBottom}
                />
              ) : (
                <Icon symbol="schedule" size="large" color={d.warnIcon} />
              )}
              <View
                style={[
                  { flex: 1 },
                  isRTL ? { marginRight: 12 } : { marginLeft: 12 },
                ]}
              >
                <Text
                  style={[
                    styles.bandTitle,
                    {
                      color: eligible ? d.okText : d.warnText,
                      textAlign: align,
                    },
                  ]}
                >
                  {eligible ? t("eligibleToDonate") : t("notEligibleYet")}
                </Text>
                {!!bandSub && (
                  <Text
                    style={[
                      styles.bandSub,
                      {
                        color: eligible ? d.okText : d.warnText,
                        textAlign: align,
                      },
                    ]}
                  >
                    {bandSub}
                  </Text>
                )}
              </View>
            </View>
          </DCard>
        )}

        {/* New Request Lifecycle: Available for new requests (board 10). Renders
            nothing unless the server answers engine "v2". */}
        {statusState === "ready" ? <LifecycleAvailabilitySwitch donor={donor} onChanged={retryStatus} /> : null}

        {/* New Request Lifecycle (E): four tiles, Needs your reply, Waiting on the
            seeker, completed summary. Replaces the stat tiles while the switch is on. */}
        <LifecycleDonorHome />

        {!lcHome ? (
        <View style={[styles.statsRow, { flexDirection: rowDir }]}>
          <StatTile
            tint={d.amber}
            icon={<Icon symbol="schedule" size="medium" color={d.amber} />}
            loading={statusState !== "ready" || loadingRequests}
            value={requests.length}
            label={t("pendingLabel")}
          />
          <StatTile
            tint={d.indigo}
            valueColor={d.teal}
            loading={statusState !== "ready"}
            icon={
              <Icon symbol="eventAvailable" size="medium" color={d.indigo} />
            }
            value={
              donor?.nextAvailableDate ? slotDate(donor.nextAvailableDate) : "—"
            }
            label={t("nextSlotLabel")}
          />
          <StatTile
            tint={d.teal}
            valueColor={d.teal}
            loading={statusState !== "ready"}
            icon={
              <Icon
                name={eligible ? "shield-checkmark-outline" : "moon-outline"}
                size="medium"
                tone="active"
              />
            }
            value={eligible ? t("readyLabel") : t("restingLabel")}
            label={t("statusLabelWord")}
          />
        </View>
        ) : null}

        <View style={{ height: 5 }} />
        <SectionLabel style={{ marginBottom: 10 }}>
          {t("quickActionsTitle")}
        </SectionLabel>
        <View style={styles.actionsGrid}>
          <QuickAction
            icon="badge"
            kind="red"
            label={t("donorCardShort")}
            color={d.red}
            onPress={() => router.push("/donor-card")}
          />
          <QuickAction
            icon="groups"
            ionIcon="star-outline"
            kind="amber"
            label={t("ourHeroes")}
            color={d.amber}
            onPress={() => router.push("/heroes")}
          />
        </View>
        <DirectoryGrid />

        <RescueEmergency />

        <View style={[styles.sectionRow, { flexDirection: rowDir }]}>
          <SectionLabel>{t("incomingRequestsTitle")}</SectionLabel>
          {waitingTotal > 0 && (
            <View
              style={[
                styles.waitPill,
                { backgroundColor: d.warnBg, borderColor: d.warnBorder },
              ]}
            >
              <Text style={[styles.waitText, { color: d.warnIcon }]}>
                {waitingTotal} {t("dhWaiting").toUpperCase()}
              </Text>
            </View>
          )}
        </View>

        {loadingRequests ? (
          <>
            <RequestCardSkeleton />
            <RequestCardSkeleton />
          </>
        ) : requests.length === 0 &&
          completedRecent.length === 0 &&
          !waitingTab?.hasMore ? (
          <DCard style={{ padding: 22, alignItems: "center" }}>
            <IconTile tint={d.teal} size={44}>
              <Icon symbol="verified" size="medium" color={d.teal} />
            </IconTile>
            <Text
              style={{
                ...textStyle("h3", "bold"),
                color: d.ink,
                marginTop: 12,
                textAlign: "center",
              }}
            >
              {t("donorAllCaughtUp")}
            </Text>
            <Text
              style={{
                ...textStyle("bodySmall"),
                color: d.text2,
                marginTop: 4,
                textAlign: "center",
              }}
            >
              {t("noPendingRequests")}
            </Text>
          </DCard>
        ) : (
          <>
            {requests.map((r) => {
              const where = r.seekerId?.city || r.seekerId?.location || "";
              const ago = r.createdAt ? timeAgo(r.createdAt, t) : "";
              return (
                <DCard
                  key={r._id}
                  style={[styles.reqCard, { overflow: "hidden" }]}
                >
                  <View style={{ flexDirection: rowDir, alignItems: "center" }}>
                    <Avatar
                      letter={r.seekerId?.fullName ?? "?"}
                      uri={r.seekerId?.profilePicture}
                      size={40}
                    />
                    <View
                      style={[
                        { flex: 1 },
                        isRTL ? { marginRight: 12 } : { marginLeft: 12 },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.reqName,
                          { color: d.ink, textAlign: align },
                        ]}
                      >
                        {r.seekerId?.fullName}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.reqMeta,
                          { color: d.muted, textAlign: align },
                        ]}
                      >
                        {[where, ago].filter(Boolean).join(" · ")}
                      </Text>
                    </View>
                    <BloodTag group={r.requestedBloodType} />
                  </View>
                  <View style={[styles.reqActions, { flexDirection: rowDir }]}>
                    <SmallButton
                      label={
                        rowButtonState(activeActions[r._id], "reject").loading
                          ? t("rejectingLabel")
                          : t("declineLabel")
                      }
                      variant="outline"
                      ink
                      flex
                      height={42}
                      loading={
                        rowButtonState(activeActions[r._id], "reject").loading
                      }
                      disabled={
                        rowButtonState(activeActions[r._id], "reject").disabled
                      }
                      onPress={() => respond(r._id, "reject")}
                    />
                    <SmallButton
                      label={
                        rowButtonState(activeActions[r._id], "accept").loading
                          ? t("acceptingLabel")
                          : t("acceptLabel")
                      }
                      variant="primary"
                      flex
                      height={42}
                      loading={
                        rowButtonState(activeActions[r._id], "accept").loading
                      }
                      disabled={
                        rowButtonState(activeActions[r._id], "accept").disabled
                      }
                      onPress={() => respond(r._id, "accept")}
                    />
                  </View>
                </DCard>
              );
            })}
            {/* Footer of the incoming list: the cards above stay; only this strip changes. */}
            {waitingTab?.loadingMore ? (
              <View
                style={{ paddingVertical: 14, alignItems: "center" }}
                accessibilityLabel={t("listLoadingMoreLabel")}
              >
                <ActivityIndicator size="small" color={d.teal} />
              </View>
            ) : waitingTab?.moreFailed ? (
              <Pressable
                onPress={() => loadMoreRef.current()}
                accessibilityRole="button"
                style={{
                  paddingVertical: 14,
                  alignItems: "center",
                  minHeight: 44,
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{
                    ...textStyle("label", "semibold"),
                    color: d.teal,
                    textAlign: "center",
                  }}
                >
                  {t("listLoadMoreFailed")}
                </Text>
              </Pressable>
            ) : null}
            {completedRecent.map((r) => (
              <DCard
                key={r._id}
                style={[
                  styles.reqCard,
                  { flexDirection: rowDir, alignItems: "center" },
                ]}
              >
                <Avatar
                  letter={r.seekerId?.fullName ?? "?"}
                  uri={r.seekerId?.profilePicture}
                  size={40}
                />
                <View
                  style={[
                    { flex: 1 },
                    isRTL ? { marginRight: 12 } : { marginLeft: 12 },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[styles.reqName, { color: d.ink, textAlign: align }]}
                  >
                    {r.seekerId?.fullName}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.reqMeta,
                      { color: d.muted, textAlign: align },
                    ]}
                  >
                    {[
                      r.seekerId?.city || r.seekerId?.location,
                      `${t("completedStatus").toLowerCase()} ${timeAgo(r.updatedAt ?? r.createdAt ?? "", t)}`.trim(),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                </View>
                <StatusPill kind="ok" icon="check" label={t("doneLabel")} />
              </DCard>
            ))}
          </>
        )}
      </ScrollView>

      <AppModal
        visible={errorModal.visible}
        onClose={() => setErrorModal((m) => ({ ...m, visible: false }))}
        tone="danger"
        title={errorModal.title}
        message={errorModal.message}
      />
      {toast}
    </View>
  );
}

const styles = StyleSheet.create({
  profileTop: { alignItems: "center", padding: 16 },
  donorPill: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 6,
  },
  bigTag: {
    width: 62,
    height: 62,
    borderRadius: 20,
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  bigTagText: { ...textStyle("h2", "bold", "mono") },
  profileName: { ...textStyle("h3", "bold") },
  profileMeta: {
    ...textStyle("label", "regular"),
    marginTop: 1,
  },
  band: {
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    marginHorizontal: 14,
    marginBottom: 14,
  },
  bandTitle: { ...textStyle("button") },
  bandSub: { ...textStyle("label", "regular"), marginTop: 1 },

  statsRow: { gap: 10, marginTop: 14, marginBottom: 22 },
  statTile: {
    flex: 1,
    minHeight: 92,
    paddingHorizontal: 12,
    paddingVertical: 12,
    justifyContent: "space-between",
  },
  statValue: {
    ...textStyle("h4", "medium", "mono"),
    marginTop: 6,
  },
  statLabel: { ...textStyle("bodySmall") },

  actionsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  actionWrap: { width: "48.5%", marginBottom: 10 },
  dirWrap: { width: "48.5%", marginBottom: 10 },
  dirTile: { padding: 14, minHeight: 128 },
  dirIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  dirTitle: { ...textStyle("body", "semibold") },
  dirSub: { ...textStyle("bodySmall"), marginTop: 2 },
  actionTile: { height: 54, alignItems: "center", paddingHorizontal: 14 },
  actionLabel: {
    flexShrink: 1,
    ...textStyle("body", "semibold"),
  },

  sectionRow: {
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  waitPill: {
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 8,
    height: 24,
    justifyContent: "center",
  },
  waitText: {
    ...textStyle("bodySmall", "semibold", "mono"),
  },

  reqCard: { padding: 14, marginBottom: 10 },
  urgentStrip: { position: "absolute", top: 0, bottom: 0, width: 3 },
  reqName: { ...textStyle("button") },
  reqMeta: { ...textStyle("bodySmall"), marginTop: 1 },
  reqActions: { gap: 10, marginTop: 14 },

  incomplete: {
    ...textStyle("bodySmall", "semibold", "mono"),
  },
  finishTitle: {
    ...textStyle("h2"),
    marginTop: 14,
  },
  finishBody: {
    ...textStyle("bodyLarge", "regular"),
    marginTop: 10,
  },
  stepCircle: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5 },
  stepLabel: { ...textStyle("body") },

  accRow: {
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 16,
  },
  accQ: { flex: 1, ...textStyle("button") },
  accA: {
    ...textStyle("body"),
    paddingHorizontal: 14,
    paddingBottom: 16,
    marginTop: -4,
  },

  note: {
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginTop: 14,
  },
  noteText: { flex: 1, ...textStyle("body") },
});
