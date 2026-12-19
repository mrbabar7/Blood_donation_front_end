import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";
import { donorApi } from "../api/donor";
import { useAuth } from "./AuthContext";
import { useSocket } from "./SocketContext";
import { useAppDispatch, useAppSelector, useAppStore } from "../store";
import { NOTIFICATION_PAGE_SIZE } from "../utils/notificationsPaging";
import {
  AppNotification,
  notificationReceived,
  notificationRemoved,
  notificationsRemovedMany,
  notificationsRestored,
  notificationsCleared,
  notificationsLoaded,
  notificationsMoreStarted,
  notificationsMoreLoaded,
  notificationsMoreFailed,
  notificationsAllMarkedRead,
  notificationsAllDeleted,
  notificationsLoadStarted,
  notificationsLoadFailed,
  selectNotificationsStatus,
  selectNotificationsPaging,
  notificationsMarkedRead,
  notificationsReadForRequest,
  selectNotifications,
  selectUnreadCount,
  matchesRequest,
} from "../store/notificationsSlice";

export type { AppNotification };

type NotificationActions = {
  // `reset` (pull-to-refresh) starts over from the newest page; a plain refresh keeps the older
  // pages the user already scrolled through. (A press event passed by mistake is ignored.)
  refresh: (opts?: { reset?: boolean }) => Promise<void>;
  // Next older page near the bottom of the inbox (single-flight, cursor based).
  loadMore: () => Promise<void>;
  markRead: (id: string) => void;
  // Marks EVERY unread notification as read on the server, loaded or not.
  markAllRead: () => void;
  // The user opened / acted on a request: clear every notification about it.
  markReadByRequest: (requestId: string) => void;
  remove: (id: string) => void;
  // Bulk deletes resolve true only when the backend confirmed; on failure the
  // removed rows are put back and the list is re-synced, so UI == backend.
  removeMany: (ids: string[]) => Promise<boolean>;
  removeAll: () => Promise<boolean>;
};

type NotificationsState = NotificationActions & {
  notifications: AppNotification[];
  status: "idle" | "loaded" | "error";
  unreadCount: number;
  hasMore: boolean;
  loadingMore: boolean;
  moreFailed: boolean;
};

const ActionsCtx = createContext<NotificationActions>({
  refresh: async () => {},
  loadMore: async () => {},
  markAllRead: () => {},
  markRead: () => {},
  markReadByRequest: () => {},
  remove: () => {},
  removeMany: async () => false,
  removeAll: async () => false,
});

// Single source of truth for notifications + unread count - now a Redux slice
// (src/store/notificationsSlice.ts). This provider only owns the side effects
// (initial fetch, socket listeners, API calls) and exposes STABLE action
// callbacks, so it never re-renders its consumers by itself.
//
// Subscribe as narrowly as you can:
//   useUnreadCount()          badge-only components (re-render only on a count change)
//   useNotificationActions()  components that only mark-read / remove / refresh
//   useNotificationList()     the notification list
//   useNotifications()        everything at once (kept for existing call sites)
export const NotificationsProvider = ({ children }: { children: React.ReactNode }) => {
  const { token, user } = useAuth();
  const socket = useSocket();
  const dispatch = useAppDispatch();
  const store = useAppStore();

  // Bumped whenever the signed-in account changes. A list that was requested
  // for the previous account (or before sign-out) and arrives afterwards must
  // never be written into the store - it would show one account's
  // notifications to the next one.
  const epochRef = useRef(0);
  // The fetch currently running, shared by every caller (initial load, app
  // resume, pull-to-refresh, rollback after a failed delete) so overlapping
  // triggers produce ONE request instead of several identical ones.
  const inFlightRef = useRef<Promise<void> | null>(null);
  // Notifications pushed over the socket while a fetch is in flight. The fetched
  // list replaces the stored one and may predate them, so they are re-applied
  // after it lands (the reducer ignores ids it already has) instead of vanishing.
  const arrivedDuringFetchRef = useRef<AppNotification[]>([]);

  const refresh = useCallback((opts?: { reset?: boolean }): Promise<void> => {
    if (inFlightRef.current) return inFlightRef.current;
    const reset = opts?.reset === true;
    const epoch = epochRef.current;
    dispatch(notificationsLoadStarted());
    arrivedDuringFetchRef.current = [];
    const run = async () => {
      try {
        const res = await donorApi.notificationsPage({ limit: NOTIFICATION_PAGE_SIZE });
        if (epoch !== epochRef.current) return; // account changed while in flight: discard
        const list: AppNotification[] = res.data.notifications ?? [];
        const pg = res.data.pagination;
        dispatch(
          notificationsLoaded({
            items: list,
            hasMore: !!pg?.hasMore,
            nextCursor: pg?.nextCursor ?? null,
            unreadCount: typeof res.data.unreadCount === "number" ? res.data.unreadCount : undefined,
            replace: reset,
          }),
        );
        const late = arrivedDuringFetchRef.current;
        arrivedDuringFetchRef.current = [];
        // notificationReceived does not look at readIds (notificationsLoaded does), so carry
        // over "the user already opened this one while the list was loading".
        const readIds = store.getState().notifications.readIds;
        late.forEach((n) => dispatch(notificationReceived(readIds[n._id] && !n.isRead ? { ...n, isRead: true } : n)));
      } catch {
        if (epoch !== epochRef.current) return;
        // Leave a previously loaded list as-is; only a never-loaded list flips to "error".
        dispatch(notificationsLoadFailed());
      }
    };
    const p: Promise<void> = run().finally(() => {
      if (inFlightRef.current === p) inFlightRef.current = null;
    });
    inFlightRef.current = p;
    return p;
  }, [dispatch, store]);

  // Older page. Never overlaps itself, never runs before the first page, and is ignored if the
  // account changed or a reset refresh moved the cursor while it was in flight.
  const loadMore = useCallback(async (): Promise<void> => {
    const { hasMore, nextCursor, loadingMore, status } = store.getState().notifications;
    if (status !== "loaded" || !hasMore || !nextCursor || loadingMore) return;
    const epoch = epochRef.current;
    dispatch(notificationsMoreStarted());
    try {
      const res = await donorApi.notificationsPage({ limit: NOTIFICATION_PAGE_SIZE, cursor: nextCursor });
      if (epoch !== epochRef.current) return;
      const pg = res.data.pagination;
      dispatch(
        notificationsMoreLoaded({
          items: res.data.notifications ?? [],
          hasMore: !!pg?.hasMore,
          nextCursor: pg?.nextCursor ?? null,
          fromCursor: nextCursor,
        }),
      );
    } catch {
      if (epoch === epochRef.current) dispatch(notificationsMoreFailed());
    }
  }, [dispatch, store]);

  useEffect(() => {
    // New account (or signed out): forget the previous account's in-flight
    // request so this account's refresh starts its own and the old result is dropped.
    epochRef.current += 1;
    inFlightRef.current = null;
    arrivedDuringFetchRef.current = [];
    if (token && user) refresh();
    else dispatch(notificationsCleared());
  }, [token, user?.userId, refresh, dispatch]);

  useEffect(() => {
    if (!socket) return;
    const onNew = (notif: AppNotification) => {
      if (inFlightRef.current) arrivedDuringFetchRef.current.push(notif);
      dispatch(notificationReceived(notif));
    };
    // Server-side read sync (acting on a request, or reading it on another
    // device): flip the same notifications here so dots + badge update at once.
    const onRead = (payload: { ids?: string[]; all?: boolean }) => {
      // "Mark all read" on another device: everything is read, including pages not loaded here.
      if (payload?.all) {
        dispatch(notificationsAllMarkedRead());
        return;
      }
      const ids = payload?.ids ?? [];
      if (ids.length === 0) return;
      dispatch(notificationsMarkedRead(ids));
    };
    socket.on("new_notification_received", onNew);
    socket.on("notifications_read", onRead);
    return () => {
      socket.off("new_notification_received", onNew);
      socket.off("notifications_read", onRead);
    };
  }, [socket, dispatch]);

  const markRead = useCallback(
    (id: string) => {
      // Already read here -> nothing to do (taps from push + inbox are idempotent).
      const { items, readIds } = store.getState().notifications;
      const existing = items.find((n) => n._id === id);
      if (existing?.isRead || readIds[id]) return;
      dispatch(notificationsMarkedRead([id]));
      donorApi.markNotificationRead(id).catch(() => {});
    },
    [dispatch, store],
  );

  const markAllRead = useCallback(() => {
    const before = store.getState().notifications;
    if (before.unreadTotal === 0 && !before.items.some((n) => !n.isRead)) return;
    dispatch(notificationsAllMarkedRead());
    // The server marks everything (also unloaded pages). If it fails, re-sync so UI == backend.
    donorApi.markAllNotificationsRead().catch(() => {
      refresh();
    });
  }, [dispatch, store, refresh]);

  const markReadByRequest = useCallback(
    (requestId: string) => {
      if (!requestId) return;
      const current = store.getState().notifications.items;
      const hasUnreadLocally = current.some((n) => !n.isRead && matchesRequest(n, requestId));
      // Skip the network call when the loaded list shows nothing unread for it.
      if (current.length > 0 && !hasUnreadLocally) return;
      dispatch(notificationsReadForRequest(requestId));
      donorApi.markNotificationsReadForRequest(requestId).catch(() => {});
    },
    [dispatch, store],
  );

  const remove = useCallback(
    (id: string) => {
      dispatch(notificationRemoved(id));
      donorApi.deleteNotification(id).catch(() => refresh());
    },
    [dispatch, refresh],
  );

  // Optimistic removal with rollback: rows disappear at once, but if the
  // backend rejects the delete they are restored and the list is re-fetched.
  const deleteWithRollback = useCallback(
    async (ids: string[], request: () => Promise<unknown>) => {
      const idSet = new Set(ids);
      const removed = store.getState().notifications.items.filter((n) => idSet.has(n._id));
      if (removed.length === 0) return true;
      dispatch(notificationsRemovedMany(removed.map((n) => n._id)));
      try {
        await request();
        return true;
      } catch {
        dispatch(notificationsRestored(removed));
        refresh();
        return false;
      }
    },
    [dispatch, store, refresh],
  );

  const removeMany = useCallback(
    (ids: string[]) => {
      const unique = Array.from(new Set(ids));
      if (unique.length === 0) return Promise.resolve(true);
      return deleteWithRollback(unique, () => donorApi.deleteNotifications(unique));
    },
    [deleteWithRollback],
  );

  const removeAll = useCallback(() => {
    const all = store.getState().notifications.items.map((n) => n._id);
    if (all.length === 0) return Promise.resolve(true);
    return deleteWithRollback(all, () => donorApi.deleteAllNotifications()).then((ok) => {
      // Confirmed: also the pages that were never loaded are gone, so stop paging.
      if (ok) dispatch(notificationsAllDeleted());
      return ok;
    });
  }, [deleteWithRollback, dispatch, store]);

  const actions = useMemo<NotificationActions>(
    () => ({ refresh, loadMore, markAllRead, markRead, markReadByRequest, remove, removeMany, removeAll }),
    [refresh, loadMore, markAllRead, markRead, markReadByRequest, remove, removeMany, removeAll],
  );

  return <ActionsCtx.Provider value={actions}>{children}</ActionsCtx.Provider>;
};

export const useNotificationActions = () => useContext(ActionsCtx);
export const useUnreadCount = () => useAppSelector(selectUnreadCount);
export const useNotificationList = () => useAppSelector(selectNotifications);

export const useNotifications = (): NotificationsState => {
  const actions = useContext(ActionsCtx);
  const notifications = useAppSelector(selectNotifications);
  const unreadCount = useAppSelector(selectUnreadCount);
  const status = useAppSelector(selectNotificationsStatus);
  const paging = useAppSelector(selectNotificationsPaging);
  return useMemo(() => ({ notifications, status, unreadCount, ...paging, ...actions }), [notifications, status, unreadCount, paging, actions]);
};
