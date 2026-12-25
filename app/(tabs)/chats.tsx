import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  FlatList,
  RefreshControl,
  Pressable,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { useFocusRefresh } from "../../src/hooks/useFocusRefresh";
import { useAppTheme } from "../../src/theme/ThemeContext";
import { typography, radii } from "../../src/theme/tokens";
import Card from "../../src/components/Card";
import AppHeader from "../../src/components/AppHeader";
import { DetailHeader } from "@/components/DesignKit";
import Skeleton from "../../src/components/Skeleton";
import { chatApi } from "../../src/api/chat";
import { apiError } from "../../src/api/client";
import { useSocket } from "../../src/context/SocketContext";
import { useAuth } from "../../src/context/AuthContext";
import { useFeatureFlag } from "../../src/context/FeatureFlagContext";
import { useLanguage } from "../../src/context/LanguageContext";
import { useAlert } from "../../src/context/AlertContext";
import { startVoiceCall } from "../../src/utils/callActions";
import { textStyle, textScale, sansWeight } from "../../src/theme/typography";
import Icon from "../../src/components/Icon";
import CoachMarks from "../../src/components/CoachMarks";
import { useCoachScroll } from "../../src/hooks/useCoachScroll";
import UserAvatar from "../../src/components/UserAvatar";
import { isActiveChat } from "../../src/utils/chatPresence";
import { serverStylePreview } from "../../src/utils/chatPreview";
import ServiceConversations from "../../src/components/chat/ServiceConversations";
import {
  CONVERSATION_PAGE_SIZE,
  appendConversationPage,
  mergeConversationFirstPage,
} from "../../src/utils/chatPagination";

// The server writes previews like "📷 Photo" / "📍 Location". Show the same words with a real vector
// icon instead of the emoji, so every screen uses one icon family.
const PREVIEW_ICONS: Array<
  [string, React.ComponentProps<typeof Icon>["name"]]
> = [
  ["📷", "image-outline"],
  ["📍", "location-outline"],
  ["🚫", "ban-outline"],
];
function PreviewLine({
  text,
  color,
  bold,
  rowDir,
  isRTL,
}: {
  text: string;
  color: string;
  bold: boolean;
  rowDir: "row" | "row-reverse";
  isRTL: boolean;
}) {
  // const { theme } = useTheme();
  let icon: React.ComponentProps<typeof Icon>["name"] | null = null;
  let body = text;
  for (const [emoji, name] of PREVIEW_ICONS) {
    if (body.startsWith(emoji)) {
      icon = name;
      body = body.slice(emoji.length).replace(/^\uFE0F?\s*/, "");
      break;
    }
  }
  return (
    <View style={{ flex: 1, flexDirection: rowDir, alignItems: "center" }}>
      {icon && (
        <Icon
          name={icon}
          size={14}
          color={color}
          style={isRTL ? { marginLeft: 4 } : { marginRight: 4 }}
        />
      )}
      <Text
        numberOfLines={1}
        ellipsizeMode="tail"
        style={{
          flexShrink: 1,
          color,
          ...textScale("label"),
          fontFamily: bold ? sansWeight("bold") : sansWeight("regular"),
        }}
      >
        {body}
      </Text>
    </View>
  );
}

type Conversation = {
  requestId: string;
  otherUserId: string;
  otherName: string;
  // The other participant's profile photo (canonical User.profilePicture).
  otherProfilePicture?: string;
  status: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
  // Present when the server includes last-message status (own-message ticks).
  lastMessageSenderId?: string;
  lastMessageIsRead?: boolean;
  lastMessageDeliveredAt?: string;
};

const READ_TICK_COLOR = "#53C7FF";
// How long a "typing…" label survives without a fresh typing event or an
// explicit stop — covers a dropped stop_typing / lost connection.
const TYPING_TIMEOUT_MS = 4000;
const SKELETON_ROWS = 9;

// "10:45 AM" today, "Yesterday", otherwise DD/MM/YYYY — same convention the
// thread's day dividers use.
const formatListTime = (iso: string, yesterdayLabel: string) => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const day = 24 * 60 * 60 * 1000;
  if (d.getTime() >= startOfToday) {
    let h = d.getHours();
    const m = String(d.getMinutes()).padStart(2, "0");
    const suffix = h >= 12 ? "PM" : "AM";
    h = h % 12 || 12;
    return `${h}:${m} ${suffix}`;
  }
  if (d.getTime() >= startOfToday - day) return yesterdayLabel;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
};

// Mirrors the shape of a loaded chat row (avatar + name/preview + timestamp)
// so the loading state previews the real layout instead of a generic
// spinner — same pattern as RequestCardSkeleton on the Requests tab.
const ChatRowSkeleton = () => (
  <Card
    style={{
      marginBottom: 8,
      paddingVertical: 12,
      flexDirection: "row",
      alignItems: "center",
    }}
  >
    <Skeleton
      width={48}
      height={48}
      radius={radii.pill}
      style={{ marginRight: 12 }}
    />
    <View style={{ flex: 1 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          marginBottom: 8,
        }}
      >
        <Skeleton width="42%" height={14} />
        <Skeleton width={36} height={10} />
      </View>
      <Skeleton width="72%" height={12} />
    </View>
  </Card>
);

// The "Chats" tab was completely missing before — chat was only reachable
// from a single request's detail screen, with no way to see every
// conversation (as donor or as seeker) in one place. Backend's
// GET /chat/conversations already existed and did the hard part (merging
// both roles, last message, unread count) — this screen just renders it.
export default function Chats() {
  const firstChatCoachRef = useRef<View>(null);
  const callCoachRef = useRef<View>(null);
  const coachScroll = useCoachScroll();
  const { theme } = useAppTheme();
  const { t, isRTL } = useLanguage();
  const rowDir = isRTL ? "row-reverse" : "row";
  const alert = useAlert();
  const router = useRouter();
  const socket = useSocket();
  const { user } = useAuth();
  const callingEnabled = useFeatureFlag("voice_calling");
  const [items, setItems] = useState<Conversation[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [serviceRefresh, setServiceRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // Pagination: the server returns 10 conversations per page. Cursor / hasMore live in refs so
  // concurrent scroll events read the latest value; `loadingMore` only drives the footer loader.
  const [loadingMore, setLoadingMore] = useState(false);
  const cursorRef = useRef<string | null>(null);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const itemsRef = useRef<Conversation[]>([]);
  // otherUserId -> currently typing to me. Cleared on stop_typing, when that
  // person's message arrives, or after TYPING_TIMEOUT_MS of silence.
  const [typingUsers, setTypingUsers] = useState<Record<string, boolean>>({});
  const typingTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>(
    {},
  );
  itemsRef.current = items;

  const load = useCallback(
    async (
      { fresh }: { fresh: boolean } = { fresh: false },
    ): Promise<boolean> => {
      try {
        const res = await chatApi.getConversationsPage({
          limit: CONVERSATION_PAGE_SIZE,
          fresh,
        });
        const page: Conversation[] = res.data.conversations ?? [];
        const pg = res.data.pagination ?? {};
        const pageHasMore = !!pg.hasMore;
        // Pull-to-refresh starts over from page 1; a focus / socket reload keeps the pages the
        // user already scrolled through below the fresh first page.
        const merged = mergeConversationFirstPage(
          itemsRef.current,
          page,
          pageHasMore,
          fresh,
        );
        if (!merged.keptTail) {
          cursorRef.current = pg.nextCursor ?? null;
          hasMoreRef.current = pageHasMore;
        }
        itemsRef.current = merged.items;
        setItems(merged.items);
        return true;
      } catch {
        // Not authenticated yet, or no conversations — empty state covers it.
        return false;
      }
    },
    [],
  );

  // Next page of 10 when the list nears its end. Never runs twice at once, and a response that
  // lands after a refresh replaced the list is de-duplicated by otherUserId.
  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current || !hasMoreRef.current || !cursorRef.current)
      return;
    const startedWith = cursorRef.current;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    try {
      const res = await chatApi.getConversationsPage({
        limit: CONVERSATION_PAGE_SIZE,
        cursor: startedWith,
      });
      const page: Conversation[] = res.data.conversations ?? [];
      const pg = res.data.pagination ?? {};
      const next = appendConversationPage(itemsRef.current, page);
      itemsRef.current = next;
      setItems(next);
      // Only advance the cursor if nothing else moved it meanwhile (e.g. a refresh).
      if (cursorRef.current === startedWith) {
        cursorRef.current = pg.nextCursor ?? null;
        hasMoreRef.current = !!pg.hasMore;
      }
    } catch {
      // Leave the cursor so the next scroll retries.
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, []);

  // Loads never overlap, regaining focus reloads only when it can matter (last good load
  // older than 10 s, or any mutation / chat socket event since - e.g. coming back from a
  // thread that just marked itself read), pull-to-refresh always hits the network.
  const { refresh, ensure } = useFocusRefresh(load);
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  // First load for this mount (shares the load the first focus starts - never a duplicate).
  useEffect(() => {
    ensure().finally(() => setLoading(false));
  }, [ensure]);

  // This tab can sit mounted-but-backgrounded the whole time (React
  // Navigation keeps tab screens alive), so the initial mount-only load()
  // above isn't enough on its own: coming back from a chat thread (which
  // just called markThreadRead) needs a refetch to clear that thread's bold
  // state, and it wasn't getting one until the user did a manual
  // pull-to-refresh. useFocusRefresh (same pattern as requests.tsx/
  // profile.tsx) refetches when this tab regains focus and anything could have
  // changed, so the read/unread state is current the moment it's visible.

  // A new message on any thread should bump that conversation to the top and
  // update its preview/unread state immediately, without waiting for a
  // manual reload — simplest correct approach is to just refetch the
  // (already cheap) list. chatController.js's sendMessage emits
  // "chat_message" (see also app/chat/[requestId].tsx, which listens for the
  // same event) — this was previously listening for "new_message", an event
  // the backend never emits, so a new chat message never refreshed this tab
  // in real time. "chat_deleted" (the other side deleting "for everyone")
  // needs the same refresh so a wiped conversation disappears here too.
  useEffect(() => {
    if (!socket) return;
    // Coalesce bursts of events (several messages / notifications in a row)
    // into one list reload instead of one request per event.
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onMessage = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        refreshRef.current();
      }, 400);
    };
    // Message ids already applied locally (a reconnect can redeliver an event;
    // counting it twice would inflate the unread badge until the refetch).
    const applied = new Set<string>();
    // "chat_message" is only ever delivered to the RECIPIENT, so every one of
    // these is an incoming message. Apply it to the list immediately — latest
    // message + time, conversation moved to the top, unread + 1 — then let the
    // debounced reload above reconcile with the server's authoritative rows
    // (it also picks up a brand-new conversation this list doesn't have yet).
    const onChatMessage = (payload: { requestId?: string; message?: any }) => {
      const msg = payload?.message;
      if (
        msg?._id &&
        !applied.has(String(msg._id)) &&
        !msg.deletedForEveryone
      ) {
        applied.add(String(msg._id));
        if (applied.size > 200)
          applied.delete(applied.values().next().value as string);
        const otherId = String(msg.senderId ?? "");
        // If that thread is open on screen the message is read on arrival
        // (existing read-receipt flow), so it must not count as unread.
        const viewing = isActiveChat({
          requestId: payload.requestId,
          otherUserId: otherId,
        });
        setItems((prev) => {
          const i = prev.findIndex((c) => String(c.otherUserId) === otherId);
          if (i === -1) return prev;
          const row = prev[i];
          const updated: Conversation = {
            ...row,
            lastMessage: serverStylePreview(msg),
            lastMessageAt: msg.createdAt || new Date().toISOString(),
            lastMessageSenderId: otherId,
            lastMessageIsRead: false,
            lastMessageDeliveredAt: undefined,
            unreadCount: viewing ? row.unreadCount : (row.unreadCount || 0) + 1,
          };
          return [updated, ...prev.slice(0, i), ...prev.slice(i + 1)];
        });
      }
      onMessage();
    };
    socket.on("chat_message", onChatMessage);
    socket.on("new_notification_received", onMessage);
    socket.on("chat_deleted", onMessage);
    socket.on("chat_message_deleted", onMessage);
    return () => {
      if (timer) clearTimeout(timer);
      socket.off("chat_message", onChatMessage);
      socket.off("new_notification_received", onMessage);
      socket.off("chat_deleted", onMessage);
      socket.off("chat_message_deleted", onMessage);
    };
  }, [socket]);

  useEffect(() => {
    if (!socket) return;
    const clearTyping = (uid: string) => {
      const timer = typingTimers.current[uid];
      if (timer) clearTimeout(timer);
      delete typingTimers.current[uid];
      setTypingUsers((prev) => {
        if (!prev[uid]) return prev;
        const next = { ...prev };
        delete next[uid];
        return next;
      });
    };
    const onTyping = (payload: { fromUserId?: string; isTyping?: boolean }) => {
      const uid = payload?.fromUserId ? String(payload.fromUserId) : "";
      if (!uid) return;
      if (!payload.isTyping) return clearTyping(uid);
      setTypingUsers((prev) => (prev[uid] ? prev : { ...prev, [uid]: true }));
      if (typingTimers.current[uid]) clearTimeout(typingTimers.current[uid]);
      typingTimers.current[uid] = setTimeout(
        () => clearTyping(uid),
        TYPING_TIMEOUT_MS,
      );
    };
    // Someone who just sent a message is, by definition, no longer typing it.
    const onIncoming = (payload: { message?: { senderId?: string } }) => {
      const uid = payload?.message?.senderId
        ? String(payload.message.senderId)
        : "";
      if (uid) clearTyping(uid);
    };
    socket.on("user_typing", onTyping);
    socket.on("chat_message", onIncoming);
    return () => {
      socket.off("user_typing", onTyping);
      socket.off("chat_message", onIncoming);
      Object.values(typingTimers.current).forEach(clearTimeout);
      typingTimers.current = {};
    };
  }, [socket]);

  const onRefresh = async () => {
    setRefreshing(true);
    setServiceRefresh((n) => n + 1);
    try {
      await refresh(true);
    } finally {
      setRefreshing(false);
    }
  };

  // REQUIREMENT 2: call a conversation's other person directly from this
  // list, without first opening the thread — same call:invite + navigate
  // flow the chat screen's own call button already uses (see
  // src/utils/callActions.ts, factored out so both call sites stay in sync).
  const callConversation = (c: Conversation) => {
    if (!socket) return;
    startVoiceCall(socket, router, {
      requestId: c.requestId,
      toUserId: c.otherUserId,
      toUserName: c.otherName,
      fromName: user?.name,
    });
  };

  // Professional pop-up confirmation (themed AppModal via useAlert — never
  // the OS Alert) instead of a bare swipe-to-delete, since "for me" vs "for
  // everyone" both need an explicit, unambiguous choice.
  const confirmDelete = (item: Conversation) => {
    alert(t("deleteChatTitle"), t("deleteChatMessage"), [
      {
        text: t("deleteForMeLabel"),
        onPress: () => performDelete(item, false),
      },
      {
        text: t("deleteForEveryoneLabel"),
        style: "destructive",
        onPress: () => performDelete(item, true),
      },
      { text: t("cancelLabel"), style: "cancel" },
    ]);
  };

  const performDelete = async (item: Conversation, forEveryone: boolean) => {
    setDeletingId(item.otherUserId);
    // Optimistic — the row disappears immediately; a failed request re-adds
    // it on the next load() rather than leaving a stale row visible.
    setItems((prev) => prev.filter((c) => c.otherUserId !== item.otherUserId));
    try {
      await chatApi.deleteConversation(item.otherUserId, forEveryone);
    } catch (err: any) {
      alert(t("couldntDeleteChat"), apiError(err).message);
      refresh(true);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* <AppHeader title={t("tabChats")} /> */}
      <DetailHeader
        title={t("tabChats")}
        menu={true}
        // onBack={goBack}
        // right={headerRight}
      />
      {/* <Text
        style={[
          typography.h1,
          {
            color: theme.textPrimary,
            paddingHorizontal: 16,
            paddingTop: 6,
            fontSize: 30,
            lineHeight: 38,
          },
        ]}
      >
        {t("tabChats")}
      </Text> */}
      <FlatList
        {...coachScroll.props}
        data={loading ? [] : items}
        keyExtractor={(c) => c.requestId}
        initialNumToRender={12}
        windowSize={7}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: 32,
          flexGrow: 1,
        }}
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={<ServiceConversations refreshKey={serviceRefresh} />}
        ListFooterComponent={
          loadingMore ? (
            <View
              style={{ paddingVertical: 12, alignItems: "center" }}
              accessibilityLabel={t("chatLoadingMoreChats")}
            >
              <ActivityIndicator size="small" color={theme.primary} />
            </View>
          ) : null
        }
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          loading ? (
            <View accessibilityLabel={t("chatLoadingChats")}>
              {Array.from({ length: SKELETON_ROWS }).map((_, i) => (
                <ChatRowSkeleton key={i} />
              ))}
            </View>
          ) : (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                paddingTop: 40,
              }}
            >
              <View
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 36,
                  backgroundColor: theme.surfaceAlt,
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 16,
                }}
              >
                <Icon name="chatbubbles-outline" size={32} tone="secondary" />
              </View>
              <Text
                style={[
                  typography.bodyBold,
                  { color: theme.textPrimary, marginBottom: 6 },
                ]}
              >
                {t("noConversationsYet")}
              </Text>
              <Text
                style={{
                  color: theme.textSecondary,
                  textAlign: "center",
                  maxWidth: 260,
                }}
              >
                {t("noConversationsYetDesc")}
              </Text>
            </View>
          )
        }
        renderItem={({ item: c, index }) => {
          const unread = c.unreadCount > 0;
          const isTyping = !!typingUsers[String(c.otherUserId)];
          const mineLast =
            !!user?.userId && c.lastMessageSenderId === String(user.userId);
          const tickStatus = c.lastMessageIsRead
            ? "read"
            : c.lastMessageDeliveredAt
              ? "delivered"
              : "sent";
          return (
            <Pressable
              ref={index ? undefined : firstChatCoachRef}
              onPress={() =>
                router.push({
                  pathname: "/chat/[requestId]",
                  params: {
                    requestId: c.requestId,
                    peerName: c.otherName,
                    peerPhoto: c.otherProfilePicture ?? "",
                  },
                })
              }
              onLongPress={() => confirmDelete(c)}
              delayLongPress={400}
            >
              <Card
                style={{
                  marginBottom: 8,
                  paddingVertical: 12,
                  flexDirection: rowDir,
                  alignItems: "center",
                  opacity: deletingId === c.otherUserId ? 0.5 : 1,
                }}
              >
                <UserAvatar
                  uri={c.otherProfilePicture}
                  name={c.otherName}
                  size={48}
                  fontSize={20}
                  backgroundColor={theme.secondary}
                  textColor="#fff"
                  style={isRTL ? { marginLeft: 12 } : { marginRight: 12 }}
                />
                <View
                  style={{
                    flex: 1,
                    minWidth: 0,
                    ...(isRTL ? { marginLeft: 8 } : { marginRight: 8 }),
                  }}
                >
                  <View
                    style={{
                      flexDirection: rowDir,
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <Text
                      numberOfLines={1}
                      ellipsizeMode="tail"
                      style={[
                        typography.bodyBold,
                        {
                          flex: 1,
                          color: theme.textPrimary,
                          fontFamily: unread
                            ? sansWeight("bold")
                            : sansWeight("semibold"),
                        },
                      ]}
                    >
                      {c.otherName}
                    </Text>
                    {!!c.lastMessageAt && (
                      <Text
                        style={{
                          color: unread ? theme.primary : theme.textSecondary,
                          ...textScale("bodySmall"),
                          ...(isRTL ? { marginRight: 8 } : { marginLeft: 8 }),
                          flexShrink: 0,
                          fontFamily: unread
                            ? sansWeight("bold")
                            : sansWeight("regular"),
                        }}
                      >
                        {formatListTime(c.lastMessageAt, t("chatYesterday"))}
                      </Text>
                    )}
                  </View>
                  <View
                    style={{
                      flexDirection: rowDir,
                      alignItems: "center",
                      marginTop: 3,
                    }}
                  >
                    {!isTyping && mineLast && (
                      <Icon
                        name={
                          tickStatus === "sent" ? "checkmark" : "checkmark-done"
                        }
                        size={15}
                        color={
                          tickStatus === "read"
                            ? READ_TICK_COLOR
                            : theme.textSecondary
                        }
                        style={isRTL ? { marginLeft: 4 } : { marginRight: 4 }}
                      />
                    )}
                    {isTyping ? (
                      <Text
                        numberOfLines={1}
                        style={{
                          flex: 1,
                          color: theme.primary,
                          ...textStyle("label", "bold"),
                          fontStyle: "italic",
                        }}
                      >
                        {t("chatTypingLabel")}
                      </Text>
                    ) : (
                      <PreviewLine
                        text={c.lastMessage || t("sayHello")}
                        color={unread ? theme.textPrimary : theme.textSecondary}
                        bold={unread}
                        rowDir={rowDir}
                        isRTL={isRTL}
                      />
                    )}
                    {unread && (
                      <View
                        style={{
                          minWidth: 20,
                          height: 20,
                          borderRadius: 10,
                          paddingHorizontal: 5,
                          ...(isRTL ? { marginRight: 8 } : { marginLeft: 8 }),
                          backgroundColor: theme.accent,
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <Text
                          style={{
                            color: "#fff",
                            ...textStyle("bodySmall", "bold"),
                          }}
                        >
                          {c.unreadCount > 99 ? "99+" : c.unreadCount}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
                <View
                  ref={index ? undefined : callCoachRef}
                  collapsable={false}
                  style={{
                    width: 40,
                    alignItems: "center",
                    flexShrink: 0,
                    display: callingEnabled ? "flex" : "none",
                  }}
                >
                  <Pressable
                    onPress={() => callConversation(c)}
                    hitSlop={10}
                    accessibilityLabel={t("startVoiceCallAccessibilityLabel")}
                    style={{
                      padding: 6,
                      borderRadius: 999,
                      backgroundColor: theme.primary + "1A",
                    }}
                  >
                    <Icon name="call" size={16} tone="active" />
                  </Pressable>
                </View>
                <Pressable
                  onPress={() => confirmDelete(c)}
                  hitSlop={10}
                  accessibilityLabel={t("deleteChatAccessibilityLabel")}
                  style={{
                    width: 32,
                    alignItems: "center",
                    padding: 4,
                    flexShrink: 0,
                  }}
                >
                  <Icon name="trash-outline" size="small" tone="secondary" />
                </Pressable>
              </Card>
            </Pressable>
          );
        }}
      />
      <CoachMarks
        active={!loading}
        screen="chats"
        scroller={coachScroll.scroller}
        steps={[
          { title: t("coachChatsTitle"), description: t("coachChatsBody"), ...(items.length ? { target: firstChatCoachRef } : {}) },
          ...(callingEnabled ? [{ title: t("coachChatCallTitle"), description: t("coachChatCallBody"), target: callCoachRef }] : []),
        ]}
      />
    </View>
  );
}
