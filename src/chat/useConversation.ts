import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { chatsApi, type ChatMessage, type Conversation, type MuteChoice, type NewLocation, type PhotoFile, type ReplyQuote } from "../api/chats";
import type { ReportReason } from "../api/conversations";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";
import { cancelChatNotification } from "../services/chatPush";
import { peekChatCache, readChatCache, removeChatCache, writeChatCache } from "../store/chatCache";
import { registerActiveChat } from "../utils/chatPresence";
import { newClientId } from "./conversationModel";
import { endLiveShare, startLiveShare } from "./liveShare";
import { applyReceipt, merge, mergeNewestPage, ms, olderCursor, type LocalMessage } from "./model";

// One open conversation: loads it, keeps it in step with the server (live events, and a
// refresh every 30 seconds in case the connection dropped) and does everything the person
// can do in it. The screen only shows what this returns.

const POLL_MS = 30000;
const TYPING_SHOW_MS = 6000;
const TYPING_SEND_MS = 2500;
const PAGE = 30;

export type Failure = { status: number | null; message: string | null };
const failureOf = (err: any): Failure => ({ status: err?.response?.status ?? null, message: err?.response?.data?.message ?? null });

export function useConversation(key: string) {
  const { user } = useAuth();
  const socket = useSocket();
  const myId = user?.userId ? String(user.userId) : "";
  const cached = useRef(peekChatCache(myId, key)).current;
  const [conversation, setConversation] = useState<Conversation | null>(cached?.conversation ?? null);
  const [messages, setMessages] = useState<LocalMessage[]>(cached?.messages ?? []);
  const [hasOlder, setHasOlder] = useState(cached?.hasOlder ?? false);
  const [loaded, setLoaded] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [typing, setTyping] = useState<string | null>(null);
  const [connected, setConnected] = useState(!!socket?.connected);
  /** Where the unread messages began when the chat was opened. */
  const [unreadMark, setUnreadMark] = useState<{ id: string; count: number } | null>(null);
  /** Server time minus phone time, so a wrong phone clock doesn't bend a countdown. */
  const [clockOffset, setClockOffset] = useState(0);

  const live = useRef({ messages, conversation, hasOlder });
  live.current = { messages, conversation, hasOlder };
  const onScreen = useRef(false);
  const active = useRef(true);
  const olderBusy = useRef(false);
  const loadSeq = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingSent = useRef(0);
  const reading = useRef(false);

  const change = useCallback((fn: (list: LocalMessage[]) => LocalMessage[]) => setMessages((list) => fn(list)), []);
  const put = useCallback((m: ChatMessage) => change((list) => merge(list, [m])), [change]);

  const markRead = useCallback((upTo = ms(live.current.messages.find((m) => !m.local)?.createdAt)) => {
    if (!onScreen.current || AppState.currentState !== "active") return;
    void cancelChatNotification(key, upTo);
    if (reading.current) return;
    reading.current = true;
    chatsApi
      .read(key)
      .catch(() => {})
      .finally(() => {
        reading.current = false;
      });
  }, [key]);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    try {
      const conv = await chatsApi.get(key);
      const page = conv.access.read ? await chatsApi.messages(key, { limit: PAGE }) : null;
      if (!active.current || seq !== loadSeq.current) return;
      setClockOffset(ms(conv.serverTime) - Date.now());
      setConversation(conv);
      setFailure(null);
      if (!page) {
        setMessages([]);
        setHasOlder(false);
      } else {
        const oldest = olderCursor(live.current.messages);
        const reached = page.items.length > 0 && !!oldest && ms(page.items[0].createdAt) > Number(oldest.split("_")[0]);
        setMessages((list) => mergeNewestPage(list, page.items, page.hasMore));
        // Older pages already on screen keep their own "there is more"
        setHasOlder(reached && page.hasMore ? live.current.hasOlder : page.hasMore);
        // Read only once it is known where the unread messages begin
        const newest = ms(page.items[page.items.length - 1]?.createdAt);
        if (page.unread) {
          setUnreadMark((mark) => mark ?? (page.firstUnreadId ? { id: page.firstUnreadId, count: page.unread as number } : null));
          markRead(newest);
        } else if (onScreen.current && AppState.currentState === "active") void cancelChatNotification(key, newest);
      }
      setLoaded(true);
    } catch (err) {
      if (!active.current || seq !== loadSeq.current) return;
      const f = failureOf(err);
      setFailure(f);
      if (f.status === 403 || f.status === 404) {
        setConversation(null);
        setMessages([]);
        void removeChatCache(myId, [key]);
      }
    }
  }, [key, myId, markRead]);

  // Paint the stored copy at once, then replace it with the server's
  useEffect(() => {
    active.current = true;
    if (!cached && myId)
      readChatCache(myId, key).then((entry) => {
        if (!entry || !active.current || live.current.conversation) return;
        setConversation(entry.conversation);
        setMessages((list) => merge(entry.messages, list));
        setHasOlder(entry.hasOlder);
      });
    return () => {
      active.current = false;
      if (typingTimer.current) clearTimeout(typingTimer.current);
    };
  }, [key, myId, cached]);

  useEffect(() => {
    if (loaded && conversation?.access.read && myId) writeChatCache(myId, key, { messages, hasOlder: hasOlder || messages.length > PAGE, conversation });
  }, [loaded, conversation, messages, hasOlder, key, myId]);

  // On screen: refresh, tell the server (no notification for a chat that is being read),
  // and the same again whenever the app comes back to the front.
  useFocusEffect(
    useCallback(() => {
      onScreen.current = true;
      const view = (on: boolean) => socket?.emit("chat:view", { key, on });
      const show = () => {
        view(true);
        void load();
      };
      if (AppState.currentState === "active") show();
      const unregister = registerActiveChat(key);
      const poll = setInterval(() => AppState.currentState === "active" && void load(), POLL_MS);
      const app = AppState.addEventListener("change", (s) => (s === "active" ? show() : view(false)));
      const onConnect = () => AppState.currentState === "active" && show();
      socket?.on("connect", onConnect);
      return () => {
        onScreen.current = false;
        view(false);
        unregister();
        clearInterval(poll);
        app.remove();
        socket?.off("connect", onConnect);
      };
    }, [socket, key, load]),
  );

  useEffect(() => {
    if (!socket) return;
    setConnected(socket.connected);
    const mine = (fn: (p: any) => void) => (p: any) => {
      if (p?.key === key) fn(p);
    };
    const showTyping = (name: string | null) => {
      if (typingTimer.current) clearTimeout(typingTimer.current);
      setTyping(name);
      if (name !== null) typingTimer.current = setTimeout(() => setTyping(null), TYPING_SHOW_MS);
    };
    const cardOf = () => {
      const ctx = live.current.conversation?.context;
      return ctx?.type === "request" ? ctx.card.id : null;
    };
    const handlers: Record<string, (p: any) => void> = {
      connect: () => setConnected(true),
      disconnect: () => setConnected(false),
      "chat:message": mine((p) => {
        put(p.message);
        if (p.message.from !== "them") return;
        showTyping(null);
        markRead(ms(p.message.createdAt));
      }),
      "chat:updated": mine((p) => put(p.message)),
      "chat:hidden": mine((p) => change((list) => list.filter((m) => !p.ids.includes(m.id)))),
      "chat:receipt": mine((p) => change((list) => applyReceipt(list, p.type, p.at))),
      "chat:state": mine((p) => p.state && setConversation((c) => (c ? { ...c, state: p.state } : c))),
      "chat:cleared": mine((p) => {
        // Taken back: the messages return with the next load
        if (!p.undone) change((list) => list.filter((m) => m.local || ms(m.createdAt) > ms(p.clearedAt)));
        void load();
      }),
      "chat:context": mine(() => void load()),
      "chat:typing": mine((p) => showTyping(p.typing ? p.name || "" : null)),
      chat_location_update: (p) =>
        change((list) =>
          list.map((m) => (m.id === p?.messageId && m.location ? { ...m, location: { ...m.location, latitude: p.latitude, longitude: p.longitude, isLive: p.isLive, expiresAt: p.expiresAt ?? m.location.expiresAt } } : m)),
        ),
      // A request that changed says so with its own notification
      new_notification_received: (p) => {
        const card = cardOf();
        if (card && String(p?.data?.cardId || p?.cardId || "") === card) void load();
      },
      donor_status_changed: (p) =>
        setConversation((c) =>
          c && c.other.presence && p?.userId === c.other.userId
            ? { ...c, other: { ...c.other, presence: { online: !!p.isOnline, lastSeen: p.isOnline ? c.other.presence.lastSeen : new Date().toISOString() } } }
            : c,
        ),
    };
    for (const [event, fn] of Object.entries(handlers)) socket.on(event, fn);
    return () => {
      for (const [event, fn] of Object.entries(handlers)) socket.off(event, fn);
    };
  }, [socket, key, put, change, load, markRead]);

  // ---- older messages ------------------------------------------------------------------
  const fetchOlder = useCallback(
    async (until: string | null) => {
      const before = olderCursor(live.current.messages);
      if (olderBusy.current || !live.current.hasOlder || !before) return false;
      olderBusy.current = true;
      setLoadingOlder(true);
      try {
        const page = await chatsApi.messages(key, { before, until, limit: PAGE });
        if (!active.current) return false;
        change((list) => merge(list, page.items));
        setHasOlder(page.hasMore);
        return !until || page.items.some((m) => m.id === until);
      } catch {
        return false;
      } finally {
        olderBusy.current = false;
        if (active.current) setLoadingOlder(false);
      }
    },
    [key, change],
  );
  const loadOlder = useCallback(() => void fetchOlder(null), [fetchOlder]);
  /** Makes sure a quoted message is loaded. */
  const reach = useCallback(async (id: string) => live.current.messages.some((m) => m.id === id) || fetchOlder(id), [fetchOlder]);

  // ---- sending -------------------------------------------------------------------------
  const sayTyping = useCallback(
    (on: boolean) => {
      const now = Date.now();
      if (!socket || (on ? now - typingSent.current < TYPING_SEND_MS : !typingSent.current)) return;
      typingSent.current = on ? now : 0;
      socket.emit("chat:typing", { key, typing: on });
    },
    [socket, key],
  );

  const deliver = useCallback(
    async (m: LocalMessage) => {
      const patch = (over: Partial<LocalMessage>) => change((list) => list.map((x) => (x.local && x.clientId === m.clientId ? { ...x, ...over } : x)));
      const clientId = m.clientId as string;
      const replyTo = m.replyTo?.id ?? null;
      patch({ local: "sending", progress: m.file ? 0 : undefined });
      try {
        const location: NewLocation | undefined = m.location
          ? { latitude: m.location.latitude, longitude: m.location.longitude, label: m.location.label, ...(m.live ? { isLive: true, durationMinutes: m.live.minutes } : {}) }
          : undefined;
        const sent = m.file
          ? await chatsApi.sendPhoto(key, { clientId, text: m.text, replyTo }, m.file, (progress) => patch({ progress }))
          : await chatsApi.send(key, { clientId, replyTo, ...(location ? { location } : { text: m.text }) });
        put(sent);
        if (sent.location?.isLive) void startLiveShare({ key, messageId: sent.id, until: ms(sent.location.expiresAt) });
        return null;
      } catch (err) {
        patch({ local: "failed" });
        const f = failureOf(err);
        // Refused, not lost: what is allowed here has changed
        if (f.status === 403 || f.status === 409) void load();
        return f;
      }
    },
    [key, change, put, load],
  );

  const quote = (m: LocalMessage | null | undefined): ReplyQuote | null =>
    m ? { id: m.id, senderId: m.senderId, senderName: m.senderName, side: null, type: m.type, text: m.text } : null;

  const send = useCallback(
    (body: { text?: string; file?: PhotoFile; location?: NewLocation; replyTo?: LocalMessage | null }) => {
      const clientId = newClientId();
      const { location: at } = body;
      const m: LocalMessage = {
        id: `local-${clientId}`,
        key,
        clientId,
        senderId: myId,
        senderName: live.current.conversation?.me.name ?? "",
        senderRole: null,
        from: "me",
        type: body.file ? "image" : at ? "location" : "text",
        text: body.text?.trim() ?? "",
        image: body.file ? { width: body.file.width ?? null, height: body.file.height ?? null, path: "" } : null,
        location: at
          ? { latitude: at.latitude, longitude: at.longitude, label: at.label ?? "", isLive: !!at.isLive, expiresAt: at.isLive ? new Date(Date.now() + (at.durationMinutes ?? 0) * 60000).toISOString() : null }
          : null,
        replyTo: quote(body.replyTo),
        reactions: [],
        // After everything on screen, even when the phone's clock is behind
        createdAt: new Date(Math.max(Date.now() + clockOffset, ms(live.current.messages[0]?.createdAt) + 1)).toISOString(),
        deliveredAt: null,
        readAt: null,
        editedAt: null,
        local: "sending",
        ...(body.file ? { file: body.file } : {}),
        ...(at?.isLive ? { live: { minutes: at.durationMinutes ?? 15 } } : {}),
      };
      change((list) => merge(list, [m]));
      setUnreadMark(null);
      sayTyping(false);
      return deliver(m);
    },
    [key, myId, clockOffset, change, deliver, sayTyping],
  );

  const actions = useMemo(
    () => ({
      send,
      retry: (m: LocalMessage) => deliver(m),
      discard: (m: LocalMessage) => change((list) => list.filter((x) => x.id !== m.id)),
      edit: (m: LocalMessage, text: string) => chatsApi.edit(key, m.id, text).then(put),
      deleteForEveryone: async (m: LocalMessage) => {
        endLiveShare(m.id);
        put(await chatsApi.deleteForEveryone(key, m.id));
      },
      deleteForMe: async (m: LocalMessage) => {
        await chatsApi.deleteForMe(key, m.id);
        change((list) => list.filter((x) => x.id !== m.id));
      },
      /** Shows at once; a refusal puts the old reactions back. */
      react: async (m: LocalMessage, emoji: string | null) => {
        const name = live.current.conversation?.me.name ?? "";
        const set = (reactions: ChatMessage["reactions"]) => change((list) => list.map((x) => (x.id === m.id ? { ...x, reactions } : x)));
        set([...m.reactions.filter((r) => r.userId !== myId), ...(emoji ? [{ userId: myId, emoji, name }] : [])]);
        try {
          put(await chatsApi.react(key, m.id, emoji));
        } catch (err) {
          set(m.reactions);
          throw err;
        }
      },
      stopLive: async (id: string) => {
        endLiveShare(id);
        put(await chatsApi.stopLive(key, id));
      },
      mute: async (mute: MuteChoice) => {
        const state = await chatsApi.setState(key, { mute });
        setConversation((c) => (c ? { ...c, state } : c));
      },
      clear: async () => {
        await chatsApi.clear(key);
        change((list) => list.filter((m) => m.local));
        setHasOlder(false);
        setUnreadMark(null);
      },
      undoClear: async () => {
        await chatsApi.undoClear(key);
        await load();
      },
      remove: async () => {
        await chatsApi.removeConversation(key);
        void removeChatCache(myId, [key]);
      },
      setBlocked: async (on: boolean) => {
        await (on ? chatsApi.block(key) : chatsApi.unblock(key));
        await load();
      },
      report: (messageId: string | null, reason: ReportReason, note: string) => chatsApi.report(key, { messageId, reason, note }).then(() => {}),
    }),
    [key, myId, send, deliver, change, put, load],
  );

  return { conversation, messages, hasOlder, loaded, loadingOlder, failure, typing, connected, unreadMark, clockOffset, reload: load, loadOlder, reach, sayTyping, actions };
}
