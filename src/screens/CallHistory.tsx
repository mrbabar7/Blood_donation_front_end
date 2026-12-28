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
  Pressable,
  SectionList,
  RefreshControl,
  Image,
  Modal,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { Swipeable } from "react-native-gesture-handler";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Card,
  DetailHeader,
  SectionLabel,
} from "../components/DesignKit";
import Skeleton from "../components/Skeleton";
import {
  callApi,
  CallHistoryItem,
  CallHistoryUpdate,
} from "../api/call";
import { useCallHistory } from "../hooks/useCallHistory";
import { CALL_PAGE_SIZE } from "../utils/callHistoryPaging";
import { apiError } from "../api/client";
import { useSocket, useCallHost } from "../context/SocketContext";
import { useFeatureFlag } from "../context/FeatureFlagContext";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { useAlert } from "../context/AlertContext";
import { startVoiceCall } from "../utils/callActions";
import { parseMissedParams } from "../services/callNotificationLogic";
import { useDesign } from "../theme/redesign";
import { BUTTON_RADIUS } from "../theme/tokens";
import { F } from "../theme/fonts";
import { textStyle, textScale } from "../theme/typography";
import CoachMarks from "../components/CoachMarks";
import { useCoachScroll } from "../hooks/useCoachScroll";
import Icon from "../components/Icon";
import UserAvatar from "../components/UserAvatar";
import { useShownName } from "../hooks/useShownName";

// ============================================================================
// Call history: the Calls tab, and the screen the phone icon and a missed-call
// notification open on top of another screen (with a Back button).
//
// Data: GET /calls/history (+ per-user DELETE /calls/:id and DELETE /calls).
// Live: the backend pushes "call:history:update" to both participants after
// every create / accept / reject / busy / end / missed, merged in below.
// ============================================================================

const SKELETON_ROWS = 9;
// A "ringing" row older than this is stale (server restarted mid-ring, etc.)
// rather than a call that is genuinely still ringing. The backend marks
// unanswered calls missed at 50s.
const RINGING_FRESH_MS = 90_000;

const formatDuration = (totalSeconds: number) => {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

const startOfDay = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const DAY_MS = 86_400_000;

type Tone = "missed" | "ok" | "neutral";
type Section = { key: string; title: string; data: CallHistoryItem[] };

// ---------------------------------------------------------------------------
// Avatar: profile picture when there is one, otherwise the first letter.
// ---------------------------------------------------------------------------
function CallAvatar({
  name,
  uri,
  size = 44,
}: {
  name: string;
  uri?: string;
  size?: number;
}) {
  return (
    <UserAvatar
      name={name}
      uri={uri}
      size={size}
      fontSize={Math.round(size * 0.36)}
    />
  );
}

function SkeletonRow({ i, isRTL }: { i: number; isRTL: boolean }) {
  return (
    <Card
      style={{
        padding: 12,
        marginBottom: 8,
        flexDirection: isRTL ? "row-reverse" : "row",
        alignItems: "center",
      }}
    >
      <Skeleton width={44} height={44} radius={22} />
      <View
        style={[{ flex: 1 }, isRTL ? { marginRight: 12 } : { marginLeft: 12 }]}
      >
        <Skeleton
          width={i % 2 ? "42%" : "55%"}
          height={14}
          style={{ marginBottom: 8 }}
        />
        <Skeleton width={i % 3 ? "62%" : "48%"} height={11} />
      </View>
      <Skeleton width={38} height={38} radius={19} />
    </Card>
  );
}

// ---------------------------------------------------------------------------
// One history row: swipe left to delete, tap for details, long-press for the
// action sheet, right-hand button to call again.
// ---------------------------------------------------------------------------
type RowProps = {
  item: CallHistoryItem;
  label: string;
  tone: Tone;
  time: string;
  duration: string | null;
  callingEnabled: boolean;
  busy: boolean;
  isRTL: boolean;
  onOpen: (c: CallHistoryItem) => void;
  onActions: (c: CallHistoryItem) => void;
  onRedial: (c: CallHistoryItem) => void;
  onDelete: (c: CallHistoryItem) => void;
  onSwipeOpen: (ref: Swipeable | null) => void;
  deleteLabel: string;
  redialLabel: string;
};

const CallRow = React.memo(function CallRow(p: RowProps) {
  const d = useDesign();
  const shown = useShownName();
  const ref = useRef<Swipeable>(null);
  const c = p.item;
  const rowDir = p.isRTL ? "row-reverse" : "row";
  const toneColor =
    p.tone === "missed" ? d.red : p.tone === "ok" ? d.teal : d.muted;
  const outgoing = c.direction === "outgoing";

  const renderRight = () => (
    <Pressable
      onPress={() => {
        ref.current?.close();
        p.onDelete(c);
      }}
      accessibilityRole="button"
      accessibilityLabel={p.deleteLabel}
      style={[styles.swipeDelete, { backgroundColor: d.red }]}
    >
      <Icon name="trash-outline" size="medium" tone="white" />
      <Text style={styles.swipeDeleteText}>{p.deleteLabel}</Text>
    </Pressable>
  );

  return (
    <Swipeable
      ref={ref}
      renderRightActions={renderRight}
      overshootRight={false}
      friction={2}
      rightThreshold={40}
      onSwipeableWillOpen={() => p.onSwipeOpen(ref.current)}
      containerStyle={{ marginBottom: 8, borderRadius: 14 }}
    >
      <Pressable
        onPress={() => p.onOpen(c)}
        onLongPress={() => p.onActions(c)}
        delayLongPress={350}
        accessibilityRole="button"
        accessibilityLabel={`${shown(c.otherName)}, ${p.label}, ${p.time}${p.duration ? `, ${p.duration}` : ""}`}
      >
        <Card
          style={{ padding: 14, flexDirection: rowDir, alignItems: "center" }}
        >
          <CallAvatar name={c.otherName} uri={c.otherProfilePicture} />
          <View
            style={[
              { flex: 1, minWidth: 0 },
              p.isRTL
                ? { marginRight: 12, marginLeft: 8 }
                : { marginLeft: 12, marginRight: 8 },
            ]}
          >
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={{
                fontFamily: p.tone === "missed" ? F.sansSemi : F.sansMed,
                ...textScale("bodyLarge"),
                color: d.ink,
                textAlign: p.isRTL ? "right" : "left",
              }}
            >
              {shown(c.otherName)}
            </Text>
            <View
              style={{
                flexDirection: rowDir,
                alignItems: "center",
                marginTop: 3,
              }}
            >
              <Icon
                name={outgoing ? "arrow-up" : "arrow-down"}
                size={13}
                color={toneColor}
                style={{ transform: [{ rotate: "45deg" }] }}
              />
              <Text
                numberOfLines={1}
                style={{
                  fontFamily: p.tone === "missed" ? F.sansSemi : F.sansMed,
                  ...textScale("bodySmall"),
                  color: toneColor,
                  flexShrink: 0,
                  marginHorizontal: 4,
                }}
              >
                {p.label}
              </Text>
              <Text
                numberOfLines={1}
                style={{
                  ...textStyle("bodySmall"),
                  color: d.muted,
                  flexShrink: 1,
                }}
              >
                {`· ${p.time}`}
                {p.duration ? ` · ${p.duration}` : ""}
              </Text>
            </View>
          </View>
          {p.callingEnabled && !c.otherDeleted && (
            <Pressable
              onPress={() => p.onRedial(c)}
              disabled={p.busy}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={p.redialLabel}
              style={[
                styles.redialBtn,
                {
                  backgroundColor: d.tealTint,
                  borderColor: d.border,
                  opacity: p.busy ? 0.5 : 1,
                },
              ]}
            >
              <Icon name="call" size="small" tone="active" />
            </Pressable>
          )}
        </Card>
      </Pressable>
    </Swipeable>
  );
});

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------
export default function CallHistory({ asTab = false }: { asTab?: boolean }) {
  const firstCallCoachRef = useRef<View>(null);
  const coachScroll = useCoachScroll();
  const d = useDesign();
  const shown = useShownName();
  const { t, language, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  // Opened from a MISSED_CALL notification: show who called + a Call back action.
  // (The notification routes here, never to the live call screen.)
  const routeParams = useLocalSearchParams();
  const missedFromParams = parseMissedParams(routeParams as any);
  const [missedDismissed, setMissedDismissed] = useState(false);
  const missedBanner =
    missedFromParams && !missedDismissed ? missedFromParams : null;
  const insets = useSafeAreaInsets();
  const socket = useSocket();
  const { user } = useAuth();
  const callingEnabled = useFeatureFlag("voice_calling");
  const { activeCall } = useCallHost();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [callingId, setCallingId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{
    item: CallHistoryItem;
    mode: "details" | "actions";
  } | null>(null);

  const dialLockRef = useRef(false);
  const dialTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openSwipeRef = useRef<Swipeable | null>(null);
  // Calls the person deleted this session — a fetch or live push that was
  // already in flight must not resurrect them.
  const deletedRef = useRef<Set<string>>(new Set());
  // 12 calls per page, older pages near the bottom. The hook drops anything deleted this session
  // from fetched pages and live pushes, so a response already in flight cannot resurrect it.
  const {
    items,
    setItems,
    hasMore,
    loadingMore,
    moreFailed,
    loadFirst,
    loadMore,
    merge,
    markExhausted,
    reset,
  } = useCallHistory({
    isHidden: (id) => deletedRef.current.has(id),
  });

  const locale = language === "ur" ? "ur-PK" : "en-US";

  const goBack = useCallback(() => {
    // Returns to whichever screen opened this one; only falls back to Home if
    // there is nothing to go back to (e.g. opened from a cold deep link).
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/home");
  }, [router]);

  const load = useCallback(
    async (opts?: { surfaceError?: boolean }) => {
      try {
        // Pull-to-refresh starts over from page 1; background reloads merge into what is shown.
        await loadFirst({ replace: !!opts?.surfaceError });
        setLoadError(false);
      } catch (err: any) {
        setLoadError(true);
        // Pull-to-refresh failures are surfaced; background refetches stay quiet
        // (the error state below covers the "nothing loaded yet" case).
        if (opts?.surfaceError)
          alert(t("couldntLoadCallHistory"), apiError(err).message);
      }
    },
    [alert, loadFirst, t],
  );
  const loadRef = useRef(load);
  loadRef.current = load;

  // Initial load — and a clean slate if a different account signs in.
  useEffect(() => {
    let alive = true;
    deletedRef.current = new Set();
    reset();
    setLoadError(false);
    setLoading(true);
    loadRef.current().finally(() => {
      if (alive) setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [user?.userId, reset]);

  // Refetch whenever the screen regains focus (e.g. coming back from a call).
  useFocusEffect(
    useCallback(() => {
      loadRef.current();
    }, []),
  );

  // Realtime: a new call, an accept, a decline, a hang-up or a timeout-as-missed
  // all appear here with no manual reload.
  useEffect(() => {
    if (!socket) return;

    const onUpdate = (payload: CallHistoryUpdate) => {
      const row = payload?.call;
      if (!row?._id) return;
      merge([row]);
    };

    // Anything missed while the socket was down — reconcile when it returns.
    const onReconnect = () => loadRef.current();

    socket.on("call:history:update", onUpdate);
    socket.on("connect", onReconnect);
    return () => {
      socket.off("call:history:update", onUpdate);
      socket.off("connect", onReconnect);
    };
  }, [socket, merge]);

  useEffect(
    () => () => {
      if (dialTimerRef.current) clearTimeout(dialTimerRef.current);
    },
    [],
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load({ surfaceError: true });
    setRefreshing(false);
  };

  const retry = async () => {
    setLoading(true);
    await load();
    setLoading(false);
  };

  // ---- derived display data ------------------------------------------------
  const describe = useCallback(
    (c: CallHistoryItem): { label: string; tone: Tone } => {
      const fresh =
        Date.now() - new Date(c.createdAt).getTime() < RINGING_FRESH_MS;
      if (c.status === "ringing" && fresh)
        return { label: t("callRingingLabel"), tone: "neutral" };
      const stale = c.status === "ringing"; // never resolved
      if (c.direction === "incoming") {
        if (c.missed || stale || c.status === "busy")
          return { label: t("missedCallLabel"), tone: "missed" };
        return { label: t("incomingCallLabel"), tone: "ok" };
      }
      if (c.status === "rejected")
        return { label: t("callDeclinedLabel"), tone: "neutral" };
      if (c.status === "missed" || stale)
        return { label: t("callNoAnswerLabel"), tone: "neutral" };
      if (c.status === "busy")
        return { label: t("callBusyLabel"), tone: "neutral" };
      return { label: t("outgoingCallLabel"), tone: "ok" };
    },
    [t],
  );

  const timeOf = useCallback(
    (iso: string) =>
      new Date(iso).toLocaleTimeString(locale, {
        hour: "numeric",
        minute: "2-digit",
      }),
    [locale],
  );

  const sections: Section[] = useMemo(() => {
    const todayStart = startOfDay(new Date());
    const out: Section[] = [];
    for (const c of items) {
      const dayStart = startOfDay(new Date(c.createdAt));
      const key = String(dayStart);
      let sec = out[out.length - 1];
      if (!sec || sec.key !== key) {
        const diff = Math.round((todayStart - dayStart) / DAY_MS);
        const dt = new Date(c.createdAt);
        const title =
          diff <= 0
            ? t("todayWord")
            : diff === 1
              ? t("chatYesterday")
              : diff < 7
                ? dt.toLocaleDateString(locale, { weekday: "long" })
                : dt.toLocaleDateString(locale, {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  });
        sec = { key, title, data: [] };
        out.push(sec);
      }
      sec.data.push(c);
    }
    return out;
  }, [items, locale, t]);

  // ---- actions ---------------------------------------------------------------
  const removeCall = useCallback(
    async (c: CallHistoryItem) => {
      setSheet(null);
      deletedRef.current.add(c._id);
      setItems((prev) => prev.filter((x) => x._id !== c._id));
      try {
        await callApi.deleteCall(c._id);
      } catch (err: any) {
        // Put it back — the server still has it.
        deletedRef.current.delete(c._id);
        merge([c]);
        alert(t("deleteCallFailed"), apiError(err).message);
      }
    },
    [alert, merge, t],
  );

  const clearAll = () => {
    alert(t("clearCallHistoryTitle"), t("clearCallHistoryBody"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("clearAllCallsLabel"),
        style: "destructive",
        onPress: async () => {
          // Calls that are genuinely ringing right now are kept (the server
          // keeps them too); everything else goes.
          const keep = items.filter(
            (c) =>
              c.status === "ringing" &&
              Date.now() - new Date(c.createdAt).getTime() < RINGING_FRESH_MS,
          );
          const keepIds = new Set(keep.map((c) => c._id));
          const removed = items.filter((c) => !keepIds.has(c._id));
          removed.forEach((c) => deletedRef.current.add(c._id));
          setItems(keep);
          // The server hides EVERYTHING (also pages not loaded yet), so there is nothing left to page.
          markExhausted();
          try {
            await callApi.clearHistory();
          } catch (err: any) {
            removed.forEach((c) => deletedRef.current.delete(c._id));
            merge(removed);
            // Paging was switched off above; reload page 1 to get a valid cursor back.
            loadFirst({ replace: true }).catch(() => {});
            alert(t("clearCallHistoryFailed"), apiError(err).message);
          }
        },
      },
    ]);
  };

  // Direct redial from a history row — same call:invite + navigate flow every
  // other call entry point uses (src/utils/callActions.ts). The backend creates
  // the new Call record on call:invite and pushes it to this list live.
  const redial = useCallback(
    (c: CallHistoryItem) => {
      if (dialLockRef.current) return; // one dial at a time across ALL rows
      if (!callingEnabled) return;
      if (activeCall) {
        alert(t("couldntStartCall"), t("callAlreadyActiveBody"));
        return;
      }
      // A disconnected socket would buffer the invite and fire it later on
      // reconnect — a ghost call nobody is waiting on. Refuse up front.
      if (!socket || !socket.connected) {
        alert(t("couldntStartCall"), t("callOfflineBody"));
        return;
      }
      setSheet(null);
      dialLockRef.current = true;
      setCallingId(c._id);
      startVoiceCall(socket, router, {
        requestId: c.requestId,
        toUserId: c.otherUserId,
        toUserName: c.otherName,
        fromName: user?.name,
      });
      if (dialTimerRef.current) clearTimeout(dialTimerRef.current);
      dialTimerRef.current = setTimeout(() => {
        dialLockRef.current = false;
        setCallingId(null);
      }, 1500);
    },
    [activeCall, alert, callingEnabled, router, socket, t, user?.name],
  );

  const onSwipeOpen = useCallback((ref: Swipeable | null) => {
    if (openSwipeRef.current && openSwipeRef.current !== ref)
      openSwipeRef.current.close();
    openSwipeRef.current = ref;
  }, []);

  const showDetails = useCallback(
    (c: CallHistoryItem) => setSheet({ item: c, mode: "details" }),
    [],
  );
  const showActions = useCallback(
    (c: CallHistoryItem) => setSheet({ item: c, mode: "actions" }),
    [],
  );

  // ---- render ------------------------------------------------------------------
  const durationOf = (c: CallHistoryItem) =>
    c.status === "completed" && c.durationSeconds > 0
      ? formatDuration(c.durationSeconds)
      : null;

  const headerRight =
    !loading && items.length > 0 ? (
      <Pressable
        onPress={clearAll}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={t("clearAllCallsLabel")}
      >
        <Text style={{ ...textStyle("label", "semibold"), color: d.teal }}>
          {t("clearAllCallsLabel")}
        </Text>
      </Pressable>
    ) : undefined;

  const renderEmpty = () => {
    if (loading) {
      return (
        <View accessibilityLabel="Loading your calls…">
          {Array.from({ length: SKELETON_ROWS }).map((_, i) => (
            <SkeletonRow key={i} i={i} isRTL={isRTL} />
          ))}
        </View>
      );
    }
    if (loadError) {
      return (
        <View style={styles.centerBox}>
          <View style={[styles.emptyIcon, { backgroundColor: d.redTint }]}>
            <Icon name="cloud-offline-outline" size={30} color={d.red} />
          </View>
          <Text style={[styles.emptyTitle, { color: d.ink }]}>
            {t("callHistoryLoadErrorTitle")}
          </Text>
          <Text style={[styles.emptyDesc, { color: d.text2 }]}>
            {t("callHistoryLoadErrorDesc")}
          </Text>
          <Pressable
            onPress={retry}
            accessibilityRole="button"
            style={[styles.retryBtn, { backgroundColor: d.buttonBottom }]}
          >
            <Text style={{ ...textStyle("body", "semibold"), color: d.onTeal }}>
              {t("chatRetryLabel")}
            </Text>
          </Pressable>
        </View>
      );
    }
    return (
      <View style={styles.centerBox}>
        <View
          style={[
            styles.emptyIcon,
            {
              backgroundColor: d.tealTint,
              borderColor: d.border,
              borderWidth: 1,
            },
          ]}
        >
          <Icon name="call-outline" size={32} tone="active" />
        </View>
        <Text style={[styles.emptyTitle, { color: d.ink }]}>
          {t("noCallsYetTitle")}
        </Text>
        <Text style={[styles.emptyDesc, { color: d.text2 }]}>
          {t("callHistoryEmptyDesc")}
        </Text>
      </View>
    );
  };

  const sheetItem = sheet?.item ?? null;
  const sheetInfo = sheetItem ? describe(sheetItem) : null;
  const sheetDuration = sheetItem ? durationOf(sheetItem) : null;

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader
        title={t("callHistoryTitle")}
        menu={asTab}
        onBack={goBack}
        right={headerRight}
      />

      {missedBanner && (
        <View
          accessibilityRole="alert"
          style={[
            styles.missedBanner,
            {
              backgroundColor: d.redTint,
              borderColor: d.border,
              flexDirection: isRTL ? "row-reverse" : "row",
            },
          ]}
        >
          <View
            style={[styles.missedBannerIcon, { backgroundColor: d.surface }]}
          >
            <Icon name="call-outline" size={20} color={d.red} />
          </View>
          <View style={{ flex: 1, marginHorizontal: 10 }}>
            <Text
              style={{
                ...textStyle("body", "semibold"),
                color: d.ink,
                textAlign: isRTL ? "right" : "left",
              }}
              numberOfLines={2}
            >
              {t("missedCallFromTitle").replace(
                "{name}",
                missedBanner.callerName ||
                  items.find((i) => i.otherUserId === missedBanner.callerId)
                    ?.otherName ||
                  t("yourMatch"),
              )}
            </Text>
            <Text
              style={{
                ...textStyle("label", "regular"),
                color: d.text2,
                marginTop: 2,
                textAlign: isRTL ? "right" : "left",
              }}
              numberOfLines={2}
            >
              {t("missedCallBannerBody")}
            </Text>
          </View>
          {callingEnabled && !items.some((i) => i.otherUserId === missedBanner.callerId && i.otherDeleted) && (
            <Pressable
              onPress={() => {
                const known = items.find(
                  (i) => i.otherUserId === missedBanner.callerId,
                );
                const requestId = missedBanner.requestId || known?.requestId;
                if (!requestId) return;
                redial({
                  ...(known ?? ({} as CallHistoryItem)),
                  _id: known?._id ?? "missed-banner",
                  requestId,
                  otherUserId: missedBanner.callerId,
                  otherName: missedBanner.callerName || known?.otherName || "",
                } as CallHistoryItem);
              }}
              accessibilityRole="button"
              accessibilityLabel={t("callBackLabel")}
              style={[
                styles.missedBannerBtn,
                { backgroundColor: d.buttonBottom },
              ]}
            >
              <Text
                style={{ ...textStyle("label", "semibold"), color: d.onTeal }}
              >
                {t("callBackLabel")}
              </Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => setMissedDismissed(true)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t("closeLabel")}
            style={{ marginStart: 8 }}
          >
            <Icon name="close" size={18} color={d.text2} />
          </Pressable>
        </View>
      )}

      <SectionList
        {...coachScroll.props}
        sections={loading ? [] : sections}
        keyExtractor={(c) => c._id}
        stickySectionHeadersEnabled={false}
        extraData={callingId}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: insets.bottom + 24,
          flexGrow: 1,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={d.teal}
            colors={[d.teal]}
          />
        }
        ListEmptyComponent={renderEmpty()}
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          loading || items.length === 0 ? null : loadingMore ? (
            <View
              style={{ paddingVertical: 14, alignItems: "center" }}
              accessibilityLabel={t("listLoadingMoreLabel")}
            >
              <ActivityIndicator size="small" color={d.teal} />
            </View>
          ) : moreFailed ? (
            <Pressable
              onPress={loadMore}
              accessibilityRole="button"
              style={{ paddingVertical: 14, alignItems: "center" }}
            >
              <Text
                style={{ ...textStyle("label", "semibold"), color: d.teal }}
              >
                {t("listLoadMoreFailed")}
              </Text>
            </Pressable>
          ) : !hasMore && items.length > CALL_PAGE_SIZE ? (
            <Text
              style={{
                ...textStyle("label", "regular"),
                color: d.text2,
                textAlign: "center",
                paddingVertical: 14,
              }}
            >
              {t("callsEndOfList")}
            </Text>
          ) : null
        }
        showsVerticalScrollIndicator={false}
        renderSectionHeader={({ section }) => (
          <SectionLabel style={{ marginTop: 8, marginBottom: 8 }}>
            {section.title}
          </SectionLabel>
        )}
        renderItem={({ item: c }) => {
          const info = describe(c);
          return (
            <View ref={c._id === items[0]?._id ? firstCallCoachRef : undefined} collapsable={false}>
            <CallRow
              item={c}
              label={info.label}
              tone={info.tone}
              time={timeOf(c.createdAt)}
              duration={durationOf(c)}
              callingEnabled={callingEnabled}
              busy={callingId === c._id}
              isRTL={isRTL}
              onOpen={showDetails}
              onActions={showActions}
              onRedial={redial}
              onDelete={removeCall}
              onSwipeOpen={onSwipeOpen}
              deleteLabel={t("delete")}
              redialLabel={t("redialAccessibilityLabel")}
            />
            </View>
          );
        }}
      />

      <CoachMarks
        active={asTab && !loading && !sheet}
        screen="calls"
        scroller={coachScroll.scroller}
        steps={[
          { title: t("coachCallsTitle"), description: t("coachCallsBody"), ...(items.length ? { target: firstCallCoachRef } : {}) },
          ...(items.length ? [{ title: t("coachCallActionsTitle"), description: t("coachCallActionsBody"), target: firstCallCoachRef }] : []),
        ]}
      />

      {/* Details / long-press action sheet */}
      <Modal
        visible={!!sheet}
        transparent
        animationType="fade"
        onRequestClose={() => setSheet(null)}
        statusBarTranslucent
      >
        <Pressable
          style={[styles.backdrop, { backgroundColor: d.scrim }]}
          onPress={() => setSheet(null)}
          accessibilityLabel={t("closeLabel")}
        />
        {sheet && sheetItem && sheetInfo && (
          <View
            style={[
              styles.sheet,
              { backgroundColor: d.surface, paddingBottom: insets.bottom + 16 },
            ]}
          >
            <View style={[styles.grabber, { backgroundColor: d.border }]} />

            <View
              style={{
                flexDirection: isRTL ? "row-reverse" : "row",
                alignItems: "center",
                marginBottom: 14,
              }}
            >
              <CallAvatar
                name={sheetItem.otherName}
                uri={sheetItem.otherProfilePicture}
                size={52}
              />
              <View
                style={[
                  { flex: 1 },
                  isRTL ? { marginRight: 14 } : { marginLeft: 14 },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={{
                    ...textStyle("h3"),
                    color: d.ink,
                    textAlign: isRTL ? "right" : "left",
                  }}
                >
                  {shown(sheetItem.otherName)}
                </Text>
                <Text
                  style={{
                    ...textStyle("label"),
                    marginTop: 2,
                    color:
                      sheetInfo.tone === "missed"
                        ? d.red
                        : sheetInfo.tone === "ok"
                          ? d.teal
                          : d.muted,
                    textAlign: isRTL ? "right" : "left",
                  }}
                >
                  {sheetInfo.label}
                </Text>
              </View>
            </View>

            {sheet.mode === "details" ? (
              <>
                <View
                  style={[
                    styles.detailBox,
                    { borderColor: d.border, backgroundColor: d.canvasAlt },
                  ]}
                >
                  <DetailLine
                    label={t("callTypeLabel")}
                    value={sheetInfo.label}
                    isRTL={isRTL}
                  />
                  <DetailLine
                    label={t("callDateTimeLabel")}
                    value={`${new Date(sheetItem.createdAt).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" })} · ${timeOf(sheetItem.createdAt)}`}
                    isRTL={isRTL}
                    last={!sheetDuration}
                  />
                  {sheetDuration && (
                    <DetailLine
                      label={t("callDurationLabel")}
                      value={sheetDuration}
                      isRTL={isRTL}
                      last
                    />
                  )}
                </View>
                <View
                  style={{
                    flexDirection: isRTL ? "row-reverse" : "row",
                    marginTop: 16,
                  }}
                >
                  <SheetButton
                    label={t("deleteCallLabel")}
                    icon="trash-outline"
                    color={d.red}
                    outline
                    onPress={() => removeCall(sheetItem)}
                    style={isRTL ? { marginLeft: 10 } : { marginRight: 10 }}
                  />
                  {callingEnabled && !sheetItem.otherDeleted && (
                    <SheetButton
                      label={t("callAgainLabel")}
                      icon="call"
                      color={d.teal}
                      onPress={() => redial(sheetItem)}
                      disabled={callingId === sheetItem._id}
                    />
                  )}
                </View>
              </>
            ) : (
              <View style={{ marginTop: 2 }}>
                <ActionRow
                  icon="information-circle-outline"
                  label={t("callDetailsTitle")}
                  onPress={() => setSheet({ item: sheetItem, mode: "details" })}
                  isRTL={isRTL}
                />
                {callingEnabled && !sheetItem.otherDeleted && (
                  <ActionRow
                    icon="call-outline"
                    label={t("callAgainLabel")}
                    onPress={() => redial(sheetItem)}
                    isRTL={isRTL}
                  />
                )}
                <ActionRow
                  icon="trash-outline"
                  label={t("deleteCallLabel")}
                  danger
                  onPress={() => removeCall(sheetItem)}
                  isRTL={isRTL}
                />
              </View>
            )}
          </View>
        )}
      </Modal>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Small presentational helpers for the sheet
// ---------------------------------------------------------------------------
function DetailLine({
  label,
  value,
  isRTL,
  last,
}: {
  label: string;
  value: string;
  isRTL: boolean;
  last?: boolean;
}) {
  const d = useDesign();
  return (
    <View
      style={{
        flexDirection: isRTL ? "row-reverse" : "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingVertical: 11,
        paddingHorizontal: 14,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: d.divider,
      }}
    >
      <Text style={{ ...textStyle("label", "regular"), color: d.muted }}>
        {label}
      </Text>
      <Text
        style={{
          ...textStyle("label"),
          color: d.ink,
          flexShrink: 1,
          marginHorizontal: 12,
          textAlign: isRTL ? "left" : "right",
        }}
      >
        {value}
      </Text>
    </View>
  );
}

function SheetButton({
  label,
  icon,
  color,
  outline,
  onPress,
  disabled,
  style,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  outline?: boolean;
  onPress: () => void;
  disabled?: boolean;
  style?: object;
}) {
  const d = useDesign();
  const fg = outline ? color : d.onTeal;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={[
        styles.sheetBtn,
        outline
          ? {
              borderWidth: 1,
              borderColor: color,
              backgroundColor: "transparent",
            }
          : { backgroundColor: color },
        { opacity: disabled ? 0.5 : 1 },
        style,
      ]}
    >
      <Icon name={icon} size="small" color={fg} />
      <Text
        numberOfLines={1}
        style={{
          ...textStyle("body", "semibold"),
          color: fg,
          marginHorizontal: 7,
          flexShrink: 1,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function ActionRow({
  icon,
  label,
  onPress,
  danger,
  isRTL,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
  isRTL: boolean;
}) {
  const d = useDesign();
  const color = danger ? d.red : d.ink;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flexDirection: isRTL ? "row-reverse" : "row",
        alignItems: "center",
        paddingVertical: 14,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Icon name={icon} size="medium" color={color} />
      <Text style={{ ...textStyle("bodyLarge"), color, marginHorizontal: 14 }}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  missedBanner: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
  },
  missedBannerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  missedBannerBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: BUTTON_RADIUS,
  },
  redialBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  swipeDelete: {
    width: 84,
    marginLeft: 8,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  swipeDeleteText: {
    color: "#FFFFFF",
    ...textStyle("bodySmall", "semibold"),
    marginTop: 4,
  },
  centerBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
    paddingHorizontal: 24,
  },
  emptyIcon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  emptyTitle: { ...textStyle("h3"), textAlign: "center", marginBottom: 6 },
  emptyDesc: { ...textStyle("body"), textAlign: "center", maxWidth: 270 },
  retryBtn: {
    marginTop: 20,
    height: 48,
    minWidth: 140,
    borderRadius: BUTTON_RADIUS,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 22,
  },
  backdrop: { ...StyleSheet.absoluteFillObject },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  grabber: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: 16,
  },
  detailBox: { borderWidth: 1, borderRadius: 16, overflow: "hidden" },
  sheetBtn: {
    flex: 1,
    height: 48,
    borderRadius: BUTTON_RADIUS,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
});
