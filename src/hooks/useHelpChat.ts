import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { apiError } from "../api/client";
import { supportApi, type SupportMessage } from "../api/support";
import { newClientId } from "../chat/conversationModel";
import { fromServer, mark, sending, stored } from "../chat/helpChat";
import { applyReceipt, merge, mergeNewestPage, type LocalMessage } from "../chat/model";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";

const TYPING_SHOW_MS = 6000;
const TYPING_SEND_MS = 2500;

/**
 * The person's conversation with the support team: loaded when it opens, live while it is open,
 * and loaded again whenever the connection or the app comes back. Help Center holds it, so a
 * message that wasn't sent is still there after going back and opening the chat again.
 */
export function useHelpChat(open: boolean) {
  const { user } = useAuth();
  const socket = useSocket();
  const myId = user?.userId ? String(user.userId) : "me";
  const [messages, setMessages] = useState<LocalMessage[]>([]);
  const [resolved, setResolved] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [typing, setTyping] = useState<string | null>(null);
  const [connected, setConnected] = useState(!!socket?.connected);
  const seq = useRef(0);
  const loading = useRef(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingSent = useRef(0);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    loading.current = true;
    setFailed(false);
    try {
      const { data } = await supportApi.getMyThread();
      if (mine !== seq.current) return;
      setMessages((list) => mergeNewestPage(list, data.messages.map((m) => fromServer(m, myId)), false));
      setResolved(!!data.resolved);
      setLoaded(true);
    } catch {
      if (mine === seq.current) setFailed(true);
    } finally {
      if (mine === seq.current) loading.current = false;
    }
  }, [myId]);

  useEffect(() => {
    if (!open) return;
    void load();
    const showTyping = (name: string | null) => {
      if (typingTimer.current) clearTimeout(typingTimer.current);
      setTyping(name);
      if (name !== null) typingTimer.current = setTimeout(() => setTyping(null), TYPING_SHOW_MS);
    };
    const handlers: Record<string, (p: any) => void> = {
      connect: () => {
        setConnected(true);
        void load();
      },
      disconnect: () => {
        setConnected(false);
        showTyping(null);
      },
      support_message: (m: SupportMessage) => {
        showTyping(null);
        setResolved(false);
        setMessages((list) => merge(list, [fromServer(m, myId)]));
      },
      support_resolved: () => setResolved(true),
      support_read: (p) => setMessages((list) => applyReceipt(list, "read", p.at)),
      support_typing: (p) => showTyping(p?.isTyping ? p.agent || "" : null),
    };
    setConnected(!!socket?.connected);
    for (const [event, fn] of Object.entries(handlers)) socket?.on(event, fn);
    const app = AppState.addEventListener("change", (s) => {
      if (s === "active") void load();
    });
    return () => {
      for (const [event, fn] of Object.entries(handlers)) socket?.off(event, fn);
      app.remove();
      showTyping(null);
    };
  }, [open, socket, myId, load]);

  const sayTyping = useCallback((on: boolean) => {
    const now = Date.now();
    if (!socket || (on ? now - typingSent.current < TYPING_SEND_MS : !typingSent.current)) return;
    typingSent.current = on ? now : 0;
    socket.emit("support:user_typing", { isTyping: on });
  }, [socket]);

  /** Resolves with the server's reason when it refused the message, else null. */
  const deliver = useCallback(async (text: string, clientId: string): Promise<string | null> => {
    setMessages((list) => mark(list, clientId, "sending"));
    try {
      const { data } = await supportApi.sendMessage(text, clientId);
      setMessages((list) => stored(list, clientId, fromServer(data.message, myId)));
      setResolved(false);
      // An answer still on its way was written before this message
      if (loading.current) void load();
      return null;
    } catch (err: any) {
      setMessages((list) => mark(list, clientId, "failed"));
      const status = err?.response?.status;
      return status && status < 500 ? apiError(err).message : null;
    }
  }, [myId, load]);

  const send = useCallback((text: string) => {
    const clientId = newClientId();
    setMessages((list) => merge(list, [sending(text, clientId, myId, list, Date.now())]));
    sayTyping(false);
    return deliver(text, clientId);
  }, [myId, deliver, sayTyping]);
  const retry = useCallback((m: LocalMessage) => deliver(m.text, m.clientId as string), [deliver]);

  return { messages, resolved, loaded, failed, typing, connected, load, send, retry, sayTyping };
}
