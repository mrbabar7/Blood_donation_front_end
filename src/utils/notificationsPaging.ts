// Pure helpers behind the paginated notifications inbox and its unread badge.
//
// The badge can no longer be "count the loaded rows": unread items may sit on pages that are not
// loaded. The server returns the TOTAL unread count with the first page; the store keeps it in
// sync locally with the helpers below and re-syncs on every refresh.
import { mergeFirstPageDesc, appendPageDesc, type Accessors } from "./listPagination";

export const NOTIFICATION_PAGE_SIZE = 15;

export type NotifLike = { _id: string; createdAt: string; isRead: boolean };

const acc: Accessors<NotifLike> = {
  id: (n) => n._id,
  ms: (n) => {
    const t = new Date(n.createdAt).getTime();
    return Number.isFinite(t) ? t : 0;
  },
};

export const mergeNotificationsFirstPage = <T extends NotifLike>(prev: T[], page: T[], pageHasMore: boolean, replace: boolean) =>
  mergeFirstPageDesc<T>(prev, page, pageHasMore, replace, acc as Accessors<T>);

export const appendNotificationsPage = <T extends NotifLike>(prev: T[], page: T[], isRemoved: (id: string) => boolean) =>
  appendPageDesc<T>(prev, page, acc as Accessors<T>, isRemoved);

/**
 * How many of `ids` were still unread (so the badge drops by that many). Idempotent: an id this
 * device already processed (`readIds`) or a loaded row that is already read counts for nothing,
 * so the local tap, the HTTP reply and the socket echo of the same read never double-count.
 * An id that is not loaded can only come from the server telling us it was newly read.
 */
export function newlyReadCount(items: NotifLike[], readIds: Record<string, true>, ids: string[]): number {
  const byId = new Map(items.map((n) => [n._id, n]));
  let n = 0;
  for (const id of new Set(ids)) {
    if (readIds[id]) continue;
    const row = byId.get(id);
    if (!row || !row.isRead) n++;
  }
  return n;
}

/**
 * The server's unread total was counted at fetch time. If the user already read some of the
 * returned rows on this device and the server had not yet seen that (a read still in flight),
 * take those off so the badge does not jump back up for a moment.
 */
export function reconcileServerUnread(serverCount: number, page: NotifLike[], readIds: Record<string, true>): number {
  const pending = page.filter((n) => !n.isRead && readIds[n._id]).length;
  return Math.max(0, serverCount - pending);
}

export const clampCount = (n: number) => Math.max(0, Math.trunc(n));
