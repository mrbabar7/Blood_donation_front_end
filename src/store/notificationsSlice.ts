import { createSelector, createSlice, PayloadAction } from "@reduxjs/toolkit";
import {
  appendNotificationsPage,
  clampCount,
  mergeNotificationsFirstPage,
  newlyReadCount,
  reconcileServerUnread,
} from "../utils/notificationsPaging";

export type AppNotification = {
  _id: string;
  /** Request Lifecycle and availability notifications. */
  title?: string;
  message: string;
  createdAt: string;
  isRead: boolean;
  readAt?: string | null;
  link?: string;
  data?: {
    link?: string;
    params?: Record<string, any>;
    // Routing envelope (see utils/notificationRouting.ts) - present on request notifications.
    type?: string;
    role?: string;
    requestId?: string;
    requestType?: string;
    // Request Lifecycle: the card, what happened, and the other party's name
    engine?: string;
    event?: string;
    cardId?: string;
    party?: string;
  };
};

// Single source of truth for notifications + the unread count (previously a
// React Context value that re-rendered every consumer - tab bar, headers,
// drawer, chat, requests - on any change). Components now subscribe through
// selectors, so e.g. the badge re-renders only when the COUNT changes.
export type NotificationsState = {
  items: AppNotification[];
  // Ids read on this device this session. A list fetched before a just-sent
  // "mark read" lands (cold start: tap handled while the first fetch is in
  // flight) must not bring the unread dot back.
  readIds: Record<string, true>;
  // idle = first fetch not settled yet (so "no notifications" is NOT known),
  // loaded = the server answered (an empty list is then a real empty state),
  // error = the first fetch failed and there is nothing to show.
  status: "idle" | "loaded" | "error";
  // The user's TOTAL unread count as the server reported it, kept in step locally (read / delete /
  // new arrival). null = the server did not report one (older backend): fall back to counting the
  // loaded rows. Needed because unread items can sit on pages that are not loaded.
  unreadTotal: number | null;
  // Ids deleted this session: an older page requested before the delete must not bring them back.
  removedIds: Record<string, true>;
  // Pagination of the inbox (independent from every other list in the app).
  hasMore: boolean;
  nextCursor: string | null;
  loadingMore: boolean;
  moreFailed: boolean;
};

const initialState: NotificationsState = {
  items: [],
  readIds: {},
  status: "idle",
  unreadTotal: null,
  removedIds: {},
  hasMore: false,
  nextCursor: null,
  loadingMore: false,
  moreFailed: false,
};

const unreadIn = (items: AppNotification[]) => items.reduce((n, x) => (x.isRead ? n : n + 1), 0);
const adjustUnread = (state: NotificationsState, delta: number) => {
  if (state.unreadTotal !== null) state.unreadTotal = clampCount(state.unreadTotal + delta);
};

const matchesRequest = (n: AppNotification, requestId: string) =>
  n.data?.requestId === requestId || n.data?.cardId === requestId;

const slice = createSlice({
  name: "notifications",
  initialState,
  reducers: {
    // The newest page. `replace` (pull-to-refresh) starts over from it; otherwise pages the user
    // already scrolled through stay below it (and keep their cursor).
    notificationsLoaded(
      state,
      action: PayloadAction<{
        items: AppNotification[];
        hasMore: boolean;
        nextCursor: string | null;
        unreadCount?: number;
        replace?: boolean;
      }>,
    ) {
      const { items, hasMore, nextCursor, unreadCount, replace } = action.payload;
      const fresh = items.filter((n) => !state.removedIds[n._id]);
      const merged = mergeNotificationsFirstPage(state.items, fresh, hasMore, !!replace);
      state.items = merged.items.map((n) => (state.readIds[n._id] && !n.isRead ? { ...n, isRead: true } : n));
      if (!merged.keptTail) {
        state.hasMore = hasMore;
        state.nextCursor = nextCursor;
      }
      state.moreFailed = false;
      state.unreadTotal = typeof unreadCount === "number" ? reconcileServerUnread(unreadCount, fresh, state.readIds) : null;
      state.status = "loaded";
    },
    notificationsMoreStarted(state) {
      state.loadingMore = true;
      state.moreFailed = false;
    },
    // An older page. Dropped if the cursor moved meanwhile (a reset refresh replaced the list), so it
    // can never be attached below a different list and leave a gap.
    notificationsMoreLoaded(
      state,
      action: PayloadAction<{ items: AppNotification[]; hasMore: boolean; nextCursor: string | null; fromCursor: string | null }>,
    ) {
      state.loadingMore = false;
      if (action.payload.fromCursor !== state.nextCursor) return;
      const appended = appendNotificationsPage(state.items, action.payload.items, (id) => !!state.removedIds[id]);
      state.items = appended.map((n) => (state.readIds[n._id] && !n.isRead ? { ...n, isRead: true } : n));
      state.hasMore = action.payload.hasMore;
      state.nextCursor = action.payload.nextCursor;
    },
    notificationsMoreFailed(state) {
      state.loadingMore = false;
      state.moreFailed = true;
    },
    notificationsLoadStarted(state) {
      if (state.status === "error") state.status = "idle";
    },
    notificationsLoadFailed(state) {
      if (state.status !== "loaded") state.status = "error";
    },
    notificationReceived(state, action: PayloadAction<AppNotification>) {
      if (state.items.some((n) => n._id === action.payload._id)) return; // socket + refetch can both deliver it
      if (state.removedIds[action.payload._id]) return;
      state.items.unshift(action.payload);
      if (!action.payload.isRead) adjustUnread(state, 1);
    },
    notificationsMarkedRead(state, action: PayloadAction<string[]>) {
      const ids = new Set(action.payload);
      // Counted BEFORE flipping anything, and idempotent (see newlyReadCount): the local tap, the
      // HTTP reply and the socket echo of the same read lower the badge once, not three times.
      adjustUnread(state, -newlyReadCount(state.items, state.readIds, action.payload));
      ids.forEach((id) => {
        state.readIds[id] = true;
      });
      for (const n of state.items) if (ids.has(n._id) && !n.isRead) n.isRead = true;
    },
    // "Mark all read": the server marked EVERY unread notification, loaded or not.
    notificationsAllMarkedRead(state) {
      for (const n of state.items) {
        if (!n.isRead) n.isRead = true;
        state.readIds[n._id] = true;
      }
      if (state.unreadTotal !== null) state.unreadTotal = 0;
    },
    // The user opened / acted on a request: clear every notification about it.
    notificationsReadForRequest(state, action: PayloadAction<string>) {
      let flipped = 0;
      for (const n of state.items) {
        if (!n.isRead && matchesRequest(n, action.payload)) {
          n.isRead = true;
          state.readIds[n._id] = true;
          flipped++;
        }
      }
      adjustUnread(state, -flipped);
    },
    notificationRemoved(state, action: PayloadAction<string>) {
      const gone = state.items.find((n) => n._id === action.payload);
      if (gone && !gone.isRead) adjustUnread(state, -1);
      state.removedIds[action.payload] = true;
      state.items = state.items.filter((n) => n._id !== action.payload);
    },
    // Bulk removal (swipe / selection mode / delete all).
    notificationsRemovedMany(state, action: PayloadAction<string[]>) {
      const ids = new Set(action.payload);
      adjustUnread(state, -state.items.filter((n) => ids.has(n._id) && !n.isRead).length);
      ids.forEach((id) => {
        state.removedIds[id] = true;
      });
      state.items = state.items.filter((n) => !ids.has(n._id));
    },
    // "Delete all" was confirmed by the server: everything is gone, there is nothing left to page.
    notificationsAllDeleted(state) {
      state.items = [];
      state.unreadTotal = state.unreadTotal === null ? null : 0;
      state.hasMore = false;
      state.nextCursor = null;
      state.moreFailed = false;
    },
    // Put back items whose backend deletion failed, newest first, no duplicates.
    notificationsRestored(state, action: PayloadAction<AppNotification[]>) {
      const have = new Set(state.items.map((n) => n._id));
      const back = action.payload.filter((n) => !have.has(n._id));
      if (back.length === 0) return;
      back.forEach((n) => {
        delete state.removedIds[n._id];
      });
      adjustUnread(state, unreadIn(back));
      state.items = [...state.items, ...back].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    },
    notificationsCleared() {
      return initialState;
    },
  },
});

export const {
  notificationsLoaded,
  notificationsMoreStarted,
  notificationsMoreLoaded,
  notificationsMoreFailed,
  notificationsAllMarkedRead,
  notificationsAllDeleted,
  notificationsLoadStarted,
  notificationsLoadFailed,
  notificationReceived,
  notificationsMarkedRead,
  notificationsReadForRequest,
  notificationRemoved,
  notificationsRemovedMany,
  notificationsRestored,
  notificationsCleared,
} = slice.actions;
export default slice.reducer;

type SliceState = { notifications: NotificationsState };
export const selectNotifications = (s: SliceState) => s.notifications.items;
export const selectNotificationsStatus = (s: SliceState) => s.notifications.status;
export const selectNotificationsPaging = createSelector(
  [(s: SliceState) => s.notifications.hasMore, (s: SliceState) => s.notifications.loadingMore, (s: SliceState) => s.notifications.moreFailed],
  (hasMore, loadingMore, moreFailed) => ({ hasMore, loadingMore, moreFailed }),
);
// The server's total (kept in step locally) so the badge counts unread items on pages that are not
// loaded; the loaded-rows count only when the server did not report one.
export const selectUnreadCount = createSelector(
  [selectNotifications, (s: SliceState) => s.notifications.unreadTotal],
  (list, total) => (total !== null ? total : unreadIn(list)),
);
export { matchesRequest };
