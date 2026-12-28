import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import AppText from "../../src/components/AppText";
import CoachMarks from "../../src/components/CoachMarks";
import { DetailHeader } from "../../src/components/DesignKit";
import Icon from "../../src/components/Icon";
import LifecycleButton from "../../src/components/LifecycleButton";
import LifecycleSheet from "../../src/components/LifecycleSheet";
import Skeleton from "../../src/components/Skeleton";
import ChatListRow from "../../src/components/chat/ChatListRow";
import { ConfirmBody, isMuted, MuteChoices } from "../../src/components/chat/ConversationSheets";
import { RoundButton, SheetRow } from "../../src/components/chat/parts";
import UndoBar from "../../src/components/chat/UndoBar";
import { chatsApi, type ChatFilter, type ChatRow } from "../../src/api/chats";
import { apiError } from "../../src/api/client";
import { addPage, applyMessage, orderRows } from "../../src/chat/model";
import { offerUndo } from "../../src/chat/undo";
import { useAuth } from "../../src/context/AuthContext";
import { useFeatureFlag } from "../../src/context/FeatureFlagContext";
import { useSocket } from "../../src/context/SocketContext";
import { useCoachScroll } from "../../src/hooks/useCoachScroll";
import { useDebouncedCallback } from "../../src/hooks/useDebouncedCallback";
import { useFocusRefresh } from "../../src/hooks/useFocusRefresh";
import { useNow } from "../../src/hooks/useNow";
import { useChatText } from "../../src/i18n/chatTranslations";
import { useDesign } from "../../src/theme/redesign";
import { textStyle } from "../../src/theme/typography";
import { startVoiceCall } from "../../src/utils/callActions";
import { isActiveChat } from "../../src/utils/chatPresence";
import { chatTarget } from "../../src/utils/notificationRouting";
import { useShownName } from "../../src/hooks/useShownName";

const FILTERS: { filter: ChatFilter; key: string }[] = [
  { filter: "all", key: "chatFilterAll" },
  { filter: "unread", key: "chatFilterUnread" },
  { filter: "archived", key: "chatFilterArchived" },
];
const TYPING_MS = 6000;

// Every conversation of the person, whatever mode the app is in: donors, seekers, blood
// banks, ambulance services and hospitals. The server sorts, searches and filters.
export default function Chats() {
  const d = useDesign();
  const nameOf = useShownName();
  const { t, isRTL } = useChatText();
  const router = useRouter();
  const socket = useSocket();
  const { user } = useAuth();
  const callingOn = useFeatureFlag("voice_calling");
  const now = useNow();
  const [filter, setFilter] = useState<ChatFilter>("all");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<ChatRow[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [stale, setStale] = useState(false);
  const [archivedCount, setArchivedCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [typing, setTyping] = useState<Record<string, boolean>>({});
  const [menu, setMenu] = useState<{ row: ChatRow; step: "menu" | "mute" | "remove" } | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);
  const cursor = useRef<string | null>(null);
  const shown = useRef({ rows, filter, query });
  shown.current = { rows, filter, query };
  const loadedFor = useRef("");
  const typingTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const firstRow = useRef<View>(null);
  const firstCall = useRef<View>(null);
  const coachScroll = useCoachScroll();
  const row = isRTL ? ("row-reverse" as const) : ("row" as const);

  const load = useCallback(async () => {
    const want = `${filter}|${query}`;
    // A refresh keeps as many rows as were scrolled through
    const limit = loadedFor.current === want ? Math.min(50, Math.max(20, shown.current.rows.length)) : 20;
    try {
      const page = await chatsApi.list({ filter, q: query, limit });
      if (`${shown.current.filter}|${shown.current.query}` !== want) return false;
      loadedFor.current = want;
      cursor.current = page.nextCursor;
      setRows(page.items);
      setArchivedCount(page.archivedCount);
      setState("ready");
      setStale(false);
      return true;
    } catch {
      if (`${shown.current.filter}|${shown.current.query}` !== want) return false;
      setStale(true);
      setState((s) => (s === "loading" ? "failed" : s));
      return false;
    }
  }, [filter, query]);
  const { refresh, schedule } = useFocusRefresh(load);
  const first = useRef(true);
  useEffect(() => {
    // The first load is the focus one
    if (first.current) {
      first.current = false;
      return;
    }
    setState("loading");
    setRows([]);
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, query]);
  const { debounced: searchLater } = useDebouncedCallback((q: string) => setQuery(q.trim()), 300);

  const more = async () => {
    if (loadingMore || !cursor.current || state !== "ready") return;
    const from = cursor.current;
    setLoadingMore(true);
    try {
      const page = await chatsApi.list({ filter, q: query, cursor: from });
      if (cursor.current !== from) return;
      cursor.current = page.nextCursor;
      setRows((r) => addPage(r, page.items));
    } catch {
      // The next scroll tries again
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    if (!socket) return;
    const timers = typingTimers.current;
    const quiet = (key: string) => {
      const timer = timers.get(key);
      if (timer) clearTimeout(timer);
      timers.delete(key);
      setTyping((all) => (all[key] ? { ...all, [key]: false } : all));
    };
    const on: Record<string, (p: any) => void> = {
      // Shown at once; the reload that follows brings the server's own row
      "chat:message": (p) => {
        if (!p?.key || !p.message) return;
        quiet(p.key);
        setRows((r) => applyMessage(r, p.key, p.message, isActiveChat(p.key)) ?? r);
        schedule();
      },
      "chat:typing": (p) => {
        if (!p?.key) return;
        if (!p.typing) return quiet(p.key);
        quiet(p.key);
        setTyping((all) => ({ ...all, [p.key]: true }));
        timers.set(p.key, setTimeout(() => quiet(p.key), TYPING_MS));
      },
      "chat:state": (p) => {
        if (typeof p?.unread === "number") setRows((r) => r.map((x) => (x.key === p.key ? { ...x, unread: p.unread } : x)));
        schedule();
      },
      "chat:receipt": (p) =>
        setRows((r) =>
          r.map((x) => (x.key === p?.key && x.last?.mine && Date.parse(x.last.at) <= Date.parse(p.at) ? { ...x, last: { ...x.last, deliveredAt: x.last.deliveredAt ?? p.at, readAt: p.type === "read" ? (x.last.readAt ?? p.at) : x.last.readAt } } : x)),
        ),
      donor_status_changed: (p) => setRows((r) => (r.some((x) => x.other.userId === p?.userId) ? r.map((x) => (x.other.userId === p.userId ? { ...x, other: { ...x.other, online: !!p.isOnline } } : x)) : r)),
      connect: () => schedule(),
    };
    for (const e of ["chat:updated", "chat:hidden", "chat:cleared", "chat:context", "new_notification_received"]) on[e] = () => schedule();
    for (const [e, fn] of Object.entries(on)) socket.on(e, fn);
    return () => {
      for (const [e, fn] of Object.entries(on)) socket.off(e, fn);
      timers.forEach(clearTimeout);
      timers.clear();
    };
  }, [socket, schedule]);

  const pull = async () => {
    setRefreshing(true);
    await refresh(true);
    setRefreshing(false);
  };
  const open = useCallback(
    (r: ChatRow) => {
      const target = chatTarget(r.key);
      router.push({ ...target, params: { ...target.params, peerName: r.other.name, peerPhoto: r.other.photo } } as any);
    },
    [router],
  );
  const call = useCallback(
    (r: ChatRow) => r.call && startVoiceCall(socket, router, { requestId: r.call.requestId, toUserId: r.call.userId, toUserName: r.other.name, fromName: user?.name }),
    [socket, router, user?.name],
  );
  const openMenu = useCallback((r: ChatRow) => {
    setMenuError(null);
    setMenu({ row: r, step: "menu" });
  }, []);
  const closeMenu = () => setMenu(null);
  const run = async (job: () => Promise<unknown>) => {
    setMenuError(null);
    try {
      await job();
      closeMenu();
    } catch (err) {
      setMenuError(apiError(err).message);
    }
    void refresh();
  };
  const patch = (r: ChatRow, body: Parameters<typeof chatsApi.setState>[1]) =>
    run(async () => {
      const next = await chatsApi.setState(r.key, body);
      setRows((all) => orderRows(all.flatMap((x) => (x.key !== r.key ? [x] : next.archived !== (filter === "archived") ? [] : [{ ...x, state: next }]))));
    });

  const firstWithCall = useMemo(() => rows.findIndex((r) => !!r.call), [rows]);
  const empty = query ? { icon: "search-outline" as const, title: t("chatEmptySearch", { q: query }), body: "" }
    : filter === "unread" ? { icon: "checkmark-done-outline" as const, title: t("chatEmptyUnread"), body: "" }
    : filter === "archived" ? { icon: "archive-outline" as const, title: t("chatEmptyArchived"), body: "" }
    : { icon: "chatbubbles-outline" as const, title: t("chatEmptyTitle"), body: t("chatEmptyBody") };
  const m = menu?.row;

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <DetailHeader title={t("tabChats")} menu onBack={() => {}} flat />
      <View style={{ paddingHorizontal: 16, paddingBottom: 10, gap: 10 }}>
        <View style={{ flexDirection: row, alignItems: "center", minHeight: 46, borderRadius: 23, borderWidth: 1, borderColor: d.border, backgroundColor: d.surface, paddingHorizontal: 14 }}>
          <Icon name="search" size={19} color={d.muted} />
          <TextInput
            testID="chat-search"
            value={search}
            onChangeText={(v) => {
              setSearch(v);
              searchLater(v);
            }}
            placeholder={t("chatSearch")}
            placeholderTextColor={d.muted}
            accessibilityLabel={t("chatSearch")}
            returnKeyType="search"
            maxLength={80}
            style={{ ...textStyle("body"), lineHeight: undefined, flex: 1, color: d.ink, paddingHorizontal: 10, paddingVertical: 8, textAlign: isRTL ? "right" : "left" }}
          />
          {search ? <RoundButton icon="close-circle" label={t("chatSearchClear")} size={36} color={d.muted} onPress={() => { setSearch(""); searchLater(""); }} /> : null}
        </View>
        <View style={{ flexDirection: row, gap: 8 }} accessibilityRole="tablist">
          {FILTERS.map((f) => {
            const on = filter === f.filter;
            return (
              <Pressable key={f.filter} testID={`chat-filter-${f.filter}`} onPress={() => setFilter(f.filter)} hitSlop={4} accessibilityRole="tab" accessibilityState={{ selected: on }}
                style={{ minHeight: 38, justifyContent: "center", borderRadius: 19, paddingHorizontal: 16, borderWidth: 1, borderColor: on ? d.teal : d.border, backgroundColor: on ? d.tealTint : d.surface }}>
                <AppText variant="label" weight={on ? "semibold" : "medium"} style={{ color: on ? d.teal : d.text2 }}>{t(f.key)}{f.filter === "archived" && archivedCount ? ` (${archivedCount})` : ""}</AppText>
              </Pressable>
            );
          })}
        </View>
        {stale && rows.length ? <AppText variant="caption" accessibilityLiveRegion="polite" style={{ color: d.warnText, textAlign: isRTL ? "right" : "left" }}>{t("chatOffline")}</AppText> : null}
      </View>
      <View style={{ flex: 1, backgroundColor: d.surface, borderTopWidth: 1, borderColor: d.border }}>
        <FlatList
          {...coachScroll.props}
          testID="chat-list"
          data={rows}
          keyExtractor={(r) => r.key}
          extraData={typing}
          initialNumToRender={10}
          windowSize={7}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }}
          onEndReached={more}
          onEndReachedThreshold={0.5}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pull} tintColor={d.teal} colors={[d.teal]} />}
          renderItem={({ item, index }) => (
            <ChatListRow ref={index ? undefined : firstRow} callRef={index === firstWithCall ? firstCall : undefined} row={item} now={now} typing={!!typing[item.key]} canCall={callingOn && !!item.call} onOpen={open} onMenu={openMenu} onCall={call} />
          )}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={d.teal} style={{ marginVertical: 14 }} /> : null}
          ListEmptyComponent={
            state === "loading" ? (
              <View accessibilityLabel={t("loading")}>
                {[62, 48, 70, 55, 66, 50, 60].map((w, i) => (
                  <View key={i} style={{ flexDirection: row, alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 13 }}>
                    <Skeleton width={52} height={52} radius={26} />
                    <View style={{ flex: 1, gap: 8, alignItems: isRTL ? "flex-end" : "flex-start" }}>
                      <Skeleton width={`${w - 20}%`} height={14} />
                      <Skeleton width={`${w}%`} height={11} />
                      <Skeleton width={`${w + 15}%`} height={11} />
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <View testID={state === "failed" ? "chat-list-failed" : "chat-list-empty"} style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 34, gap: 10 }}>
                <Icon name={state === "failed" ? "cloud-offline-outline" : empty.icon} size={44} color={d.muted} />
                <AppText variant="h4" style={{ color: d.ink, textAlign: "center" }}>{state === "failed" ? t("chatListFailed") : empty.title}</AppText>
                {state === "failed" || empty.body ? <AppText variant="body" style={{ color: d.text2, textAlign: "center" }}>{state === "failed" ? t("chatListFailedBody") : empty.body}</AppText> : null}
                {state === "failed" ? <LifecycleButton kind="primary" label={t("tryAgain")} onPress={() => { setState("loading"); return refresh(true); }} /> : null}
              </View>
            )
          }
        />
        <UndoBar bottom={14} onUndone={() => void refresh(true)} />
      </View>

      {menu && m ? (
        <LifecycleSheet visible onClose={closeMenu} error={menuError} testID="chat-row-menu">
          {menu.step === "menu" ? (
            <>
              <AppText variant="h4" weight="semibold" numberOfLines={1} style={{ color: d.ink, textAlign: isRTL ? "right" : "left" }}>{nameOf(m.other.name)}</AppText>
              {m.state.archived ? null : <SheetRow testID="row-pin" icon={m.state.pinned ? "pin" : "pin-outline"} title={t(m.state.pinned ? "chatUnpin" : "chatPin")} onPress={() => patch(m, { pinned: !m.state.pinned })} />}
              {isMuted(m.state, now)
                ? <SheetRow icon="notifications-outline" title={t("chatUnmute")} onPress={() => patch(m, { mute: "off" })} />
                : <SheetRow icon="notifications-off-outline" title={t("chatMute")} onPress={() => setMenu({ row: m, step: "mute" })} />}
              <SheetRow testID="row-archive" icon="archive-outline" title={t(m.state.archived ? "chatUnarchive" : "chatArchive")} onPress={() => patch(m, { archived: !m.state.archived })} />
              <SheetRow icon="trash-outline" danger title={t("chatRemove")} onPress={() => setMenu({ row: m, step: "remove" })} />
            </>
          ) : menu.step === "mute" ? (
            <MuteChoices onChoose={(mute) => patch(m, { mute })} />
          ) : (
            <ConfirmBody title={t("chatRemoveTitle")} lines={[t("chatRemoveBody", { name: nameOf(m.other.name) })]} confirm={t("chatRemove")} onCancel={closeMenu}
              onConfirm={() => run(async () => {
                await chatsApi.removeConversation(m.key);
                setRows((all) => all.filter((x) => x.key !== m.key));
                offerUndo(m.key, "removed");
              })} />
          )}
        </LifecycleSheet>
      ) : null}
      <CoachMarks
        active={state === "ready"}
        screen="chats"
        scroller={coachScroll.scroller}
        steps={[
          { title: t("coachChatsTitle"), description: t("coachChatsBody"), ...(rows.length ? { target: firstRow } : {}) },
          ...(callingOn && firstWithCall >= 0 ? [{ title: t("coachChatCallTitle"), description: t("coachChatCallBody"), target: firstCall }] : []),
        ]}
      />
    </View>
  );
}
