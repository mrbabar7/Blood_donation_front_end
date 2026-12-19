// Pure merge logic for the paginated call history (Calls tab and the call-history screen).
// Unlike a plain list, call rows are UPDATED in place by live socket pushes (ringing -> missed /
// completed), so the copy with the newer `updatedAt` always wins, whichever source it came from.
import type { CallHistoryItem } from "../api/call";

export const CALL_PAGE_SIZE = 12;

const stamp = (c: CallHistoryItem) => new Date(c.updatedAt ?? c.createdAt).getTime();
const created = (c: CallHistoryItem) => new Date(c.createdAt).getTime();
const newestFirst = (a: CallHistoryItem, b: CallHistoryItem) =>
  created(b) - created(a) || (a._id < b._id ? 1 : a._id > b._id ? -1 : 0);

/**
 * Upserts `incoming` into `prev` by _id, newest first. `ignoreOlderThanLoaded` is for LIVE rows:
 * while more pages exist, a row that is not loaded and is older than everything loaded would sit
 * below a gap, so it is left for paging to deliver.
 */
export function upsertCalls(
  prev: CallHistoryItem[],
  incoming: CallHistoryItem[],
  opts: { ignoreOlderThanLoaded?: boolean } = {},
): CallHistoryItem[] {
  const byId = new Map(prev.map((c) => [c._id, c]));
  const oldestLoaded = prev.length ? Math.min(...prev.map(created)) : null;
  for (const c of incoming) {
    const cur = byId.get(c._id);
    if (cur) {
      if (stamp(c) >= stamp(cur)) byId.set(c._id, c);
    } else if (!(opts.ignoreOlderThanLoaded && oldestLoaded !== null && created(c) < oldestLoaded)) {
      byId.set(c._id, c);
    }
  }
  return [...byId.values()].sort(newestFirst);
}

/** Applies a freshly loaded FIRST page. `keptTail` = keep the existing cursor / hasMore. */
export function mergeCallsFirstPage(
  prev: CallHistoryItem[],
  page: CallHistoryItem[],
  pageHasMore: boolean,
  replace: boolean,
): { items: CallHistoryItem[]; keptTail: boolean } {
  if (replace || page.length === 0) return { items: [...page].sort(newestFirst), keptTail: false };
  const pageIds = new Set(page.map((c) => c._id));
  const boundary = Math.min(...page.map(created));
  if (!pageHasMore) {
    // The server has nothing beyond this page: rows below it that it did not return are gone.
    const kept = prev.filter((c) => pageIds.has(c._id) || created(c) >= boundary);
    return { items: upsertCalls(kept, page), keptTail: false };
  }
  const keptTail = prev.some((c) => !pageIds.has(c._id) && created(c) < boundary);
  return { items: upsertCalls(prev, page), keptTail };
}

/** Appends an OLDER page; rows already present are kept (newer copy wins) and `skip`ped ids ignored. */
export function appendCallsPage(
  prev: CallHistoryItem[],
  page: CallHistoryItem[],
  skip?: (id: string) => boolean,
): CallHistoryItem[] {
  const fresh = skip ? page.filter((c) => !skip(c._id)) : page;
  const byId = new Map(prev.map((c) => [c._id, c]));
  // Nothing new and nothing fresher -> same array, so the screen does not re-render for nothing.
  if (fresh.every((c) => { const cur = byId.get(c._id); return !!cur && stamp(c) <= stamp(cur); })) return prev;
  return upsertCalls(prev, fresh);
}
