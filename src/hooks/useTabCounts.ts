import { useCallback, useEffect, useRef, useState } from "react";
import { chatsApi } from "../api/chats";
import { fetchRequestBadge } from "../api/requests";
import { useRole } from "../context/RoleContext";
import { useSocket } from "../context/SocketContext";
import { keepChatNotifications, shownChatNotifications } from "../services/chatPush";

// Counts shown on the bottom tab bar (redesign shared chrome): the Requests
// tab carries the number of requests that need attention, and the Chats tab
// the number of unread messages. Both come from endpoints the screens already
// use, and refresh whenever the tab changes or a relevant socket event fires.
//
//   donor  -> requests waiting for the donor's reply
//   seeker -> active requests (a campaign counts once)
export function useTabCounts(refreshKey: unknown) {
  const { role } = useRole();
  const socket = useSocket();
  const [requests, setRequests] = useState(0);
  const [chats, setChats] = useState(0);
  const load = useCallback(async () => {
    // The two counts are independent, so fetch them at the same time instead
    // of one after the other (halves the wait on every tab switch).
    const loadRequests = async () => {
      try {
        setRequests(await fetchRequestBadge(role === "seeker" ? "seeker" : "donor"));
      } catch {
        // Keep the last known count: a dropped connection is not "nothing to do".
      }
    };
    const loadChats = async () => {
      try {
        const shown = await shownChatNotifications();
        const { unreadMessages, unreadKeys } = await chatsApi.summary();
        setChats(unreadMessages);
        // Chats read on another device leave the notification area too
        void keepChatNotifications(shown, unreadKeys);
      } catch {
        // Keep the last known count (see above).
      }
    };
    await Promise.all([loadRequests(), loadChats()]);
  }, [role]);

  // Every tab switch, role change and (debounced) socket event asks for a
  // refresh. Previously each ask fired its own pair of requests, so quickly
  // hopping between tabs launched overlapping calls whose responses could land
  // out of order (an older answer overwriting a newer one). Now only one load
  // runs at a time; asks that arrive meanwhile collapse into a single follow-up
  // load that uses the latest `load` (i.e. the latest role).
  const loadRef = useRef(load);
  loadRef.current = load;
  const running = useRef(false);
  const rerun = useRef(false);
  const refreshCounts = useCallback(async () => {
    if (running.current) {
      rerun.current = true;
      return;
    }
    running.current = true;
    try {
      do {
        rerun.current = false;
        await loadRef.current();
      } while (rerun.current);
    } finally {
      running.current = false;
    }
  }, []);

  // Socket events can arrive in bursts (a few chat messages, read receipts and
  // a status update within a second). Every one used to trigger two full API
  // calls from every online user; coalesce a burst into a single refresh.
  const socketRefreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleLoad = useCallback(() => {
    if (socketRefreshTimer.current) clearTimeout(socketRefreshTimer.current);
    socketRefreshTimer.current = setTimeout(() => {
      socketRefreshTimer.current = null;
      refreshCounts();
    }, 1000);
  }, [refreshCounts]);

  useEffect(
    () => () => {
      if (socketRefreshTimer.current) clearTimeout(socketRefreshTimer.current);
    },
    []
  );

  useEffect(() => {
    refreshCounts();
  }, [load, refreshKey, refreshCounts]);

  useEffect(() => {
    if (!socket) return;
    const events = [
      "new_notification_received",
      "chat:message",
      "chat:state",
      "chat:cleared",
      "chat:context",
    ];
    events.forEach((e) => socket.on(e, scheduleLoad));
    return () => {
      events.forEach((e) => socket.off(e, scheduleLoad));
    };
  }, [socket, scheduleLoad]);

  return { requests, chats };
}
