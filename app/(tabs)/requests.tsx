import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRequestActions } from "../../src/hooks/useRequestActions";
import { useActionToast } from "../../src/components/ActionToast";
import { rowButtonState } from "../../src/utils/requestActionLock";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  Pressable,
  TextInput,
  Linking,
  ActivityIndicator,
} from "react-native";
import { useRouter, useLocalSearchParams, useFocusEffect } from "expo-router";
import LifecycleRequestsView from "../../src/components/LifecycleRequestsView";
import AppText from "../../src/components/AppText";
import { fetchEngineState } from "../../src/api/requests";
import { LEGACY, showsV2, type EngineState } from "../../src/utils/requestEngine";
import { useFocusRefresh } from "../../src/hooks/useFocusRefresh";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../../src/theme/ThemeContext";
import { typography, radii, BUTTON_RADIUS } from "../../src/theme/tokens";
import Card from "../../src/components/Card";
import Button from "../../src/components/Button";
import BadgePill from "../../src/components/BadgePill";
import Skeleton from "../../src/components/Skeleton";
import AppModal, { AppModalTone } from "../../src/components/AppModal";
import RatingModal from "../../src/components/RatingModal";
import { seekerApi } from "../../src/api/seeker";
import { useRole } from "../../src/context/RoleContext";
import { useNotificationActions } from "../../src/context/NotificationsContext";
import { donorApi } from "../../src/api/donor";
import AppHeader from "../../src/components/AppHeader";
import { useLanguage } from "../../src/context/LanguageContext";
import { useSocket } from "../../src/context/SocketContext";
import { useDonorRequests } from "../../src/context/DonorRequestsContext";
import { useDesign } from "../../src/theme/redesign";
import { MaterialSymbolName } from "../../src/theme/materialSymbolPaths";
import { timeAgo } from "../../src/utils/timeAgo";
import { reservationApi, Reservation } from "../../src/api/reservations";
import MessageProviderButton from "../../src/components/chat/MessageProviderButton";
import { apiError } from "../../src/api/client";
import {
  Card as DCard,
  SectionLabel as DSectionLabel,
  SmallButton,
  StatusPill,
  TabHeader,
} from "../../src/components/DesignKit";
import { textStyle } from "../../src/theme/typography";
import Icon from "../../src/components/Icon";
import {
  donorActionsFor,
  donorTabFor,
  formatCountdown,
  formatExactDateTime,
  isAcceptedFamily,
  isActiveStatus,
  lifecycleErrorCode,
  needsEscalation,
  needsRenotifyLabel,
  NUDGE_COOLDOWN_MS,
  nudgeRemainingSec,
  seekerActionsFor,
  seekerTabFor,
  STALE_CODES,
} from "../../src/utils/requestLifecycle";
import { patchRequestStatus } from "../../src/utils/requestListState";
import {
  REQUEST_PAGE_SIZE,
  useRequestList,
} from "../../src/hooks/useRequestList";
import type { RowRules } from "../../src/utils/requestPaging";
import RequestCard, {
  RequestCardAction,
  RequestCardLink,
} from "../../src/components/RequestCard";
import { StatusInfoModal } from "../../src/components/StatusBadge";
import type { RequestAction } from "../../src/utils/requestActionLock";

const RequestCardSkeleton = () => (
  <Card style={{ marginBottom: 12 }}>
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        marginBottom: 12,
      }}
    >
      <Skeleton width={90} height={22} radius={radii.pill} />
      <Skeleton width={70} height={22} radius={radii.pill} />
    </View>
    <Skeleton width="60%" height={15} style={{ marginBottom: 8 }} />
    <Skeleton width="40%" height={11} style={{ marginBottom: 16 }} />
    <Skeleton width="100%" height={40} radius={radii.md} />
  </Card>
);

const Empty = React.memo(function Empty({
  icon,
  tint,
  title,
  body,
  children,
}: {
  icon: MaterialSymbolName;
  tint: string;
  title: string;
  body: string;
  children?: React.ReactNode;
}) {
  const d = useDesign();
  return (
    <DCard
      style={{
        alignItems: "center",
        paddingVertical: 28,
        paddingHorizontal: 20,
        marginTop: 100,
      }}
    >
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: 26,
          backgroundColor: tint,
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 14,
        }}
      >
        <Icon symbol={icon} size="large" tone="secondary" />
      </View>
      <Text
        style={{
          ...textStyle("button"),
          color: d.ink,
          textAlign: "center",
          marginBottom: 6,
        }}
      >
        {title}
      </Text>
      <Text
        style={{
          ...textStyle("label", "regular"),
          color: d.text2,
          textAlign: "center",
          marginBottom: children ? 18 : 0,
        }}
      >
        {body}
      </Text>
      {children}
    </DCard>
  );
});

const Skel = React.memo(function Skel() {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const rowDir = isRTL ? "row-reverse" : "row";
  return (
    <DCard
      tone="soft"
      style={{
        marginBottom: 12,
        padding: 14,
        flexDirection: rowDir,
        alignItems: "center",
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          backgroundColor: d.dark ? d.canvasAlt : "#EDEFF1",
        }}
      />
      <View style={{ flex: 1, marginHorizontal: 12 }}>
        <View
          style={{
            height: 11,
            width: "62%",
            borderRadius: 5,
            backgroundColor: d.dark ? d.canvasAlt : "#EDEFF1",
            marginBottom: 8,
          }}
        />
        <View
          style={{
            height: 9,
            width: "42%",
            borderRadius: 5,
            backgroundColor: d.dark ? d.canvasAlt : "#F2F4F6",
          }}
        />
      </View>
    </DCard>
  );
});

// Donor request-card skeleton: same shell, avatar, name / meta lines, blood tag, "needed at"
// box, expiry line and the two action buttons as renderDonorPending, so loading previews the
// real card instead of a call-row. Uses the shared shimmer Skeleton (no new dependency).
const DonorRequestCardSkeleton = React.memo(
  function DonorRequestCardSkeleton() {
    const d = useDesign();
    const { isRTL } = useLanguage();
    const rowDir = isRTL ? "row-reverse" : "row";
    return (
      <View
        style={{
          backgroundColor: d.border,
          borderRadius: 14,
          marginBottom: 12,
        }}
      >
        <View
          style={[
            {
              backgroundColor: d.surface,
              marginTop: 1,
              marginBottom: 1,
              paddingVertical: 15,
              paddingHorizontal: 15,
              borderColor: d.border,
              borderTopRightRadius: 13,
              borderBottomRightRadius: 13,
              borderTopLeftRadius: 10,
              borderBottomLeftRadius: 10,
              borderWidth: 1,
            },
            isRTL ? { marginRight: 4 } : { marginLeft: 4 },
          ]}
        >
          <View style={{ flexDirection: rowDir, alignItems: "center" }}>
            <Skeleton width={38} height={38} radius={19} />
            <View
              style={[
                { flex: 1 },
                isRTL ? { marginRight: 12 } : { marginLeft: 12 },
              ]}
            >
              <Skeleton width="55%" height={14} style={{ marginBottom: 8 }} />
              <Skeleton width="75%" height={11} />
            </View>
            <Skeleton width={38} height={26} radius={radii.pill} />
          </View>
          <Skeleton
            width="100%"
            height={38}
            radius={10}
            style={{ marginTop: 14 }}
          />
          <Skeleton width="60%" height={11} style={{ marginTop: 12 }} />
          <View style={{ flexDirection: rowDir, marginTop: 14 }}>
            <Skeleton
              width="100%"
              height={46}
              radius={10}
              style={{ flex: 1 }}
            />
            <View style={{ width: 8 }} />
            <Skeleton
              width="100%"
              height={46}
              radius={10}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    );
  },
);

// Secondary "Send Reminder to Seeker". Disabled with a live countdown during the 10-minute
// cooldown (the server enforces the same rule with a 429, this is only a courtesy). It owns
// the once-a-second tick, so only this button re-renders while the countdown runs.
const ReminderButton = React.memo(function ReminderButton({
  lastNudgeAt,
  serverOffsetMs,
  loading,
  disabled,
  onPress,
}: {
  lastNudgeAt?: string | null;
  serverOffsetMs: number;
  loading?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const d = useDesign();
  const { t } = useLanguage();
  const [, setTick] = useState(0);
  const left = nudgeRemainingSec(lastNudgeAt as any, serverOffsetMs);
  const running = left > 0;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [running]);
  return (
    <View style={{ marginTop: 10 }}>
      <SmallButton
        label={
          left > 0
            ? t("lcReminderIn").replace("{time}", formatCountdown(left))
            : t("lcSendReminder")
        }
        variant="outline"
        icon={left > 0 ? "timer" : "notifications"}
        iconColor={left > 0 ? undefined : d.teal}
        height={43}
        style={{ borderRadius: 10 }}
        loading={loading}
        disabled={left > 0 || disabled}
        onPress={onPress}
      />
    </View>
  );
});

// Each tab of the Requests screen is its own server-paged list (10 per page, newest first; see
// hooks/useRequestList and utils/requestPaging). `tabOf` decides, from a row's CURRENT status, which
// tab shows it, so a status change moves the card instead of leaving a stale copy behind.
const SEEKER_TABS = ["active", "history"];
const DONOR_TABS = ["waiting", "accepted", "history"];
const SEEKER_RULES: RowRules = {
  tabOf: (r) => seekerTabFor(r.status),
  // The server lists "in progress" requests before "waiting" ones on the Active tab.
  rankOf: (r) => (isAcceptedFamily(r.status) ? 0 : 1),
  // Same rule as before: cancelled-by-seeker rows are never shown to the seeker.
  accept: (r) => r.status !== "cancelled_by_seeker",
};
const DONOR_RULES: RowRules = { tabOf: (r) => donorTabFor(r.status) };
// Page size of one scroll step, and how close to the bottom (px) the next page is requested.
const NEAR_BOTTOM_PX = 480;

// New Request Lifecycle (Step 8): while the server answers engine "v2", the tab
// shows the new Requests screen (boards 12–15) and the classic list is one tap away
// ("Earlier requests"). After the switch goes off, the classic list is back as the
// first view and requests made with the new engine stay one tap away, so no request
// is ever out of reach. A classic notification deep link (focus=…) opens the classic
// list, a new-engine link (lcTab=…) the new one. If the server could not be asked,
// a notice says so instead of silently showing the classic list as if it were all.
export default function Requests() {
  const { role } = useRole();
  const { t, isRTL } = useLanguage();
  const d = useDesign();
  const params = useLocalSearchParams<{ focus?: string; n?: string; lcTab?: string; lcChip?: string }>();
  const [state, setState] = useState<EngineState>(LEGACY);
  // The list the user asked for; null follows the server's engine.
  const [picked, setPicked] = useState<"new" | "classic" | null>(null);
  const check = useCallback(() => {
    let alive = true;
    fetchEngineState().then((s) => alive && setState(s));
    return () => {
      alive = false;
    };
  }, []);
  useFocusEffect(check);
  useEffect(() => {
    if (params.focus) setPicked("classic");
    else if (params.lcTab) setPicked("new");
  }, [params.focus, params.lcTab, params.n]);

  // With the new engine on, classic requests that are still open are announced above
  // the new list, so none is forgotten behind "Earlier requests".
  const on = state.engine === "v2";
  const [earlierOpen, setEarlierOpen] = useState(0);
  useFocusEffect(
    useCallback(() => {
      if (!on) return;
      let alive = true;
      const count =
        role === "donor"
          ? donorApi.myIncomingRequests("pending").then((res) => (res.data.requests ?? []).length)
          : seekerApi.myRequestCounts().then(({ active }) => active);
      count.then((n) => alive && setEarlierOpen(n)).catch(() => {});
      return () => {
        alive = false;
      };
    }, [on, role]),
  );

  const align = isRTL ? "right" : "left";
  const strip = (testID: string, text: string, action: string, onPress: () => void) => (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress} style={{ paddingVertical: 10, paddingHorizontal: 16, gap: 2, backgroundColor: d.tealTint }}>
      <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{text}</AppText>
      <AppText variant="label" weight="semibold" style={{ color: d.teal, textAlign: align }}>{action}</AppText>
    </Pressable>
  );
  if (showsV2(state) && (picked ?? (on ? "new" : "classic")) === "new") {
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <TabHeader title={t(role === "seeker" ? "myRequests" : "lc2RequestsForYou")} />
        <LifecycleRequestsView
          key={`${role ?? "none"}:${params.lcTab ?? ""}:${params.lcChip ?? ""}`}
          role={role === "donor" ? "donor" : "seeker"}
          onShowEarlier={() => setPicked("classic")}
          initialTab={params.lcTab === "history" ? "history" : "active"}
          initialChip={params.lcChip || null}
          notice={on ? (
            earlierOpen ? strip("lc-earlier-open", t("lc2EarlierOpen").replace("{n}", String(earlierOpen)), t("lc2EarlierOpenAction"), () => setPicked("classic")) : undefined
          ) : strip("lc-manage-notice", t("lc2ManageNotice"), t("lc2ManageBack"), () => setPicked("classic"))}
        />
      </View>
    );
  }
  const notice = !state.ok && state.failure !== "sign_in" && state.failure !== "not_found"
    ? strip("lc-engine-failed", t("lc2EngineCheckFailed"), t("lc2EngineRetry"), check)
    : showsV2(state) && !on
      ? strip("lc-manage-open", t("lc2ManageNotice"), t("lc2ManageOpen"), () => setPicked("new"))
      : undefined;
  return <LegacyRequests onShowNew={on ? () => setPicked("new") : undefined} notice={notice} />;
}

function LegacyRequests({ onShowNew, notice }: { onShowNew?: () => void; notice?: React.ReactNode }) {
  const { theme } = useAppTheme();
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const router = useRouter();
  const { role } = useRole();
  const { markReadByRequest } = useNotificationActions();
  // Set by notification deep links (utils/notificationRouting.ts): which item to
  // show, which tab it lives in, and `n` to re-run when the same item is opened again.
  const params = useLocalSearchParams<{
    focus?: string;
    tab?: string;
    n?: string;
  }>();
  const socket = useSocket();
  // "Re-notify" on a closed request goes through the shared direct-request sender (the same
  // one the Home cards use), so every screen showing that donor updates together.
  const { sendDirectRequest } = useDonorRequests();
  const [reservations, setReservations] = useState<Reservation[]>([]);
  // Seeker requests (one server-paged list per tab: Active / History).
  const seekerList = useRequestList({
    tabKeys: SEEKER_TABS,
    rules: SEEKER_RULES,
    fetchPage: async (tab, cursor, fresh) => {
      const res = await seekerApi.myRequestsPage({
        tab: tab as "active" | "history",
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
  const directRequests = seekerList.rows;
  const setDirectRequests = seekerList.setRows;
  // Donors that already have an open request (server-computed for the whole list, so Re-notify
  // stays correct even when the Active tab is only partly loaded).
  const [serverOpenDonorIds, setServerOpenDonorIds] = useState<string[]>([]);
  // Server-computed: "Re-notify Released Donors (N)" visibility/count, and the temporary
  // "complete your previous request first" send block.
  const [renotify, setRenotify] = useState<{ count: number; visible: boolean }>(
    { count: 0, visible: false },
  );
  const [sendBlocked, setSendBlocked] = useState(false);
  // Donor requests (one server-paged list per tab: Waiting / Accepted / History).
  const donorList = useRequestList({
    tabKeys: DONOR_TABS,
    rules: DONOR_RULES,
    fetchPage: async (tab, cursor, fresh) => {
      const res = await donorApi.myIncomingRequestsPage({
        tab: tab as "waiting" | "accepted" | "history",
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
  const donorRequests = donorList.rows;
  const setDonorRequests = donorList.setRows;
  const [refreshing, setRefreshing] = useState(false);
  const [seekerTab, setSeekerTab] = useState<"active" | "history">("active");
  const [donorTab, setDonorTab] = useState<"waiting" | "accepted" | "history">(
    "waiting",
  );
  // The request being highlighted (from a notification tap, or the
  // one the user just acted on) and the scroll view used to bring it into view.
  const [focusId, setFocusId] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const focusTimer = useRef<ReturnType<typeof setTimeout>>();
  const showFocus = useCallback((id: string | null) => {
    setFocusId(id);
    if (focusTimer.current) clearTimeout(focusTimer.current);
    if (id) focusTimer.current = setTimeout(() => setFocusId(null), 5000);
  }, []);
  useEffect(
    () => () => {
      if (focusTimer.current) clearTimeout(focusTimer.current);
    },
    [],
  );

  const [loading, setLoading] = useState(true);

  const [serverOffsetMs, setServerOffsetMs] = useState(0);

  const [statusInfo, setStatusInfo] = useState<string | null>(null);
  const [tabError, setTabError] = useState(false);
  // Scroll metrics for infinite scrolling.
  const viewHeightRef = useRef(0);
  const contentHeightRef = useRef(0);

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

  const [confirmModal, setConfirmModal] = useState<{
    visible: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    // Optional so the existing "cancel request" flows keep their Keep it / Yes, cancel buttons.
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: "primary" | "danger";
  }>({
    visible: false,
    title: "",
    message: "",
    onConfirm: () => {},
  });
  const closeConfirmModal = useCallback(
    () => setConfirmModal((m) => ({ ...m, visible: false })),
    [],
  );

  // Free-text prompt used by "Report delay" (seeker) and "I can't donate at this time" (donor).
  const [prompt, setPrompt] = useState<{
    kind: "report" | "cannot";
    requestId: string;
  } | null>(null);
  const [promptText, setPromptText] = useState("");
  const [ratingRequestId, setRatingRequestId] = useState<string | null>(null);
  const [ratingSubmitting, setRatingSubmitting] = useState(false);
  const roleRef = useRef(role);
  roleRef.current = role;
  // The tab being shown, readable from callbacks without re-creating them.
  const seekerTabRef = useRef(seekerTab);
  seekerTabRef.current = seekerTab;
  const donorTabRef = useRef(donorTab);
  donorTabRef.current = donorTab;
  const {
    loadFirst: seekerLoadFirst,
    loadMore: seekerLoadMore,
    ensureTab: seekerEnsureTab,
    markStale: seekerMarkStale,
  } = seekerList;
  const {
    loadFirst: donorLoadFirst,
    loadMore: donorLoadMore,
    ensureTab: donorEnsureTab,
    markStale: donorMarkStale,
    upsert: donorUpsert,
  } = donorList;
  // Returns false when something failed (so the focus policy retries next time) or when the
  // role changed while the request was in flight (the other role's load owns the screen now).
  const load = useCallback(
    async (
      { fresh }: { fresh: boolean } = { fresh: false },
    ): Promise<boolean> => {
      const startedRole = role;
      let ok = true;
      if (role === "seeker") {
        // Only the tab on screen is downloaded (newest 10); the other tab loads the first time it is
        // shown. Pull-to-refresh (`fresh`) starts the visible tab over from its first page.
        // Reservations and the request list are independent: fetched side by side, and one
        // failing never blanks the other (each keeps its previous contents, as before).
        const tab = seekerTabRef.current;
        const [resv, reqs] = await Promise.allSettled([
          reservationApi.mine(),
          // The first page also returns the lifecycle flags the server computes (bulk re-notify
          // count, send block), the tab totals and the donors that already have an open request.
          seekerLoadFirst(tab, { replace: fresh, fresh }),
        ]);
        if (roleRef.current !== startedRole) return false;
        if (resv.status === "fulfilled")
          setReservations(resv.value.data.reservations ?? []);
        else ok = false;
        if (reqs.status === "fulfilled") {
          const data = reqs.value ?? {};
          setServerOpenDonorIds(
            Array.isArray(data.openDonorIds)
              ? data.openDonorIds.map(String)
              : [],
          );
          setRenotify({
            count: Number(data.renotifyReleased?.count ?? 0),
            visible: !!data.renotifyReleased?.visible,
          });
          setSendBlocked(!!data.sendBlocked);
          setTabError(false);
          seekerMarkStale(tab); // the other tab is refreshed when it is next shown
        } else {
          ok = false;
          setTabError(true);
        }
      } else {
        try {
          const tab = donorTabRef.current;
          const data = await donorLoadFirst(tab, { replace: fresh, fresh });
          if (roleRef.current !== startedRole) return false;
          const serverMs = Date.parse(data?.serverTime);
          if (Number.isFinite(serverMs))
            setServerOffsetMs(serverMs - Date.now());
          setTabError(false);
          donorMarkStale(tab);
        } catch {
          ok = false;
          setTabError(true);
        }
      }
      setLoading(false);
      return ok;
    },
    [role, seekerLoadFirst, donorLoadFirst, seekerMarkStale, donorMarkStale],
  );

  // Showing a tab for the first time (or after something changed): load ITS newest page. The
  // visible rows of other tabs stay on screen meanwhile - only this tab shows a placeholder.
  useEffect(() => {
    if (loading) return;
    const pending =
      role === "seeker" ? seekerEnsureTab(seekerTab) : donorEnsureTab(donorTab);
    if (!pending) return;
    setTabError(false);
    pending.catch(() => setTabError(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, seekerTab, donorTab, loading]);

  const { refresh, schedule } = useFocusRefresh(load);

  const scheduleRef = useRef(schedule);
  scheduleRef.current = schedule;

  useEffect(() => {
    if (!socket) return;
    const handleStatusUpdate = (payload: {
      requestId?: string;
      status?: string;
      [k: string]: any;
    }) => {
      if (!payload?.requestId || !payload?.status) return;
      const patch = (prev: any[]) => patchRequestStatus(prev, payload);
      setDonorRequests(patch);
      setDirectRequests(patch);

      scheduleRef.current(300);
    };
    // Reconnect after being offline: catch up on whatever changed meanwhile.
    const handleConnect = () => scheduleRef.current(300);
    socket.on("blood_request_status_updated", handleStatusUpdate);
    socket.on("connect", handleConnect);
    return () => {
      socket.off("blood_request_status_updated", handleStatusUpdate);
      socket.off("connect", handleConnect);
    };
  }, [socket]);

  // Backend now emits "new_blood_request_received" the instant a seeker sends
  // this donor a request (see sendBloodRequest.js), shaped exactly like the
  // items load() already fetches for donorRequests. Before this, a donor on
  // this tab never saw a new request appear until they left and came back
  // (or pulled to refresh) — this makes it show up instantly instead.
  useEffect(() => {
    if (!socket || role === "seeker") return;
    const handleNewRequest = (payload: any) => {
      if (!payload?._id) return;
      donorUpsert(payload); // already-known requests are left untouched (no duplicate card)
    };
    socket.on("new_blood_request_received", handleNewRequest);
    return () => {
      socket.off("new_blood_request_received", handleNewRequest);
    };
  }, [socket, role, donorUpsert]);

  // The donor marked one of the seeker's accepted requests as donated (see
  // donorController/markDonated.js) — patches the card live so the "please
  // confirm" notice appears immediately instead of waiting for this tab to
  // next regain focus.
  useEffect(() => {
    if (!socket || role !== "seeker") return;
    const handler = (payload: {
      requestId?: string;
      donorMarkedDonatedAt?: string;
    }) => {
      if (!payload?.requestId) return;
      setDirectRequests((prev) =>
        prev.map((r) =>
          r._id === payload.requestId
            ? { ...r, donorMarkedDonatedAt: payload.donorMarkedDonatedAt }
            : r,
        ),
      );
    };
    socket.on("donor_marked_donated", handler);
    return () => {
      socket.off("donor_marked_donated", handler);
    };
  }, [socket, role]);

  // The chat for one of these requests was just auto-deleted (donation
  // completed, or the 3-day unconfirmed timeout — see backend's
  // chatCleanupService.js/chatCleanupCron.js). A simple refetch is enough:
  // this only changes an informational badge/notice, not anything the user
  // is mid-action on, so there's no state worth patching in place here.
  useEffect(() => {
    if (!socket) return;
    const handler = () => scheduleRef.current(300);
    socket.on("chat_history_deleted", handler);
    return () => {
      socket.off("chat_history_deleted", handler);
    };
  }, [socket]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh(true); // pull-to-refresh always hits the network
    } finally {
      setRefreshing(false); // never leave the spinner stuck
    }
  };

  // Notification deep link: jump to the right tab for this role and highlight
  // the item. Opening it also clears its unread notifications.
  useEffect(() => {
    if (!params.focus) return;
    const tab = params.tab;
    if (role === "seeker" && (tab === "active" || tab === "history"))
      setSeekerTab(tab);
    if (
      role === "donor" &&
      (tab === "waiting" || tab === "accepted" || tab === "history")
    )
      setDonorTab(tab);
    showFocus(params.focus);
    markReadByRequest(params.focus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.focus, params.tab, params.n, role]);

  // Wraps a list item: outlines it while focused and scrolls it into view.
  const frame = (id: string, node: React.ReactNode) => {
    const focused = focusId === id;
    return (
      <View
        key={id}
        onLayout={
          focused
            ? (e) =>
                scrollRef.current?.scrollTo({
                  y: Math.max(0, e.nativeEvent.layout.y - 12),
                  animated: true,
                })
            : undefined
        }
      >
        {node}
        {focused && (
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 12,
              borderWidth: 2,
              borderColor: d.teal,
              borderRadius: 14,
            }}
          />
        )}
      </View>
    );
  };

  const cancelDirectRequestNow = (r: any) => {
    setConfirmModal({
      visible: true,
      title: t("cancelThisRequestTitle"),
      message: t("cancelDirectRequestBody"),
      onConfirm: async () => {
        closeConfirmModal();
        try {
          await seekerApi.cancelRequest(r.donorId._id);
          await load();
        } catch (err: any) {
          showInfoModal(
            "danger",
            t("couldntCancel"),
            err?.response?.data?.message ?? t("pleaseTryAgain"),
          );
        }
      },
    });
  };

  // Opens the star-rating modal — the actual API call happens in
  // submitDirectRating below once the seeker picks a rating and taps Submit.
  // Same rating flow used on the seeker dashboard
  // screens (backend's POST /seeker/complete takes { requestId, rating }
  // together) — a direct accepted request had no way to be
  // marked complete from this screen before, leaving the seeker stuck on
  // "chat only" forever.
  const completeDirectRequest = (requestId: string) => {
    setRatingRequestId(requestId);
  };

  const submitDirectRating = useCallback(
    async (stars: number) => {
      if (!ratingRequestId) return;
      setRatingSubmitting(true);
      try {
        await seekerApi.completeDonation(ratingRequestId, stars);
        await load();
        // Completed requests live under History — follow it there.
        setSeekerTab("history");
        showFocus(ratingRequestId);
        markReadByRequest(ratingRequestId);
        setRatingRequestId(null);
        showInfoModal(
          "success",
          t("thankYouTitle"),
          t("markedCompleteStaySafe"),
        );
      } catch (err: any) {
        setRatingRequestId(null);
        showInfoModal(
          "danger",
          t("couldntComplete"),
          err?.response?.data?.message ?? t("pleaseTryAgain"),
        );
      } finally {
        setRatingSubmitting(false);
      }
    },
    [ratingRequestId, load, t, showInfoModal],
  );

  // Consistent colour-coded status pill (+ matching icon and bottom strip
  // colour) for every request card below, instead of a bare grey
  // capitalised string.
  const statusMeta = (
    status: string,
  ): {
    label: string;
    color: string;
    bg: string;
    icon: keyof typeof Ionicons.glyphMap;
  } => {
    switch (status) {
      case "pending":
        return {
          label: t("pendingLabel"),
          color: theme.attention,
          bg: theme.attention + "22",
          icon: "time-outline",
        };
      case "accepted":
        return {
          label: t("acceptedLabel"),
          color: theme.secondary,
          bg: theme.secondary + "22",
          icon: "checkmark-circle-outline",
        };
      case "rejected":
        return {
          label: t("rejectedLabel"),
          color: theme.accent,
          bg: theme.accent + "22",
          icon: "close-circle-outline",
        };
      case "completed":
        return {
          label: t("completedStatus"),
          color: theme.success,
          bg: theme.success + "22",
          icon: "checkmark-done-circle-outline",
        };
      case "cancelled":
        return {
          label: t("cancelledStatus"),
          color: theme.textSecondary,
          bg: theme.border,
          icon: "ban-outline",
        };
      default:
        return {
          label: status,
          color: theme.textSecondary,
          bg: theme.border,
          icon: "ellipse-outline",
        };
    }
  };

  // Per-request loading (keyed by request id) — no global isLoading flag, so the
  // other cards stay tappable while one is processing. The lock inside run()
  // blocks rapid double taps synchronously.
  const { active: activeActions, run: runAction } = useRequestActions();
  const { toast, showToast } = useActionToast();

  const actOnRequest = useCallback(
    async (requestId: string, action: "accept" | "reject") => {
      const result = await runAction(requestId, action, () =>
        action === "accept"
          ? donorApi.acceptRequest(requestId)
          : donorApi.rejectRequest(requestId),
      );
      if (!result.started) return; // already in flight for this request
      if (result.ok) {
        await load();
        // Follow the request to its new tab instead of leaving the user on a
        // list it just left.
        setDonorTab(action === "accept" ? "accepted" : "history");
        showFocus(requestId);
        markReadByRequest(requestId);
        showToast(
          t(
            action === "accept"
              ? "requestAcceptedToast"
              : "requestRejectedToast",
          ),
        );
        return;
      }
      // e.g. 409 REQUEST_CANCELLED: the seeker cancelled while this card was
      // on screen — refetch so it moves out of Waiting into History.
      const err: any = result.error;
      await load();
      setDonorTab("history");
      showFocus(requestId);
      showInfoModal(
        "danger",
        t("couldntUpdate"),
        err?.response?.data?.message ?? t("pleaseTryAgain"),
      );
    },
    [
      runAction,
      load,
      showFocus,
      markReadByRequest,
      showInfoModal,
      showToast,
      t,
    ],
  );

  // ---- Donation lifecycle actions (server state machine) --------------------------
  // Every action: per-request lock (no double taps) -> API -> ALWAYS resync from the
  // server. A stale / conflicting answer (request expired, already released, donor busy,
  // ...) refreshes the list and explains why instead of leaving a dead button on screen.
  const busy = (id: string, action: RequestAction) =>
    rowButtonState(activeActions[id], action);

  const runLifecycle = useCallback(
    async (
      requestId: string,
      action: RequestAction,
      call: () => Promise<any>,
      successToast?: Parameters<typeof t>[0],
      onOk?: (value: any) => void,
    ): Promise<boolean> => {
      const result = await runAction(requestId, action, call);
      if (!result.started) return false; // already in flight for this request
      if (result.ok) {
        // Reflect the server's answer on screen at once (e.g. hide "I can't donate" the
        // moment Donation Started succeeds); the resync below then confirms it.
        if (onOk) onOk(result.value);
        await load();
        showFocus(requestId);
        markReadByRequest(requestId);
        if (successToast) showToast(t(successToast));
        return true;
      }
      const err: any = result.error;
      const code = lifecycleErrorCode(err);
      await load();
      if (!err?.response) {
        showInfoModal("warning", t("couldntUpdate"), t("lcOffline"));
      } else if (code && STALE_CODES.has(code)) {
        showInfoModal(
          "warning",
          t("couldntUpdate"),
          err.response.data?.message ?? t("lcRequestChanged"),
        );
      } else {
        showInfoModal(
          "danger",
          t("couldntUpdate"),
          err.response.data?.message ?? t("lcActionFailed"),
        );
      }
      return false;
    },
    [
      runAction,
      load,
      showFocus,
      markReadByRequest,
      showInfoModal,
      showToast,
      t,
    ],
  );

  const confirmLock = (r: any) =>
    setConfirmModal({
      visible: true,
      title: t("lcLockTitle"),
      message: t("lcLockBody"),
      confirmLabel: t("lcLock"),
      cancelLabel: t("lcCancel"),
      variant: "primary",
      onConfirm: () => {
        closeConfirmModal();
        runLifecycle(
          r._id,
          "lock",
          () => seekerApi.lockDonor(r._id),
          "lcLockedToast",
        );
      },
    });

  const confirmRelease = (r: any) =>
    setConfirmModal({
      visible: true,
      title: t("lcReleaseTitle"),
      message: t("lcReleaseBody"),
      confirmLabel: t("lcRelease"),
      cancelLabel: t("lcCancel"),
      variant: "danger",
      onConfirm: () => {
        closeConfirmModal();
        runLifecycle(
          r._id,
          "release",
          () => seekerApi.releaseDonor(r._id),
          "lcReleasedToast",
        );
      },
    });

  const agreeNow = (r: any) =>
    runLifecycle(
      r._id,
      "agree",
      () => seekerApi.agreeToDonation(r._id),
      "lcAgreedToast",
    );
  const patchRequest = (id: string, fields: Record<string, any>) => {
    const patch = (prev: any[]) =>
      prev.map((x) => (x._id === id ? { ...x, ...fields } : x));
    setDonorRequests(patch);
    setDirectRequests(patch);
  };
  const notYetNow = (r: any) =>
    runLifecycle(
      r._id,
      "notYet",
      () => seekerApi.disagreeToDonation(r._id),
      "lcNotYetToast",
      (v) =>
        patchRequest(r._id, {
          status: v?.data?.status ?? "seeker_not_yet",
          seekerNotYetCount:
            v?.data?.request?.seekerNotYetCount ??
            (r.seekerNotYetCount || 0) + 1,
        }),
    );
  const startDonationNow = (r: any) =>
    runLifecycle(
      r._id,
      "start",
      () => donorApi.startDonation(r._id),
      "lcStartedToast",
      (v) =>
        patchRequest(r._id, {
          status: v?.data?.status ?? "donation_started",
          donationStartedAt:
            v?.data?.request?.donationStartedAt ?? new Date().toISOString(),
        }),
    );

  // Donor: "Send Reminder to Seeker". The server owns the 10-minute cooldown (429); on a
  // 429 the countdown is re-synced from the server's own deadline instead of guessed.
  const sendReminderNow = async (r: any) => {
    const result = await runAction(r._id, "nudge", () =>
      donorApi.nudgeSeeker(r._id),
    );
    if (!result.started) return;
    if (result.ok) {
      const iso =
        result.value?.data?.request?.lastNudgeAt ??
        new Date(Date.now() + serverOffsetMs).toISOString();
      patchRequest(r._id, { lastNudgeAt: iso });
      showToast(t("lcReminderSentToast"));
      return;
    }
    const err: any = result.error;
    if (!err?.response) {
      showInfoModal("warning", t("lcReminderFailed"), t("lcOffline"));
      return;
    }
    const data = err.response.data ?? {};
    if (data.code === "NUDGE_COOLDOWN" && data.nextNudgeAt) {
      const next = Date.parse(data.nextNudgeAt);
      if (Number.isFinite(next))
        patchRequest(r._id, {
          lastNudgeAt: new Date(next - NUDGE_COOLDOWN_MS).toISOString(),
        });
      showInfoModal(
        "warning",
        t("lcReminderFailed"),
        data.message ?? t("lcActionFailed"),
      );
      return;
    }
    await load(); // e.g. the seeker agreed or released meanwhile: show the real state
    showInfoModal(
      data.code && STALE_CODES.has(data.code) ? "warning" : "danger",
      t("lcReminderFailed"),
      data.message ?? t("lcActionFailed"),
    );
  };

  // Donor: clear an expired card from MY list only (the request is never deleted).
  const dismissExpiredNow = async (r: any) => {
    const result = await runAction(r._id, "dismiss", () =>
      donorApi.dismissRequest(r._id),
    );
    if (!result.started) return;
    if (result.ok) {
      setDonorRequests((prev) => prev.filter((x) => x._id !== r._id));
      showToast(t("lcDismissedToast"));
      return;
    }
    const err: any = result.error;
    await load();
    showInfoModal(
      "danger",
      t("couldntUpdate"),
      !err?.response
        ? t("lcOffline")
        : (err.response.data?.message ?? t("lcActionFailed")),
    );
  };

  // Donor: dial the seeker (shown only from the 2nd "Not Yet", and only when a number exists).
  const callSeekerNow = async (phone: string) => {
    try {
      await Linking.openURL(`tel:${phone.replace(/[^\d+]/g, "")}`);
    } catch {
      showInfoModal("danger", t("couldntUpdate"), t("lcCallFailed"));
    }
  };

  const openPrompt = (kind: "report" | "cannot", requestId: string) => {
    setPromptText("");
    setPrompt({ kind, requestId });
  };
  const submitPrompt = async () => {
    if (!prompt) return;
    const text = promptText.trim();
    if (text.length < (prompt.kind === "report" ? 3 : 1)) return;
    const { kind, requestId } = prompt;
    const ok =
      kind === "report"
        ? await runLifecycle(
            requestId,
            "report",
            () => seekerApi.reportDonor(requestId, text),
            "lcReportedToast",
          )
        : await runLifecycle(
            requestId,
            "cannot",
            () => donorApi.cannotDonate(requestId, text),
            "lcUnableToast",
          );
    // Keep the dialog (and the text) open on failure so nothing typed is lost; the error is shown above it.
    if (ok) setPrompt(null);
  };

  // Bulk "Re-notify Released Donors (N)": the count comes from the server; the server also
  // re-checks eligibility and makes a repeated / concurrent call a no-op.
  const confirmRenotify = () =>
    setConfirmModal({
      visible: true,
      title: t("lcReNotifyTitle"),
      message: t("lcReNotifyBody").replace("{n}", String(renotify.count)),
      confirmLabel: t("lcReNotifyConfirm").replace(
        "{n}",
        String(renotify.count),
      ),
      cancelLabel: t("lcCancel"),
      variant: "primary",
      onConfirm: async () => {
        closeConfirmModal();
        const result = await runAction("bulk-renotify", "renotify", () =>
          seekerApi.renotifyReleased(),
        );
        if (!result.started) return;
        if (result.ok) {
          const n = Number(result.value?.data?.renotified ?? 0);
          showToast(
            n > 0
              ? t("lcReNotifyDone").replace("{n}", String(n))
              : t("lcReNotifyNone"),
          );
        } else {
          const err: any = result.error;
          showInfoModal(
            "danger",
            t("couldntUpdate"),
            !err?.response
              ? t("lcOffline")
              : (err.response.data?.message ?? t("lcActionFailed")),
          );
        }
        await load();
      },
    });

  // Normal "Re-notify" of one donor after their request closed (expired / released / ...).
  const renotifyOne = async (r: any) => {
    const donorId = r.donorId?._id;
    if (!donorId) return;
    const result = await runAction(r._id, "renotify", () =>
      sendDirectRequest(donorId, r.requestedBloodType),
    );
    if (!result.started) return;
    const res: any = result.ok ? result.value : null;
    if (res?.ok) {
      await load();
      setSeekerTab("active");
      showFocus(res.requestId ?? null);
      showToast(t("requestSentBody"));
    } else {
      await load();
      showInfoModal(
        "danger",
        t("couldntUpdate"),
        res?.message || t("lcActionFailed"),
      );
    }
  };

  // Donor's half of the two-step handoff (see donorController/markDonated.js
  // for the seeker's half). Confirmed via a modal rather than firing
  // immediately on tap — this starts a real 3-day countdown toward the
  // chat's history being deleted if the seeker doesn't confirm, so it isn't
  // something to be able to trigger by an accidental tap.
  const [markingDonatedId, setMarkingDonatedId] = useState<string | null>(null);
  const confirmMarkDonated = (requestId: string) => {
    setConfirmModal({
      visible: true,
      title: t("markDonatedTitle"),
      message: t("markDonatedConfirmBody"),
      onConfirm: () => {
        closeConfirmModal();
        markDonatedNow(requestId);
      },
    });
  };
  const markDonatedNow = async (requestId: string) => {
    setMarkingDonatedId(requestId);
    try {
      const res = await donorApi.markDonated(requestId);
      setDonorRequests((prev) =>
        prev.map((r) =>
          r._id === requestId
            ? {
                ...r,
                donorMarkedDonatedAt: res.data.request.donorMarkedDonatedAt,
              }
            : r,
        ),
      );
      await load();
      showInfoModal(
        "success",
        t("markDonatedTitle"),
        t("markDonatedSuccessBody"),
      );
    } catch (err: any) {
      await load(); // e.g. the seeker has not agreed (yet) or the request changed
      showInfoModal(
        "danger",
        t("couldntUpdate"),
        err?.response?.data?.message ?? t("pleaseTryAgain"),
      );
    } finally {
      setMarkingDonatedId(null);
    }
  };

  // ---- Redesign (PDF screens 14 / 14b) ---------------------------------
  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  // Seeker: Active = open requests (grouped In progress / Waiting), History = closed ones.
  const seekerInProgress = directRequests.filter((r) =>
    isAcceptedFamily(r.status),
  );
  const seekerWaiting = directRequests.filter((r) => r.status === "pending");
  const activeDirect = [...seekerInProgress, ...seekerWaiting];
  const pastDirect = directRequests.filter((r) => !isActiveStatus(r.status));
  // Newest closed request per donor, and donors that already have an open request: only the
  // newest closed card offers "Re-notify", and only when nothing is open for that donor.
  const openDonorIds = new Set([
    ...serverOpenDonorIds,
    ...activeDirect.map((r) => String(r.donorId?._id ?? "")),
  ]);
  const latestClosedIdByDonor = new Map<string, string>();
  pastDirect.forEach((r) => {
    const key = String(r.donorId?._id ?? "");
    if (key && !latestClosedIdByDonor.has(key))
      latestClosedIdByDonor.set(key, r._id);
  });
  const activeReservations = reservations.filter(
    (r) => r.status === "pending" || r.status === "confirmed",
  );
  const pastReservations = reservations.filter(
    (r) => r.status !== "pending" && r.status !== "confirmed",
  );
  const seekerActiveCount =
    (seekerList.counts?.active ?? activeDirect.length) +
    activeReservations.length;
  const seekerHistoryCount =
    (seekerList.counts?.history ?? pastDirect.length) + pastReservations.length;
  const donorWaiting = donorRequests.filter((r) => r.status === "pending");
  const donorAccepted = donorRequests.filter((r) => isAcceptedFamily(r.status));
  const donorHistory = donorRequests.filter(
    (r) => r.status !== "pending" && !isAcceptedFamily(r.status),
  );
  const sub = (color?: string) =>
    ({
      ...textStyle("bodySmall"),
      color: color ?? d.muted,
      textAlign: align,
    }) as const;
  const name15 = {
    ...textStyle("button"),
    color: d.ink,
    textAlign: align,
  } as const;

  const stars = (r: any) => (
    <View style={{ flexDirection: rowDir, alignItems: "center", marginTop: 8 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon
          key={n}
          name={n <= (r.rating ?? 0) ? "star" : "star-outline"}
          size="small"
          color={n <= (r.rating ?? 0) ? d.amber : d.muted}
        />
      ))}
      <Text
        style={{
          ...textStyle("label", "regular"),
          color: d.ink,
          marginHorizontal: 8,
        }}
      >
        {r.rating ? `(${r.rating}/5)` : t("notRatedYet")}
      </Text>
    </View>
  );

  // ---- infinite scroll -------------------------------------------------------------------------
  // The tab on screen and its paging state. Older pages (10 at a time) load near the bottom; the
  // spinner / retry / end text live in the list footer, so the cards above are never replaced.
  const activeTabKey = role === "seeker" ? seekerTab : donorTab;
  const pagedTabs = role === "seeker" ? seekerList.tabs : donorList.tabs;
  const tabPaging = pagedTabs[activeTabKey];
  const tabLoaded = !!tabPaging?.loaded;
  const loadMoreRef = useRef<() => void>(() => {});
  loadMoreRef.current = () => {
    if (role === "seeker") seekerLoadMore(seekerTab);
    else donorLoadMore(donorTab);
  };
  // Short lists (a nearly empty tab, a tall screen) produce no scroll events: fill the screen.
  const fillIfShort = () => {
    if (
      !tabLoaded ||
      !tabPaging?.hasMore ||
      tabPaging.loadingMore ||
      tabPaging.moreFailed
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
    tabLoaded,
    tabPaging?.hasMore,
    tabPaging?.loadingMore,
    tabPaging?.moreFailed,
    directRequests.length,
    donorRequests.length,
    activeTabKey,
  ]);

  // A notification can deep-link to a request older than the first page: keep fetching older pages
  // of that tab (at most 5) until it is on screen.
  const deepPages = useRef(0);
  useEffect(() => {
    deepPages.current = 0;
  }, [params.focus]);
  useEffect(() => {
    if (
      !params.focus ||
      !tabLoaded ||
      !tabPaging?.hasMore ||
      tabPaging.loadingMore ||
      tabPaging.moreFailed
    )
      return;
    const known = role === "seeker" ? directRequests : donorRequests;
    if (known.some((r) => r._id === params.focus)) return;
    if (deepPages.current >= 5) return;
    deepPages.current += 1;
    loadMoreRef.current();
  }, [
    role,
    params.focus,
    tabLoaded,
    tabPaging?.hasMore,
    tabPaging?.loadingMore,
    tabPaging?.moreFailed,
    directRequests,
    donorRequests,
  ]);

  // Footer of the list: small spinner while an older page loads, a tap-to-retry line when it
  // failed, a quiet end-of-list line once everything is shown.
  const listFooter = (shown: number) => {
    if (!tabLoaded || shown === 0) return null;
    if (tabPaging?.loadingMore)
      return (
        <View
          style={{ paddingVertical: 14, alignItems: "center" }}
          accessibilityLabel={t("listLoadingMoreLabel")}
        >
          <ActivityIndicator size="small" color={d.teal} />
        </View>
      );
    if (tabPaging?.moreFailed)
      return (
        <Pressable
          onPress={() => loadMoreRef.current()}
          accessibilityRole="button"
          style={{ paddingVertical: 14, alignItems: "center" }}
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
      );
    if (!tabPaging?.hasMore && shown > REQUEST_PAGE_SIZE)
      return (
        <Text
          style={{
            ...textStyle("label", "regular"),
            color: d.muted,
            textAlign: "center",
            paddingVertical: 14,
          }}
        >
          {t("reqEndOfList")}
        </Text>
      );
    return null;
  };

  const renderReservation = (r: Reservation) => {
    const pill: {
      kind: "ok" | "warn" | "neutral";
      icon: MaterialSymbolName;
      label: string;
    } =
      r.status === "pending"
        ? { kind: "warn", icon: "hourglass", label: t("reqWaitingPill") }
        : r.status === "confirmed"
          ? { kind: "ok", icon: "checkCircle", label: t("reqReservationConfirmed") }
          : r.status === "fulfilled"
            ? { kind: "ok", icon: "taskAlt", label: t("reqResFulfilled") }
            : r.status === "declined"
              ? { kind: "neutral", icon: "cancel", label: t("reqDeclined") }
              : r.status === "no_show"
                ? { kind: "neutral", icon: "cancel", label: t("reqResNoShow") }
                : r.status === "expired"
                  ? { kind: "neutral", icon: "hourglass", label: t("reqResExpired") }
                  : { kind: "neutral", icon: "cancel", label: t("cancelledStatus") };
    // What the blood bank said, in one line.
    const why =
      r.status === "declined"
        ? t(`reqResWhy_${r.declineReason || "other"}` as any)
        : r.status === "expired"
          ? t(r.closedReason === "hold_ended" ? "reqResHoldEnded" : "reqResNoAnswer")
          : "";
    const heldUntil =
      r.status === "confirmed" && r.holdUntil
        ? t("reqResHeldUntil").replace(
            "{time}",
            new Date(r.holdUntil).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" }),
          )
        : "";
    const canCancel = r.canCancel ?? (r.status === "pending" || r.status === "confirmed");
    const findOther = r.status === "declined" || r.status === "expired";
    const loc = r.bank?.location;
    const hasPin = !!loc && typeof loc.latitude === "number" && typeof loc.longitude === "number";
    return (
      <DCard key={r._id} style={{ marginBottom: 12, padding: 14 }}>
        <View style={{ flexDirection: rowDir, alignItems: "center" }}>
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              backgroundColor: d.infoBg,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon symbol="storefront" size="medium" color={d.infoIcon} />
          </View>
          <View
            style={[
              { flex: 1 },
              isRTL ? { marginRight: 12 } : { marginLeft: 12 },
            ]}
          >
            <Text style={name15} numberOfLines={1}>
              {r.bankName}
            </Text>
            <Text style={sub()} numberOfLines={1}>
              {t("reqReservationMeta")
                .replace("{group}", r.bloodGroup)
                .replace("{ago}", timeAgo(r.createdAt, t))}
            </Text>
          </View>
          <StatusPill {...pill} />
        </View>
        {!!heldUntil && <Text style={[sub(), { marginTop: 10, color: d.ink, textAlign: isRTL ? "right" : "left" }]}>{heldUntil}</Text>}
        {!!why && <Text style={[sub(), { marginTop: 10, textAlign: isRTL ? "right" : "left" }]}>{why}</Text>}
        {!!r.staffNote && (r.status === "confirmed" || r.status === "declined") && (
          <Text style={[sub(), { marginTop: 6, fontStyle: "italic", textAlign: isRTL ? "right" : "left" }]}>“{r.staffNote}”</Text>
        )}
        {!!r.bank?.address && r.status === "confirmed" && (
          <Text style={[sub(), { marginTop: 6, textAlign: isRTL ? "right" : "left" }]} numberOfLines={2}>{r.bank.address}</Text>
        )}
        {(canCancel || findOther || (r.status === "confirmed" && r.bank) || r.organizationBacked) && (
          <View
            style={{
              marginTop: 12,
              flexDirection: rowDir,
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            {r.organizationBacked && <MessageProviderButton kind="bloodbank_reservation" refId={r._id} labelKey="convMessageBank" style={{ borderRadius: 10 }} />}
            {r.status === "confirmed" && !!r.bank?.phone && (
              <SmallButton label={t("reqResCall")} height={38} style={{ borderRadius: 10 }} onPress={() => Linking.openURL(`tel:${r.bank!.phone}`)} />
            )}
            {r.status === "confirmed" && (hasPin || !!r.bank?.address) && (
              <SmallButton
                label={t("reqResDirections")}
                variant="outline"
                height={38}
                style={{ borderRadius: 10 }}
                onPress={() =>
                  Linking.openURL(
                    `https://maps.google.com/?q=${hasPin ? `${loc!.latitude},${loc!.longitude}` : encodeURIComponent(r.bank!.address)}`,
                  )
                }
              />
            )}
            {findOther && (
              <SmallButton
                label={t("reqResFindOther")}
                variant="outline"
                height={38}
                style={{ borderRadius: 10 }}
                onPress={() => router.push({ pathname: "/directory/[type]", params: { type: "bloodbanks", group: r.bloodGroup } })}
              />
            )}
            {canCancel && (
              <SmallButton
                label={t("cancelRequestLabel")}
                variant="outline"
                height={38}
                style={{ borderRadius: 10 }}
                onPress={async () => {
                  try {
                    await reservationApi.cancel(r._id);
                    load();
                  } catch (err: any) {
                    showInfoModal(
                      "danger",
                      t("errorTitle"),
                      apiError(err).message,
                    );
                  }
                }}
              />
            )}
          </View>
        )}
      </DCard>
    );
  };

  // Layout helper shared by the lifecycle notices; rows mirror in RTL.
  const infoLine = (text: string, tone: "warn" | "info" = "info") => (
    <View
      style={{
        flexDirection: rowDir,
        alignItems: "flex-start",
        backgroundColor: tone === "warn" ? d.warnBg : d.infoBg,
        borderColor: tone === "warn" ? d.warnBorder : d.border,
        borderWidth: 1,
        borderRadius: 10,
        padding: 11,
        marginTop: 12,
      }}
    >
      <Icon
        symbol={tone === "warn" ? "schedule" : "lock"}
        size="small"
        color={tone === "warn" ? d.warnIcon : d.infoIcon}
      />
      <Text
        style={{
          flex: 1,
          ...textStyle("bodySmall", "medium"),
          color: tone === "warn" ? d.warnText : d.ink,
          marginHorizontal: 9,
          textAlign: align,
        }}
      >
        {text}
      </Text>
    </View>
  );
  // Exact deadline in the user's locale ("Expires on: Oct 20, 2026, 12:00 AM"). Never a countdown.
  const expiryLine = (r: any) => {
    const closed = r.status === "expired";
    const iso = closed ? (r.expiredAt ?? r.expiresAt) : r.expiresAt;
    if (!iso) return null;
    if (r.status !== "pending" && !closed) return null;
    return (
      <Text style={{ ...sub(closed ? d.muted : d.warnText), marginTop: 10 }}>
        {t(closed ? "lcExpiredOn" : "lcExpiresOn").replace(
          "{date}",
          formatExactDateTime(iso, language),
        )}
      </Text>
    );
  };
  // ---- compact request cards (see components/RequestCard): identity + status badge on top, address
  // and date in the middle, the valid actions at the bottom. Only the dynamic notices that matter
  // right now stay on the card; the static meaning of a status is one tap away on its badge.
  const openStatusInfo = (status: string) => setStatusInfo(status);
  const dateOf = (r: any) =>
    r.createdAt ? formatExactDateTime(r.createdAt, language) : "";
  const chatAction = (
    r: any,
    peerName: string | undefined,
    peerPhoto: string | undefined,
    variant: "primary" | "secondary" = "secondary",
    label = t("messageLabel"),
  ): RequestCardAction => ({
    key: "message",
    label,
    variant,
    icon: "chatBold",
    onPress: () =>
      router.push({
        pathname: "/chat/[requestId]",
        params: {
          requestId: r._id,
          peerName: peerName ?? "",
          peerPhoto: peerPhoto ?? "",
        },
      }),
  });

  const renderDirect = (r: any) => {
    const acts = seekerActionsFor(r.status);
    const place = [r.donorId?.district, r.donorId?.province]
      .filter(Boolean)
      .join(", ");
    const donorMarked = !!r.donorMarkedDonatedAt;
    const donorId = String(r.donorId?._id ?? "");
    const canRenotify =
      needsRenotifyLabel(r.status) &&
      !!donorId &&
      !openDonorIds.has(donorId) &&
      latestClosedIdByDonor.get(donorId) === r._id;
    const message = chatAction(
      r,
      r.donorId?.fullName,
      r.donorId?.profilePicture,
    );
    const act = (
      key: string,
      label: string,
      variant: RequestCardAction["variant"],
      onPress: () => void,
      extra: Partial<RequestCardAction> = {},
    ): RequestCardAction => ({
      key,
      label,
      variant,
      onPress,
      loading: busy(r._id, key as RequestAction).loading,
      disabled: busy(r._id, key as RequestAction).disabled,
      ...extra,
    });
    const actions: RequestCardAction[] = [];
    // accepted: Message / Lock / Release
    if (r.status === "accepted")
      actions.push(
        message,
        act("lock", t("lcLock"), "primary", () => confirmLock(r), {
          icon: "lock",
        }),
        act("release", t("lcRelease"), "danger", () => confirmRelease(r)),
      );
    // locked / on hold: Message / Release
    if (r.status === "locked" || r.status === "on_hold")
      actions.push(
        message,
        act("release", t("lcRelease"), "danger", () => confirmRelease(r)),
      );
    // donation started / not yet: "Yes, Agree" + Message + Not yet
    if (r.status === "donation_started" || r.status === "seeker_not_yet")
      actions.push(
        act("agree", t("lcAgree"), "primary", () => agreeNow(r)),
        message,
        act("notYet", t("lcNotYet"), "secondary", () => notYetNow(r)),
      );
    // agreed: Mark Complete is only available after "Yes, Agree"
    if (r.status === "donation_agreed")
      actions.push(message, {
        key: "complete",
        label: t("lcMarkComplete"),
        variant: "primary",
        icon: "taskAltBold",
        disabled: ratingSubmitting,
        onPress: () => completeDirectRequest(r._id),
      });
    if (r.status === "pending" && r.donorId?._id)
      actions.push({
        key: "cancel",
        label: t("cancelRequestLabel"),
        variant: "secondary",
        onPress: () => cancelDirectRequestNow(r),
      });
    if (canRenotify)
      actions.push(
        act("renotify", t("lcReNotify"), "primary", () => renotifyOne(r), {
          icon: "notifications",
        }),
      );

    const links: RequestCardLink[] = [];
    if (acts.report && !(r.status === "donation_agreed" && donorMarked))
      links.push({
        key: "report",
        label: t("lcReport"),
        onPress: () => openPrompt("report", r._id),
        disabled: busy(r._id, "report").disabled,
      });

    return (
      <RequestCard
        status={r.status}
        onBadgePress={openStatusInfo}
        name={r.donorId?.fullName ?? t("chatWithDonor")}
        subtitle={[r.requestedBloodType, t("reqDirectMeta")]
          .filter(Boolean)
          .join(" · ")}
        avatarUri={r.donorId?.profilePicture}
        avatarFallback={r.donorId?.fullName ?? "D"}
        location={place}
        dateText={dateOf(r)}
        notes={
          <>
            {expiryLine(r)}
            {r.status === "donation_started" &&
              infoLine(t("lcSeekerStartedInfo"), "warn")}
            {r.status === "seeker_not_yet" &&
              infoLine(t("lcSeekerNotYetInfo"), "warn")}
            {r.status === "donor_unable" &&
              !!r.donorUnableReason &&
              infoLine(
                t("lcDonorUnableInfo").replace(
                  "{message}",
                  r.donorUnableReason,
                ),
              )}
            {r.status === "donation_agreed" && donorMarked && (
              // Mirrors the deadline services/chatCleanupCron.js actually enforces (3 days from
              // donorMarkedDonatedAt) and the 6-hourly reminders.
              <View
                style={{
                  flexDirection: rowDir,
                  alignItems: "flex-start",
                  backgroundColor: d.warnBg,
                  borderColor: d.warnBorder,
                  borderWidth: 1,
                  borderRadius: 10,
                  padding: 11,
                  marginTop: 12,
                }}
              >
                <Icon symbol="schedule" size="small" color={d.warnIcon} />
                <Text
                  style={{
                    flex: 1,
                    ...textStyle("bodySmall", "medium"),
                    color: d.warnText,
                    marginHorizontal: 9,
                    textAlign: align,
                  }}
                >
                  {t("pleaseConfirmDonationNotice")}
                </Text>
              </View>
            )}
          </>
        }
        actions={actions}
        links={links}
        footer={r.status === "completed" ? stars(r) : null}
      />
    );
  };

  const renderDonorPending = (r: any) => {
    const seeker = r.seekerId ?? {};
    const needed =
      [r.seekerLocation?.addressLine, r.seekerLocation?.city]
        .filter(Boolean)
        .join(", ") || seeker.location;
    const rejecting = rowButtonState(activeActions[r._id], "reject");
    const accepting = rowButtonState(activeActions[r._id], "accept");
    return (
      <RequestCard
        status={r.status}
        onBadgePress={openStatusInfo}
        name={seeker.fullName ?? t("chatWithSeeker")}
        subtitle={r.requestedBloodType}
        avatarUri={seeker.profilePicture}
        avatarFallback={seeker.fullName ?? "S"}
        location={needed}
        dateText={dateOf(r)}
        notes={expiryLine(r)}
        actions={[
          {
            key: "reject",
            label: rejecting.loading ? t("rejectingLabel") : t("rejectLabel"),
            variant: "secondary",
            loading: rejecting.loading,
            disabled: rejecting.disabled,
            onPress: () => actOnRequest(r._id, "reject"),
          },
          {
            key: "accept",
            label: accepting.loading ? t("acceptingLabel") : t("acceptLabel"),
            variant: "primary",
            loading: accepting.loading,
            disabled: accepting.disabled,
            onPress: () => actOnRequest(r._id, "accept"),
          },
        ]}
      />
    );
  };

  // Amber panel shown to the donor while the seeker's answer is "Not Yet". From the 2nd
  // "Not Yet" it adds escalation guidance and (only with a phone number on file) Call Seeker.
  const renderNotYetPanel = (r: any) => {
    const escalate = needsEscalation(r.status, r.seekerNotYetCount);
    const phone = String(r.seekerId?.phone ?? r.seekerPhone ?? "").trim();
    return (
      <View
        style={{
          backgroundColor: d.warnBg,
          borderColor: d.warnBorder,
          borderWidth: 1,
          borderRadius: 10,
          padding: 12,
          marginTop: 12,
        }}
      >
        <View style={{ flexDirection: rowDir, alignItems: "flex-start" }}>
          <Icon symbol="info" size="small" color={d.warnIcon} />
          <View style={{ flex: 1, marginHorizontal: 9 }}>
            <Text
              style={{
                ...textStyle("bodySmall", "semibold"),
                color: d.warnText,
                textAlign: align,
              }}
            >
              {t("lcDonorNotYetTitle")}
            </Text>
            <Text
              style={{
                ...textStyle("bodySmall"),
                color: d.warnText,
                marginTop: 3,
                textAlign: align,
              }}
            >
              {t("lcDonorNotYetBody")}
            </Text>
          </View>
        </View>
        {escalate && (
          <View
            style={{
              marginTop: 10,
              paddingTop: 10,
              borderTopWidth: 1,
              borderTopColor: d.warnBorder,
            }}
          >
            <Text
              style={{
                ...textStyle("bodySmall", "semibold"),
                color: d.warnText,
                textAlign: align,
              }}
            >
              {t("lcDonorNotYetAgainTitle")}
            </Text>
            <Text
              style={{
                ...textStyle("bodySmall"),
                color: d.warnText,
                marginTop: 3,
                textAlign: align,
              }}
            >
              {t("lcDonorNotYetAgainBody")}
            </Text>
            {!!phone && (
              <View
                style={{
                  marginTop: 10,
                  alignItems: isRTL ? "flex-end" : "flex-start",
                }}
              >
                <SmallButton
                  label={t("lcCallSeeker")}
                  variant="primary"
                  icon="phone"
                  height={40}
                  style={{ borderRadius: 10, minWidth: 140 }}
                  onPress={() => callSeekerNow(phone)}
                />
              </View>
            )}
            {!phone && (
              // Seeker contact details are only shared after Arrangement
              // Confirmed (FD §15); say so instead of leaving a gap.
              <Text
                style={{
                  ...textStyle("bodySmall"),
                  color: d.warnText,
                  marginTop: 8,
                  textAlign: align,
                }}
              >
                {t("lcContactAfterArrangement")}
              </Text>
            )}
          </View>
        )}
      </View>
    );
  };

  const renderReminderButton = (r: any) => {
    const state = busy(r._id, "nudge");
    return (
      <ReminderButton
        lastNudgeAt={r.lastNudgeAt}
        serverOffsetMs={serverOffsetMs}
        loading={state.loading}
        disabled={state.disabled}
        onPress={() => sendReminderNow(r)}
      />
    );
  };

  // Donor card for everything after "pending": accepted family (chat + donation steps), expired
  // (Dismiss) and the closed ones (no actions). Expired shows real timestamps only.
  const renderDonorCard = (r: any) => {
    const seeker = r.seekerId ?? {};
    const acts = donorActionsFor(r.status, r.donorMarkedDonatedAt);
    const place =
      [seeker.addressLine, seeker.city].filter(Boolean).join(", ") ||
      seeker.location;
    const actions: RequestCardAction[] = [];
    const links: RequestCardLink[] = [];

    if (isAcceptedFamily(r.status)) {
      actions.push(
        chatAction(
          r,
          seeker.fullName,
          seeker.profilePicture,
          r.status === "accepted" ? "primary" : "secondary",
          t("chatWithSeeker"),
        ),
      );
      // Donation Started: only on Locked by Seeker; disabled while On Hold.
      if (acts.startDonation || r.status === "on_hold")
        actions.push({
          key: "start",
          label: t("lcStartDonation"),
          variant: "primary",
          loading: busy(r._id, "start").loading,
          disabled: r.status === "on_hold" || busy(r._id, "start").disabled,
          onPress: () => startDonationNow(r),
        });
      // "I have donated blood" stays hidden until the seeker agreed to proceed.
      if (acts.iHaveDonated)
        actions.push({
          key: "donated",
          label: t("lcIHaveDonated"),
          variant: "primary",
          loading: markingDonatedId === r._id,
          disabled: markingDonatedId === r._id,
          onPress: () => confirmMarkDonated(r._id),
        });
      if (acts.cannotDonate)
        links.push({
          key: "cannot",
          label: t("lcCannotDonate"),
          onPress: () => openPrompt("cannot", r._id),
          disabled: busy(r._id, "cannot").disabled,
        });
    }
    if (r.status === "expired") {
      const state = busy(r._id, "dismiss");
      actions.push({
        key: "dismiss",
        label: t("lcDismiss"),
        variant: "secondary",
        icon: "close",
        loading: state.loading,
        disabled: state.disabled,
        onPress: () => dismissExpiredNow(r),
      });
    }

    return (
      <RequestCard
        status={r.status}
        onBadgePress={openStatusInfo}
        name={seeker.fullName ?? t("chatWithSeeker")}
        subtitle={r.requestedBloodType}
        avatarUri={seeker.profilePicture}
        avatarFallback={seeker.fullName ?? "S"}
        location={place}
        dateText={dateOf(r)}
        notes={
          <>
            {expiryLine(r)}
            {r.status === "on_hold" && infoLine(t("lcDonorHoldInfo"), "warn")}
            {r.status === "donation_started" &&
              infoLine(t("lcDonorWaitAgree"), "warn")}
            {r.status === "seeker_not_yet" && renderNotYetPanel(r)}
            {r.status === "donation_agreed" && !!r.donorMarkedDonatedAt && (
              // Already marked: nothing left to tap here, just a status note.
              <View
                style={{
                  flexDirection: rowDir,
                  alignItems: "center",
                  marginTop: 12,
                }}
              >
                <Icon symbol="checkCircle" size={15} color={d.okIcon} />
                <Text style={[sub(), { flex: 1, marginHorizontal: 7 }]}>
                  {t("awaitingSeekerConfirmation")}
                </Text>
              </View>
            )}
          </>
        }
        actions={actions}
        links={links}
        footer={
          <>
            {acts.nudgeSeeker && renderReminderButton(r)}
            {r.status === "completed" && !!r.rating && stars(r)}
          </>
        }
      />
    );
  };

  const donorTabs = [
    {
      key: "waiting",
      label: `${t("reqTabWaiting")} · ${donorList.counts?.waiting ?? donorWaiting.length}`,
    },
    {
      key: "accepted",
      label: `${t("acceptedLabel")} · ${donorList.counts?.accepted ?? donorAccepted.length}`,
    },
    { key: "history", label: t("reqTabHistory") },
  ];
  const seekerNone = seekerList.counts
    ? seekerList.counts.active + seekerList.counts.history === 0 &&
      reservations.length === 0
    : directRequests.length === 0 && reservations.length === 0;
  const donorNone = donorList.counts
    ? donorList.counts.waiting +
        donorList.counts.accepted +
        donorList.counts.history ===
      0
    : donorRequests.length === 0;
  // How many cards the current tab shows (the footer is only drawn under a non-empty list).
  const shownInTab =
    role === "seeker"
      ? seekerTab === "active"
        ? activeDirect.length
        : pastDirect.length
      : donorTab === "waiting"
        ? donorWaiting.length
        : donorTab === "accepted"
          ? donorAccepted.length
          : donorHistory.length;
  const seekerTabs = [
    { key: "active", label: `${t("reqTabActive")} · ${seekerActiveCount}` },
    { key: "history", label: `${t("reqTabHistory")} · ${seekerHistoryCount}` },
  ];

  // The only way to start a request is the Home flow (location-based search / guided search),
  // notifying donors one by one.
  const newButton = (
    <Pressable
      onPress={() => router.push("/(tabs)/home")}
      accessibilityRole="button"
      style={{
        minHeight: 36,
        borderRadius: BUTTON_RADIUS,
        paddingHorizontal: 14,
        backgroundColor: d.buttonBottom,
        flexDirection: rowDir,
        alignItems: "center",
      }}
    >
      <Icon symbol="search" size="small" tone="white" />
      <Text
        style={{
          ...textStyle("label", "semibold"),
          color: "#FFFFFF",
          marginHorizontal: 5,
        }}
      >
        {t("lcFindDonors")}
      </Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      {role === "seeker" ? (
        <TabHeader
          title={t("myRequests")}
          right={newButton}
          tall
          tabs={seekerTabs}
          activeTab={seekerTab}
          onTab={(k) => setSeekerTab(k as any)}
        />
      ) : (
        <TabHeader
          title={t("incomingRequestsTitle")}
          right={
            <Pressable
              onPress={() =>
                showInfoModal(
                  "primary",
                  t("incomingRequestsTitle"),
                  t("reqFilterSoon"),
                )
              }
              hitSlop={10}
              accessibilityRole="button"
            >
              <Icon symbol="filterList" size="medium" tone="secondary" />
            </Pressable>
          }
          tabs={donorTabs}
          activeTab={donorTab}
          onTab={(k) => setDonorTab(k as any)}
        />
      )}
      {notice}
      {onShowNew ? (
        <Pressable testID="lc-show-new" accessibilityRole="button" onPress={onShowNew} style={{ paddingVertical: 10, alignItems: "center", backgroundColor: d.tealTint }}>
          <AppText variant="label" weight="semibold" style={{ color: d.teal }}>{t("lc2BackToNewRequests")}</AppText>
        </Pressable>
      ) : null}
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 17,
          paddingTop: 14,
          paddingBottom: 40,
        }}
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
        {loading || (!tabLoaded && !tabError) ? (
          <View>
            <DonorRequestCardSkeleton />
            <DonorRequestCardSkeleton />
            <DonorRequestCardSkeleton />
          </View>
        ) : tabError && !tabLoaded ? (
          // The newest page of THIS tab could not be loaded: say so, and offer Retry.
          <Empty
            icon="warning"
            tint={d.canvasAlt}
            title={t("reqLoadErrorTitle")}
            body={t("reqLoadErrorDesc")}
          >
            <SmallButton
              label={t("chatRetryLabel")}
              variant="primary"
              height={46}
              style={{ borderRadius: 11, minWidth: 140 }}
              onPress={() => {
                setTabError(false);
                const pending =
                  role === "seeker"
                    ? seekerLoadFirst(seekerTab, { fresh: true })
                    : donorLoadFirst(donorTab, { fresh: true });
                pending.catch(() => setTabError(true));
              }}
            />
          </Empty>
        ) : role === "seeker" ? (
          seekerNone ? (
            <Empty
              icon="search"
              tint={d.canvasAlt}
              title={t("noRequestsYetSeekerTitle")}
              body={t("noRequestsYetSeeker")}
            >
              <View style={{ width: "100%" }}>
                <SmallButton
                  label={t("lcFindDonorsEmpty")}
                  variant="primary"
                  icon="search"
                  height={49}
                  style={{ borderRadius: 11 }}
                  onPress={() => router.push("/guided-search")}
                />
              </View>
            </Empty>
          ) : seekerTab === "active" ? (
            <>
              {sendBlocked && infoLine(t("lcSendBlocked"), "warn")}
              {/* Server-computed: only when a locked donor failed AND at least one donor was normally released in the last 12 h. */}
              {renotify.visible && renotify.count > 0 && (
                <View
                  style={{ marginBottom: 14, marginTop: sendBlocked ? 12 : 0 }}
                >
                  <SmallButton
                    label={t("lcReNotifyReleased").replace(
                      "{n}",
                      String(renotify.count),
                    )}
                    variant="primary"
                    icon="notifications"
                    height={50}
                    style={{ borderRadius: 11 }}
                    loading={busy("bulk-renotify", "renotify").loading}
                    disabled={busy("bulk-renotify", "renotify").disabled}
                    onPress={confirmRenotify}
                  />
                </View>
              )}
              {seekerActiveCount === 0 ? (
                <Empty
                  icon="taskAlt"
                  tint={d.canvasAlt}
                  title={t("reqNoneHere")}
                  body=""
                />
              ) : (
                <>
                  {seekerInProgress.length > 0 && (
                    <>
                      <DSectionLabel style={{ marginBottom: 6 }}>
                        {t("lcGroupInProgress")}
                      </DSectionLabel>
                      {seekerInProgress.map((r) =>
                        frame(r._id, renderDirect(r)),
                      )}
                    </>
                  )}
                  {seekerWaiting.length > 0 && (
                    <>
                      <DSectionLabel
                        style={{
                          marginBottom: 6,
                          marginTop: seekerInProgress.length > 0 ? 6 : 0,
                        }}
                      >
                        {t("lcGroupWaiting")}
                      </DSectionLabel>
                      {seekerWaiting.map((r) => frame(r._id, renderDirect(r)))}
                    </>
                  )}
                  {activeReservations.map(renderReservation)}
                </>
              )}
            </>
          ) : seekerHistoryCount === 0 ? (
            <Empty
              icon="history"
              tint={d.canvasAlt}
              title={t("reqNoneHere")}
              body=""
            />
          ) : (
            <>
              {pastDirect.map((r) => frame(r._id, renderDirect(r)))}
              {pastReservations.map(renderReservation)}
            </>
          )
        ) : donorNone ? (
          <Empty
            icon="notifications"
            tint={d.infoBg}
            title={t("noRequestsYetDonorTitle")}
            body={t("noRequestsYetDonor")}
          />
        ) : donorTab === "waiting" ? (
          donorWaiting.length === 0 ? (
            <Empty
              icon="taskAlt"
              tint={d.canvasAlt}
              title={t("reqNoneHere")}
              body=""
            />
          ) : (
            <>{donorWaiting.map((r) => frame(r._id, renderDonorPending(r)))}</>
          )
        ) : donorTab === "accepted" ? (
          donorAccepted.length === 0 ? (
            <Empty
              icon="taskAlt"
              tint={d.canvasAlt}
              title={t("reqNoneHere")}
              body=""
            />
          ) : (
            donorAccepted.map((r) => frame(r._id, renderDonorCard(r)))
          )
        ) : donorHistory.length === 0 ? (
          <Empty
            icon="history"
            tint={d.canvasAlt}
            title={t("reqNoneHere")}
            body=""
          />
        ) : (
          donorHistory.map((r) => frame(r._id, renderDonorCard(r)))
        )}
        {!loading && !tabError ? listFooter(shownInTab) : null}
      </ScrollView>

      <AppModal
        visible={confirmModal.visible}
        onClose={closeConfirmModal}
        tone="warning"
        icon="alert-circle-outline"
        title={confirmModal.title}
        message={confirmModal.message}
        buttons={[
          {
            label: confirmModal.cancelLabel ?? t("noKeepIt"),
            variant: "outline",
            onPress: closeConfirmModal,
          },
          {
            label: confirmModal.confirmLabel ?? t("yesCancel"),
            variant: confirmModal.variant ?? "danger",
            onPress: confirmModal.onConfirm,
          },
        ]}
      />

      <AppModal
        visible={!!prompt}
        onClose={() => setPrompt(null)}
        tone="warning"
        title={
          prompt?.kind === "report"
            ? t("lcReportTitle")
            : t("lcCannotDonateTitle")
        }
        message={
          prompt?.kind === "report"
            ? t("lcReportBody")
            : t("lcCannotDonateBody")
        }
        buttons={[
          {
            label: t("lcCancel"),
            variant: "outline",
            onPress: () => setPrompt(null),
          },
          {
            label:
              prompt?.kind === "report" ? t("lcReportSubmit") : t("lcSend"),
            variant: prompt?.kind === "report" ? "danger" : "primary",
            loading:
              !!prompt &&
              busy(
                prompt.requestId,
                prompt.kind === "report" ? "report" : "cannot",
              ).loading,
            onPress: submitPrompt,
          },
        ]}
      >
        <TextInput
          value={promptText}
          onChangeText={setPromptText}
          placeholder={
            prompt?.kind === "report" ? t("lcReportPh") : t("lcCannotDonatePh")
          }
          placeholderTextColor={d.muted}
          multiline
          maxLength={500}
          textAlign={isRTL ? "right" : "left"}
          textAlignVertical="top"
          style={{
            minHeight: 84,
            maxHeight: 140,
            borderWidth: 1,
            borderColor: d.border,
            borderRadius: 10,
            padding: 12,
            color: d.ink,
            backgroundColor: d.canvasAlt,
            ...textStyle("body"),
          }}
        />
      </AppModal>

      <RatingModal
        visible={!!ratingRequestId}
        onClose={() => setRatingRequestId(null)}
        onSubmit={submitDirectRating}
        submitting={ratingSubmitting}
        title={t("donationCompleteTitle")}
        message={t("rateThisDonorBody")}
      />

      <StatusInfoModal
        status={statusInfo}
        role={role === "seeker" ? "seeker" : "donor"}
        onClose={() => setStatusInfo(null)}
      />

      <AppModal
        visible={infoModal.visible}
        onClose={closeInfoModal}
        tone={infoModal.tone}
        title={infoModal.title}
        message={infoModal.message}
      />
      {toast}
    </View>
  );
}
