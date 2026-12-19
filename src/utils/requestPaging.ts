// State for the paginated Requests tab. Pure (no React / RN), tested in tests/requestPaging.test.ts.
//
// One store per role (seeker / donor), each made of
//   * `rows`  - every request downloaded so far, keyed by _id (so a request exists ONCE, whichever
//               page or socket event delivered it: no duplicates);
//   * `tabs`  - an independent cursor / hasMore / loading state per tab (Active, History, Waiting...).
//
// A tab's visible list is NOT stored: it is "the loaded rows whose CURRENT status belongs to that
// tab" (see tabOf). So when a request's status changes (accepted, released, expired ...) the card
// simply moves to the right tab and can never linger as a stale copy in the old one.
//
// Server contract (salam_back/utils/requestPagination.js): each tab is paged newest first, 10 rows
// per page, by an opaque cursor; the first page also returns the tab totals (`counts`).

export type TabState = {
  /** The first page of this tab has been downloaded at least once. */
  loaded: boolean;
  /** Something changed since it was loaded: refresh it the next time it is shown. */
  stale: boolean;
  hasMore: boolean;
  cursor: string | null;
  loadingMore: boolean;
  moreFailed: boolean;
};

export type RequestListState = {
  rows: Record<string, any>;
  /** When a row last changed through a LIVE source (socket / user action): a page that was already
   *  in flight must not overwrite it with an older snapshot. */
  liveAt: Record<string, number>;
  /** Rows removed on this device (Dismiss, cancel...): a late page must not bring them back. */
  removedAt: Record<string, number>;
  tabs: Record<string, TabState>;
  /** Tab totals from the server (first page); kept in step locally. null until known. */
  counts: Record<string, number> | null;
};

export type RowRules = {
  /** The tab a row belongs to, from its current status. */
  tabOf: (row: any) => string;
  /** Order within a tab's server listing (the seeker's Active tab lists "in progress" first). */
  rankOf?: (row: any) => number;
  /** Rows the screen never shows (e.g. the legacy cancelled_by_seeker value for seekers). */
  accept?: (row: any) => boolean;
};

const emptyTab = (): TabState => ({ loaded: false, stale: false, hasMore: false, cursor: null, loadingMore: false, moreFailed: false });

export function initialRequestList(tabKeys: string[]): RequestListState {
  return {
    rows: {},
    liveAt: {},
    removedAt: {},
    tabs: Object.fromEntries(tabKeys.map((k) => [k, emptyTab()])),
    counts: null,
  };
}

const ms = (iso: any) => {
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : 0;
};
const newestFirst = (a: any, b: any) => ms(b.createdAt) - ms(a.createdAt) || (a._id < b._id ? 1 : a._id > b._id ? -1 : 0);

/** Every loaded row, newest first (the order the server pages in). */
export function sortedRows(state: RequestListState): any[] {
  return Object.values(state.rows).sort(newestFirst);
}

const withTab = (state: RequestListState, tab: string, patch: Partial<TabState>): RequestListState => ({
  ...state,
  tabs: { ...state.tabs, [tab]: { ...(state.tabs[tab] ?? emptyTab()), ...patch } },
});

const bump = (counts: Record<string, number> | null, tab: string, delta: number) =>
  counts && tab in counts ? { ...counts, [tab]: Math.max(0, counts[tab] + delta) } : counts;

// ---- first page ---------------------------------------------------------------------------------

export type FirstPage = {
  tab: string;
  rows: any[];
  hasMore: boolean;
  nextCursor: string | null;
  counts?: Record<string, number> | null;
  /** Date.now() taken BEFORE the request was sent. */
  startedAt: number;
  /** Pull-to-refresh: the page IS the tab (older pages are dropped and reload as you scroll). */
  replace?: boolean;
};

/**
 * Applies the newest page of a tab:
 *  - rows are upserted by id (the server copy wins unless a live change landed while the request was
 *    in flight);
 *  - a loaded row of this tab that falls inside the range the page covers but is not in it no longer
 *    belongs to the tab on the server (status changed / dismissed / deleted) -> removed;
 *  - rows older than the page (earlier scrolled pages) stay, together with their cursor.
 */
export function applyFirstPage(state: RequestListState, p: FirstPage, rules: RowRules): RequestListState {
  const rank = rules.rankOf ?? (() => 0);
  const accept = rules.accept ?? (() => true);
  const incoming = p.rows.filter(accept);
  const pageIds = new Set(incoming.map((r) => r._id));

  // Removals older than this request are superseded by what the server now says.
  const removedAt: Record<string, number> = {};
  for (const [id, at] of Object.entries(state.removedAt)) if (at >= p.startedAt) removedAt[id] = at;

  const rows = { ...state.rows };
  const liveAt = { ...state.liveAt };
  for (const r of incoming) {
    if (removedAt[r._id]) continue; // removed on this device while the request was in flight
    const keepLive = rows[r._id] && (liveAt[r._id] ?? 0) >= p.startedAt;
    if (!keepLive) rows[r._id] = r;
  }

  const last = incoming[incoming.length - 1];
  const covers = (row: any) => {
    if (!p.hasMore || !last) return true; // the server listed the whole tab
    const rr = rank(row);
    const lr = rank(last);
    return rr < lr || (rr === lr && ms(row.createdAt) >= ms(last.createdAt));
  };

  let tailExists = false;
  for (const row of Object.values(rows)) {
    if (rules.tabOf(row) !== p.tab || pageIds.has(row._id)) continue;
    const arrivedLive = (liveAt[row._id] ?? 0) >= p.startedAt;
    if (arrivedLive) continue;
    if (p.replace || covers(row)) {
      delete rows[row._id];
      delete liveAt[row._id];
    } else {
      tailExists = true;
    }
  }

  const prevTab = state.tabs[p.tab] ?? emptyTab();
  // Pages the user already scrolled through stay (with their cursor); otherwise the page decides.
  const keepCursor = !p.replace && prevTab.loaded && tailExists && p.hasMore;
  const next = withTab(
    { ...state, rows, liveAt, removedAt, counts: p.counts ?? state.counts },
    p.tab,
    keepCursor
      ? { loaded: true, stale: false, moreFailed: false }
      : { loaded: true, stale: false, hasMore: p.hasMore, cursor: p.nextCursor, moreFailed: false },
  );
  return next;
}

// ---- older pages --------------------------------------------------------------------------------

export const startMore = (state: RequestListState, tab: string): RequestListState =>
  withTab(state, tab, { loadingMore: true, moreFailed: false });

export const failMore = (state: RequestListState, tab: string): RequestListState =>
  withTab(state, tab, { loadingMore: false, moreFailed: true });

/**
 * Appends an older page. Ignored (apart from clearing the spinner) when the tab's cursor moved
 * while the request was in flight - e.g. a pull-to-refresh replaced the tab - so a page can never
 * be attached below a different list and leave a gap. Rows already known are kept as they are
 * (they may carry newer live changes); rows removed on this device stay removed.
 */
export function applyMorePage(
  state: RequestListState,
  p: { tab: string; rows: any[]; hasMore: boolean; nextCursor: string | null; fromCursor: string | null },
  rules: RowRules,
): RequestListState {
  const tab = state.tabs[p.tab] ?? emptyTab();
  if (tab.cursor !== p.fromCursor) return withTab(state, p.tab, { loadingMore: false });
  const accept = rules.accept ?? (() => true);
  const rows = { ...state.rows };
  for (const r of p.rows) {
    if (!accept(r) || rows[r._id] || state.removedAt[r._id]) continue;
    rows[r._id] = r;
  }
  return withTab({ ...state, rows }, p.tab, { loadingMore: false, moreFailed: false, hasMore: p.hasMore, cursor: p.nextCursor });
}

/** Something changed elsewhere: every OTHER tab that was loaded is refreshed when next shown. */
export function markOthersStale(state: RequestListState, exceptTab: string): RequestListState {
  const tabs = { ...state.tabs };
  for (const [k, t] of Object.entries(tabs)) if (k !== exceptTab && t.loaded && !t.stale) tabs[k] = { ...t, stale: true };
  return { ...state, tabs };
}

// ---- live changes -------------------------------------------------------------------------------

/** A request delivered live (socket). Already known -> untouched. */
export function upsertLive(state: RequestListState, row: any, now: number, rules: RowRules): RequestListState {
  if (!row?._id || state.rows[row._id]) return state;
  if (rules.accept && !rules.accept(row)) return state;
  return {
    ...state,
    rows: { ...state.rows, [row._id]: row },
    liveAt: { ...state.liveAt, [row._id]: now },
    removedAt: omit(state.removedAt, row._id),
    counts: bump(state.counts, rules.tabOf(row), 1),
  };
}

const omit = <T,>(o: Record<string, T>, key: string): Record<string, T> => {
  if (!(key in o)) return o;
  const { [key]: _gone, ...rest } = o;
  return rest;
};

/**
 * Compatibility with the screen's existing `setRequests(prev => ...)` call sites (status patches,
 * optimistic removals): `fn` receives the loaded rows, newest first, and returns the new set.
 * Rows it drops are recorded as removed; rows it replaced count as live changes; the tab totals
 * follow (a status change moves one from the old tab's total to the new one's).
 */
export function transformRows(state: RequestListState, fn: (rows: any[]) => any[], now: number, rules: RowRules): RequestListState {
  const before = sortedRows(state);
  const after = fn(before);
  const accept = rules.accept ?? (() => true);
  const rows: Record<string, any> = {};
  const liveAt = { ...state.liveAt };
  const removedAt = { ...state.removedAt };
  let counts = state.counts;

  for (const row of after) {
    if (!row?._id || !accept(row)) continue;
    rows[row._id] = row;
    const old = state.rows[row._id];
    if (!old) {
      liveAt[row._id] = now;
      counts = bump(counts, rules.tabOf(row), 1);
    } else if (old !== row) {
      liveAt[row._id] = now;
      const from = rules.tabOf(old);
      const to = rules.tabOf(row);
      if (from !== to) counts = bump(bump(counts, from, -1), to, 1);
    }
  }
  for (const old of before) {
    if (rows[old._id]) continue;
    removedAt[old._id] = now;
    delete liveAt[old._id];
    counts = bump(counts, rules.tabOf(old), -1);
  }
  return { ...state, rows, liveAt, removedAt, counts };
}

/** Sign-out / role switch: nothing of the previous account may remain. */
export const resetRequestList = (tabKeys: string[]): RequestListState => initialRequestList(tabKeys);
