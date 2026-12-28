import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, SectionList, StyleSheet, View } from "react-native";
import { Swipeable } from "react-native-gesture-handler";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { callApi, type CallHistoryItem } from "../api/call";
import { apiError } from "../api/client";
import { calls, useMissedCalls } from "../calls";
import { byDay, lookOf, type CallLook } from "../calls/history";
import { callClock } from "../calls/types";
import AppText from "../components/AppText";
import BottomSheet, { SheetTitle } from "../components/BottomSheet";
import CallAlertsHint from "../components/CallAlertsHint";
import CoachMarks from "../components/CoachMarks";
import { Card, DetailHeader, LargeButton, SectionLabel } from "../components/DesignKit";
import Icon from "../components/Icon";
import Skeleton from "../components/Skeleton";
import UserAvatar from "../components/UserAvatar";
import { useAlert } from "../context/AlertContext";
import { useAuth } from "../context/AuthContext";
import { useFeatureFlag } from "../context/FeatureFlagContext";
import { useSocket } from "../context/SocketContext";
import { useCallHistory } from "../hooks/useCallHistory";
import { useCoachScroll } from "../hooks/useCoachScroll";
import { useShownName } from "../hooks/useShownName";
import { useLanguage } from "../context/LanguageContext";
import { useCallText } from "../i18n/callTranslations";
import { useDesign } from "../theme/redesign";
import { CALL_PAGE_SIZE } from "../utils/callHistoryPaging";

// The Calls tab, and the same list opened on top of another screen by the missed calls notification.
// The list is the server's; a changed call arrives live and is merged in.

const MARK: Record<CallLook["mark"], { icon: React.ComponentProps<typeof Icon>["name"]; turn?: string }> = {
  in: { icon: "arrow-down", turn: "45deg" },
  out: { icon: "arrow-up", turn: "45deg" },
  declined: { icon: "close" },
  unanswered: { icon: "time-outline" },
  failed: { icon: "cloud-offline-outline" },
  live: { icon: "call" },
};

function useTone(tone: CallLook["tone"]) {
  const d = useDesign();
  return { missed: d.red, good: d.teal, live: d.teal, quiet: d.muted }[tone];
}

/** What a row says: the same in the list and in the details. */
function useCallWords() {
  const { t, language } = useCallText();
  const shown = useShownName();
  const locale = language === "ur" ? "ur-PK" : "en-US";
  return useMemo(() => ({
    name: (c: CallHistoryItem) => (c.kind === "support" ? c.agentName || t("supportTeam") : shown(c.otherName)),
    time: (c: CallHistoryItem) => new Date(c.createdAt).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" }),
    length: (c: CallHistoryItem) => {
      if (c.outcome !== "answered" || !c.durationSeconds) return "";
      const m = Math.floor(c.durationSeconds / 60);
      return m ? t("minutes", { m, s: c.durationSeconds % 60 }) : t("seconds", { s: c.durationSeconds });
    },
    day: (date: Date, daysAgo: number) => (daysAgo === 0 ? t("today") : daysAgo === 1 ? t("yesterday")
      : date.toLocaleDateString(locale, daysAgo < 7 ? { weekday: "long" } : { day: "numeric", month: "short", year: "numeric" })),
  }), [t, shown, locale]);
}

function Face({ call, size = 46 }: { call: CallHistoryItem; size?: number }) {
  const d = useDesign();
  if (call.kind !== "support") return <UserAvatar name={call.otherName} uri={call.otherProfilePicture} size={size} />;
  return (
    <View style={[styles.round, { width: size, height: size, borderRadius: size / 2, backgroundColor: d.tealTint }]}>
      <Icon name="headset-outline" size={Math.round(size * 0.48)} color={d.teal} />
    </View>
  );
}

type RowProps = { call: CallHistoryItem; canCall: boolean; onOpen: (c: CallHistoryItem) => void; onCall: (c: CallHistoryItem) => void; onDelete: (c: CallHistoryItem) => void; onSwipe: (s: Swipeable | null) => void };

/** Tap or hold for the details, swipe to delete, the phone to call. */
const CallRow = React.memo(function CallRow({ call: c, canCall, onOpen, onCall, onDelete, onSwipe }: RowProps) {
  const d = useDesign();
  const { t, isRTL } = useCallText();
  const words = useCallWords();
  const swipe = useRef<Swipeable>(null);
  const look = lookOf(c);
  const color = useTone(look.tone);
  const mark = MARK[look.mark];
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const length = words.length(c);
  const name = words.name(c);
  // Each part keeps its own direction, or Urdu mixes up the numbers
  const parts = [words.time(c), c.outcome === "answered" && c.durationSeconds ? callClock(c.durationSeconds) : ""].filter(Boolean).map((p) => ` · \u2068${p.replace(" ", "\u00a0")}\u2069`).join("");
  return (
    <Swipeable
      ref={swipe}
      friction={2}
      rightThreshold={40}
      overshootRight={false}
      onSwipeableWillOpen={() => onSwipe(swipe.current)}
      containerStyle={{ marginBottom: 8, borderRadius: 14 }}
      renderRightActions={() => (
        <Pressable onPress={() => { swipe.current?.close(); onDelete(c); }} accessibilityRole="button" accessibilityLabel={t("delete")} style={styles.delete}>
          <Icon name="trash-outline" size="medium" tone="white" />
          <AppText variant="bodySmall" weight="semibold" style={{ color: "#FFFFFF" }}>{t("delete")}</AppText>
        </Pressable>
      )}
    >
      <Card style={{ flexDirection: row, alignItems: "center" }}>
        <Pressable
          testID={`call-row-${c.outcome}`}
          onPress={() => onOpen(c)}
          onLongPress={() => onOpen(c)}
          accessibilityRole="button"
          accessibilityLabel={[name, t(look.label), words.time(c), length].filter(Boolean).join(", ")}
          style={({ pressed }) => [styles.rowMain, { flexDirection: row, opacity: pressed ? 0.6 : 1 }]}
        >
          <Face call={c} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="bodyLarge" weight={look.tone === "missed" ? "semibold" : "medium"} numberOfLines={1} style={{ color: look.tone === "missed" ? d.red : d.ink, textAlign: align }}>{name}</AppText>
            <View style={{ flexDirection: row, alignItems: "center", gap: 5, marginTop: 2 }}>
              <Icon name={mark.icon} size={14} color={color} style={mark.turn ? { transform: [{ rotate: mark.turn }] } : undefined} />
              <AppText variant="bodySmall" numberOfLines={2} style={{ color: d.muted, flexShrink: 1, textAlign: align }}>
                <AppText variant="bodySmall" weight="medium" style={{ color }}>{t(look.label)}</AppText>
                {parts}
              </AppText>
            </View>
          </View>
        </Pressable>
        {canCall ? (
          <Pressable
            testID="call-again"
            onPress={() => onCall(c)}
            accessibilityRole="button"
            accessibilityLabel={t("callBack", { name })}
            style={({ pressed }) => [styles.round, styles.again, { backgroundColor: d.tealTint, opacity: pressed ? 0.6 : 1 }]}
          >
            <Icon name="call" size={20} color={d.teal} />
          </Pressable>
        ) : null}
      </Card>
    </Swipeable>
  );
});

function Loading({ isRTL }: { isRTL: boolean }) {
  return (
    <View testID="calls-loading">
      {Array.from({ length: 8 }, (_, i) => (
        <Card key={i} style={{ padding: 14, marginBottom: 8, flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 12 }}>
          <Skeleton width={46} height={46} radius={23} />
          <View style={{ flex: 1, gap: 8, alignItems: isRTL ? "flex-end" : "flex-start" }}>
            <Skeleton width={i % 2 ? "45%" : "60%"} height={14} />
            <Skeleton width={i % 3 ? "65%" : "50%"} height={11} />
          </View>
          <Skeleton width={44} height={44} radius={22} />
        </Card>
      ))}
    </View>
  );
}

function Message({ icon, title, body, bad, action }: { icon: React.ComponentProps<typeof Icon>["name"]; title: string; body: string; bad?: boolean; action?: { label: string; onPress: () => void } }) {
  const d = useDesign();
  return (
    <View style={styles.message}>
      <View style={[styles.round, { width: 84, height: 84, borderRadius: 42, backgroundColor: bad ? d.redTint : d.tealTint }]}>
        <Icon name={icon} size={36} color={bad ? d.red : d.teal} />
      </View>
      <AppText variant="h3" accessibilityRole="header" style={{ color: d.ink, textAlign: "center", marginTop: 18 }}>{title}</AppText>
      <AppText variant="body" style={{ color: d.text2, textAlign: "center", marginTop: 6, maxWidth: 300 }}>{body}</AppText>
      {action ? <LargeButton label={action.label} onPress={action.onPress} style={{ marginTop: 20, alignSelf: "stretch" }} /> : null}
    </View>
  );
}

export default function CallHistory({ asTab = false }: { asTab?: boolean }) {
  const d = useDesign();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const alert = useAlert();
  const socket = useSocket();
  const { user } = useAuth();
  const { t, isRTL } = useCallText();
  const { t: common } = useLanguage();
  const words = useCallWords();
  const callingOn = useFeatureFlag("voice_calling");
  const unseen = useMissedCalls();
  const firstRow = useRef<View>(null);
  const coachScroll = useCoachScroll();

  const [missedOnly, setMissedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<CallHistoryItem | null>(null);
  const swiped = useRef<Swipeable | null>(null);
  // Deleted here: a page or a live change that was already on its way must not bring them back
  const deleted = useRef(new Set<string>());
  const list = useCallHistory({ missedOnly, isHidden: (id) => deleted.current.has(id) });
  const { items, setItems, loadFirst, loadMore, merge, markExhausted, reset } = list;

  const load = useCallback((replace = false) => loadFirst({ replace }).then(() => setFailed(false), (err) => { setFailed(true); throw err; }), [loadFirst]);

  // The first page, and again for another account or another filter
  useEffect(() => {
    let here = true;
    reset();
    setLoading(true);
    load().catch(() => {}).finally(() => { if (here) setLoading(false); });
    return () => { here = false; };
  }, [user?.userId, missedOnly, reset, load]);

  // Looking at this list is what makes missed calls seen, also one that arrives meanwhile
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    load().catch(() => {});
    return () => setFocused(false);
  }, [load]));
  useEffect(() => { if (focused && unseen) calls.seenMissed(); }, [focused, unseen]);

  useEffect(() => calls.onHistory((row: CallHistoryItem) => { if (row?._id) merge([row]); }), [merge]);
  useEffect(() => {
    if (!socket) return;
    const again = () => void load().catch(() => {}); // changes were missed while offline
    socket.on("connect", again);
    return () => { socket.off("connect", again); };
  }, [socket, load]);

  const pull = async () => {
    setRefreshing(true);
    await load(true).catch((err) => alert(t("loadTitle"), apiError(err).message));
    setRefreshing(false);
  };
  const retry = () => {
    setLoading(true);
    void load().catch(() => {}).finally(() => setLoading(false));
  };

  const canCall = (c: CallHistoryItem) => callingOn && (c.kind === "support" || (!c.otherDeleted && !!c.otherUserId && !!c.requestId));
  const callAgain = useCallback((c: CallHistoryItem) => {
    setOpen(null);
    if (c.kind === "support") router.push("/help-center" as any); // it knows whether an agent is free
    else void calls.callPerson({ requestId: c.requestId ?? "", person: { id: c.otherUserId ?? "", name: c.otherName ?? "", photo: c.otherProfilePicture ?? "" } });
  }, [router]);

  const remove = useCallback(async (c: CallHistoryItem) => {
    setOpen(null);
    deleted.current.add(c._id);
    setItems((all) => all.filter((x) => x._id !== c._id));
    try {
      await callApi.deleteCall(c._id);
    } catch (err) {
      deleted.current.delete(c._id);
      merge([c]);
      alert(t("deleteFailed"), apiError(err).message);
    }
  }, [alert, merge, setItems, t]);

  const clear = () =>
    alert(t("clearTitle"), t("clearBody"), [
      { text: common("cancel"), style: "cancel" },
      {
        text: t("clearAll"),
        style: "destructive",
        onPress: async () => {
          // The server keeps a call that is going on, and hides all others, also those not loaded here
          const gone = items.filter((c) => lookOf(c).tone !== "live");
          gone.forEach((c) => deleted.current.add(c._id));
          setItems(items.filter((c) => lookOf(c).tone === "live"));
          markExhausted();
          try {
            await callApi.clearHistory();
          } catch (err) {
            gone.forEach((c) => deleted.current.delete(c._id));
            merge(gone);
            void load(true).catch(() => {});
            alert(t("clearFailed"), apiError(err).message);
          }
        },
      },
    ]);

  const onSwipe = useCallback((s: Swipeable | null) => {
    if (swiped.current !== s) swiped.current?.close();
    swiped.current = s;
  }, []);
  const sections = useMemo(() => byDay(items), [items]);
  const row = isRTL ? "row-reverse" : "row";
  const look = open ? lookOf(open) : null;
  const length = open ? words.length(open) : "";

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <DetailHeader
        title={t("calls")}
        menu={asTab}
        onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/home"))}
        right={!loading && items.length && !missedOnly ? (
          <Pressable onPress={clear} hitSlop={12} accessibilityRole="button">
            <AppText variant="label" weight="semibold" style={{ color: d.teal }}>{t("clearAll")}</AppText>
          </Pressable>
        ) : undefined}
      />
      <View accessibilityRole="tablist" style={[styles.filter, { flexDirection: row, backgroundColor: d.segment, borderColor: d.borderSoft }]}>
        {[false, true].map((missed) => {
          const on = missedOnly === missed;
          return (
            <Pressable
              key={String(missed)}
              testID={missed ? "calls-missed" : "calls-all"}
              onPress={() => setMissedOnly(missed)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={[styles.filterItem, { backgroundColor: on ? d.surface : "transparent", borderColor: on ? d.border : "transparent" }]}
            >
              <AppText variant="label" weight={on ? "semibold" : "medium"} style={{ color: on ? d.teal : d.text2 }}>{t(missed ? "missed" : "all")}</AppText>
            </Pressable>
          );
        })}
      </View>

      <SectionList
        {...coachScroll.props}
        sections={loading ? [] : sections}
        keyExtractor={(c) => c._id}
        stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 24, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pull} tintColor={d.teal} colors={[d.teal]} />}
        ListHeaderComponent={callingOn ? <CallAlertsHint /> : null}
        ListEmptyComponent={
          loading ? <Loading isRTL={isRTL} />
            : failed ? <Message icon="cloud-offline-outline" bad title={t("loadTitle")} body={t("loadBody")} action={{ label: t("retry"), onPress: retry }} />
              : missedOnly ? <Message icon="checkmark-done-outline" title={t("emptyMissedTitle")} body={t("emptyMissedBody")} />
                : <Message icon="call-outline" title={t("emptyTitle")} body={t("emptyBody")} />
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        renderSectionHeader={({ section }) => <SectionLabel style={{ marginTop: 8, marginBottom: 8 }}>{words.day(section.date, section.daysAgo)}</SectionLabel>}
        renderItem={({ item: c }) => (
          <View ref={c._id === items[0]?._id ? firstRow : undefined} collapsable={false}>
            <CallRow call={c} canCall={canCall(c)} onOpen={setOpen} onCall={callAgain} onDelete={remove} onSwipe={onSwipe} />
          </View>
        )}
        ListFooterComponent={
          loading || !items.length ? null
            : list.loadingMore ? <ActivityIndicator size="small" color={d.teal} accessibilityLabel={common("listLoadingMoreLabel")} style={{ marginVertical: 14 }} />
              : list.moreFailed ? (
                <Pressable onPress={loadMore} accessibilityRole="button" style={styles.footer}>
                  <AppText variant="label" weight="semibold" style={{ color: d.teal, textAlign: "center" }}>{t("loadMore")}</AppText>
                </Pressable>
              ) : !list.hasMore && items.length > CALL_PAGE_SIZE ? (
                <AppText variant="label" weight="regular" style={[styles.footer, { color: d.text2, textAlign: "center" }]}>{t("endOfList")}</AppText>
              ) : null
        }
      />

      <CoachMarks
        active={asTab && !loading && !open}
        screen="calls"
        scroller={coachScroll.scroller}
        steps={[
          { title: common("coachCallsTitle"), description: common("coachCallsBody"), ...(items.length ? { target: firstRow } : {}) },
          ...(items.length ? [{ title: common("coachCallActionsTitle"), description: common("coachCallActionsBody"), target: firstRow }] : []),
        ]}
      />

      <BottomSheet visible={!!open} onClose={() => setOpen(null)} testID="call-details">
        <SheetTitle>{t("details")}</SheetTitle>
        {open && look ? (
          <View>
            <View style={{ flexDirection: row, alignItems: "center", gap: 14, marginBottom: 14 }}>
              <Face call={open} size={56} />
              <AppText variant="h3" numberOfLines={2} style={{ color: d.ink, flex: 1, textAlign: isRTL ? "right" : "left" }}>{words.name(open)}</AppText>
            </View>
            <View style={[styles.facts, { backgroundColor: d.segment, borderColor: d.borderSoft }]}>
              {[
                [t("result"), t(look.label)],
                [t("date"), `${words.day(new Date(open.createdAt), byDay([open])[0].daysAgo)}, ${words.time(open)}`],
                ...(length ? [[t("duration"), length]] : []),
              ].map(([label, value]) => (
                <View key={label} style={{ flexDirection: row, justifyContent: "space-between", gap: 12, paddingVertical: 9 }}>
                  <AppText variant="label" weight="regular" style={{ color: d.muted }}>{label}</AppText>
                  <AppText variant="label" weight="semibold" style={{ color: d.ink, flexShrink: 1 }}>{value}</AppText>
                </View>
              ))}
            </View>
            {canCall(open) ? <LargeButton label={t("callAgain")} icon={<Icon name="call" size={20} color={d.btnInk} />} onPress={() => callAgain(open)} style={{ marginTop: 16 }} /> : null}
            <Pressable onPress={() => remove(open)} accessibilityRole="button" style={({ pressed }) => [styles.footer, { opacity: pressed ? 0.6 : 1 }]}>
              <AppText variant="button" style={{ color: d.red, textAlign: "center" }}>{t("deleteCall")}</AppText>
            </Pressable>
          </View>
        ) : null}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  round: { alignItems: "center", justifyContent: "center" },
  rowMain: { flex: 1, minWidth: 0, alignItems: "center", gap: 12, padding: 14 },
  again: { width: 46, height: 46, borderRadius: 23, marginHorizontal: 12 },
  delete: { width: 84, marginLeft: 8, borderRadius: 14, alignItems: "center", justifyContent: "center", gap: 4, backgroundColor: "#C4223B" },
  filter: { marginHorizontal: 16, marginTop: 10, padding: 4, borderRadius: 14, borderWidth: 1 },
  filterItem: { flex: 1, minHeight: 40, borderRadius: 11, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  message: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 48, paddingHorizontal: 16 },
  facts: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 4 },
  footer: { minHeight: 48, paddingVertical: 14, justifyContent: "center" },
});
