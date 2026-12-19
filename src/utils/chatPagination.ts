// Pure logic behind the paginated Chats list and the paginated thread (no React /
// RN imports, so it runs under plain Node in tests/chatPagination.test.ts).
//
// Server contract (see salam_back/utils/chatPagination.js):
//   * conversations: GET /chat/conversations?limit=10&cursor=<c>   -> { conversations, pagination }
//   * thread:        GET /chat/:requestId/messages?limit=25&merged=1 (newest page)
//                    GET /chat/user/:otherUserId/messages?limit=25&before=<c> (older page)
//   * cursor = "<epoch ms>_<24-hex id>" of the OLDEST row already held, so the client can
//     always derive the next `before` from what it actually has (cache merges included).

export const CONVERSATION_PAGE_SIZE = 10;
export const MESSAGE_PAGE_SIZE = 25;
/** Messages persisted per conversation (a little more than one page, so a few new
 *  arrivals while away still leave an overlapping, contiguous window). */
export const CACHE_MESSAGE_LIMIT = 30;

// ---- Messages ----------------------------------------------------------------

export type MessageLike = { _id: string; createdAt: string; localStatus?: string };

const toMs = (iso: string) => {
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : 0;
};

/** Optimistic messages that only exist on this device ("local-…" ids). */
export const isLocalMessage = (m: MessageLike) =>
  String(m._id).startsWith("local-") || !!m.localStatus;

/** Chronological order with the message id as a deterministic tie-breaker. */
export function compareMessages(a: MessageLike, b: MessageLike): number {
  const d = toMs(a.createdAt) - toMs(b.createdAt);
  if (d !== 0) return d;
  return a._id < b._id ? -1 : a._id > b._id ? 1 : 0;
}

/** `before` cursor that asks for messages older than `m`. */
export function messageCursor(m: MessageLike): string {
  return `${toMs(m.createdAt)}_${m._id}`;
}

/** Oldest server-confirmed message in a chronological list (the paging anchor). */
export function oldestPersisted<T extends MessageLike>(list: T[]): T | undefined {
  return list.find((m) => !isLocalMessage(m));
}

export type FirstPageOptions = {
  /** Server says older messages exist beyond this page. */
  serverHasMore: boolean;
  /** Ids that came from the persisted cache (not yet confirmed by the server). */
  cachedIds?: Set<string>;
  /** Whether the cache knew of older messages than the ones it held. */
  cacheHasOlder?: boolean;
};

/**
 * Merges the server's NEWEST page into what the screen currently shows (cached messages,
 * socket arrivals, optimistic sends):
 *  - the server copy of a message always wins (fresh ticks / reactions / tombstones);
 *  - cached messages that fall inside the server window but are missing from it were deleted
 *    or hidden meanwhile -> removed;
 *  - cached messages OLDER than the window stay only when the cache provably overlaps the
 *    window (no gap) and the server confirms older history exists;
 *  - cached messages NEWER than the window were deleted meanwhile (stale) unless they arrived
 *    live after the screen opened, in which case they stay;
 *  - optimistic local messages are untouched and stay last.
 */
export function reconcileFirstPage<T extends MessageLike>(
  prev: T[],
  server: T[],
  opts: FirstPageOptions,
): { messages: T[]; hasOlder: boolean } {
  const cachedIds = opts.cachedIds ?? new Set<string>();
  const locals = prev.filter(isLocalMessage);
  const persisted = prev.filter((m) => !isLocalMessage(m));
  const serverSorted = [...server].sort(compareMessages);

  if (serverSorted.length === 0) {
    const live = persisted.filter((m) => !cachedIds.has(m._id)).sort(compareMessages);
    return { messages: [...live, ...locals], hasOlder: opts.serverHasMore };
  }

  const serverIds = new Set(serverSorted.map((m) => m._id));
  const oldest = serverSorted[0];
  const newest = serverSorted[serverSorted.length - 1];
  const overlaps = persisted.some((m) => serverIds.has(m._id));

  const keptOlder: T[] = [];
  const keptNewer: T[] = [];
  for (const m of persisted) {
    if (serverIds.has(m._id)) continue;
    if (compareMessages(m, oldest) < 0) {
      if (opts.serverHasMore && overlaps) keptOlder.push(m);
    } else if (compareMessages(m, newest) > 0) {
      if (!cachedIds.has(m._id)) keptNewer.push(m);
    }
    // otherwise: inside the server window but absent from it -> gone
  }

  const merged = [...keptOlder, ...serverSorted, ...keptNewer].sort(compareMessages);
  const hasOlder = keptOlder.length > 0 ? opts.cacheHasOlder ?? true : opts.serverHasMore;
  return { messages: [...merged, ...locals], hasOlder };
}

/** Adds an OLDER page above what is shown; duplicates (by id) are ignored. */
export function prependOlder<T extends MessageLike>(prev: T[], older: T[]): T[] {
  const have = new Set(prev.map((m) => m._id));
  const fresh = older.filter((m) => !have.has(m._id));
  if (fresh.length === 0) return prev;
  const locals = prev.filter(isLocalMessage);
  const persisted = prev.filter((m) => !isLocalMessage(m));
  return [...[...fresh, ...persisted].sort(compareMessages), ...locals];
}

/** What gets persisted: the newest server-confirmed messages only. */
export function messagesForCache<T extends MessageLike>(messages: T[]): T[] {
  return messages.filter((m) => !isLocalMessage(m)).slice(-CACHE_MESSAGE_LIMIT);
}

// ---- Conversations -------------------------------------------------------------

export type ConversationLike = { otherUserId: string; lastMessageAt: string };

/**
 * Applies a freshly loaded FIRST page to the list already on screen.
 *  - `replace` (pull-to-refresh): the page IS the list.
 *  - otherwise (focus / socket reload): rows from pages the user already scrolled through
 *    are kept below the new first page, unless they are newer than the page's last row
 *    (then the server would have listed them, so they no longer exist).
 * `keptTail` tells the caller to keep its existing cursor / hasMore instead of the page's.
 */
export function mergeConversationFirstPage<T extends ConversationLike>(
  prev: T[],
  page: T[],
  pageHasMore: boolean,
  replace: boolean,
): { items: T[]; keptTail: boolean } {
  if (replace || !pageHasMore || page.length === 0) return { items: page, keptTail: false };
  const pageIds = new Set(page.map((c) => String(c.otherUserId)));
  const boundary = toMs(page[page.length - 1].lastMessageAt);
  const tail = prev.filter(
    (c) => !pageIds.has(String(c.otherUserId)) && toMs(c.lastMessageAt) <= boundary,
  );
  return { items: [...page, ...tail], keptTail: tail.length > 0 };
}

/** Appends a further page; rows already present (same otherUserId) are skipped. */
export function appendConversationPage<T extends ConversationLike>(prev: T[], page: T[]): T[] {
  const have = new Set(prev.map((c) => String(c.otherUserId)));
  const fresh = page.filter((c) => !have.has(String(c.otherUserId)));
  return fresh.length === 0 ? prev : [...prev, ...fresh];
}
