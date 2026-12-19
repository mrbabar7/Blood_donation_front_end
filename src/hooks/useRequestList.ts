import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import {
  RequestListState,
  RowRules,
  applyFirstPage,
  applyMorePage,
  failMore,
  initialRequestList,
  markOthersStale,
  sortedRows,
  startMore,
  transformRows,
  upsertLive,
} from "../utils/requestPaging";

export const REQUEST_PAGE_SIZE = 10;

export type RequestPage = {
  rows: any[];
  hasMore: boolean;
  nextCursor: string | null;
  counts?: Record<string, number> | null;
  /** The untouched response body, for role-specific extras (serverTime, renotify flags...). */
  raw: any;
};

type Action =
  | { type: "first"; page: Parameters<typeof applyFirstPage>[1] }
  | { type: "moreStart"; tab: string }
  | { type: "moreDone"; page: Parameters<typeof applyMorePage>[1] }
  | { type: "moreFail"; tab: string }
  | { type: "stale"; except: string }
  | { type: "live"; row: any; now: number }
  | { type: "transform"; fn: (rows: any[]) => any[]; now: number }
  | { type: "reset" };

export function useRequestList(opts: {
  tabKeys: string[];
  rules: RowRules;
  fetchPage: (
    tab: string,
    cursor: string | null,
    fresh: boolean,
  ) => Promise<RequestPage>;
}) {
  const rulesRef = useRef(opts.rules);
  rulesRef.current = opts.rules;
  const fetchRef = useRef(opts.fetchPage);
  fetchRef.current = opts.fetchPage;
  const tabKeys = useRef(opts.tabKeys).current;

  const reducer = useCallback(
    (state: RequestListState, a: Action): RequestListState => {
      const rules = rulesRef.current;
      switch (a.type) {
        case "first":
          return applyFirstPage(state, a.page, rules);
        case "moreStart":
          return startMore(state, a.tab);
        case "moreDone":
          return applyMorePage(state, a.page, rules);
        case "moreFail":
          return failMore(state, a.tab);
        case "stale":
          return markOthersStale(state, a.except);
        case "live":
          return upsertLive(state, a.row, a.now, rules);
        case "transform":
          return transformRows(state, a.fn, a.now, rules);
        case "reset":
          return initialRequestList(tabKeys);
      }
    },
    [tabKeys],
  );
  const [state, dispatch] = useReducer(reducer, tabKeys, initialRequestList);

  // Latest state for guards that must not wait for a render.
  const stateRef = useRef(state);
  stateRef.current = state;
  const epochRef = useRef(0);
  const firstInFlight = useRef<Record<string, Promise<any> | undefined>>({});
  const moreInFlight = useRef<Record<string, boolean>>({});

  useEffect(
    () => () => {
      epochRef.current += 1; // a response must never land after the screen is gone
    },
    [],
  );

  const loadFirst = useCallback(
    (
      tab: string,
      o: { replace?: boolean; fresh?: boolean } = {},
    ): Promise<any> => {
      // Two asks for the same tab (focus refresh + tab switch) share one request - except a
      // pull-to-refresh, which must always reach the server.
      const existing = firstInFlight.current[tab];
      if (existing && !o.replace && !o.fresh) return existing;
      const epoch = epochRef.current;
      const startedAt = Date.now();
      const p = fetchRef
        .current(tab, null, !!o.fresh || !!o.replace)
        .then((page) => {
          if (epoch !== epochRef.current) return page.raw; // account / role changed while in flight
          dispatch({
            type: "first",
            page: {
              tab,
              rows: page.rows,
              hasMore: page.hasMore,
              nextCursor: page.nextCursor,
              counts: page.counts,
              startedAt,
              replace: o.replace,
            },
          });
          return page.raw;
        });
      const tracked = p.finally(() => {
        if (firstInFlight.current[tab] === tracked)
          firstInFlight.current[tab] = undefined;
      });
      firstInFlight.current[tab] = tracked;
      return tracked;
    },
    [],
  );

  const loadMore = useCallback(async (tab: string): Promise<void> => {
    const t = stateRef.current.tabs[tab];
    if (!t || !t.loaded || !t.hasMore || !t.cursor || moreInFlight.current[tab])
      return;
    const epoch = epochRef.current;
    const fromCursor = t.cursor;
    moreInFlight.current[tab] = true;
    dispatch({ type: "moreStart", tab });
    try {
      const page = await fetchRef.current(tab, fromCursor, false);
      if (epoch !== epochRef.current) return;
      dispatch({
        type: "moreDone",
        page: {
          tab,
          rows: page.rows,
          hasMore: page.hasMore,
          nextCursor: page.nextCursor,
          fromCursor,
        },
      });
    } catch {
      if (epoch === epochRef.current) dispatch({ type: "moreFail", tab }); // footer offers "tap to retry"
    } finally {
      moreInFlight.current[tab] = false;
    }
  }, []);

  /** First time a tab is shown (or after something changed): load its newest page. */
  const ensureTab = useCallback(
    (tab: string): Promise<any> | undefined => {
      const t = stateRef.current.tabs[tab];
      if (t && t.loaded && !t.stale) return undefined;
      return loadFirst(tab);
    },
    [loadFirst],
  );

  const markStale = useCallback(
    (except: string) => dispatch({ type: "stale", except }),
    [],
  );
  const upsert = useCallback(
    (row: any) => dispatch({ type: "live", row, now: Date.now() }),
    [],
  );
  const setRows = useCallback(
    (next: any[] | ((prev: any[]) => any[])) =>
      dispatch({
        type: "transform",
        fn: typeof next === "function" ? next : () => next,
        now: Date.now(),
      }),
    [],
  );
  const reset = useCallback(() => {
    epochRef.current += 1;
    firstInFlight.current = {};
    moreInFlight.current = {};
    dispatch({ type: "reset" });
  }, []);

  const rows = useMemo(() => sortedRows(state), [state.rows]);
  return {
    rows,
    tabs: state.tabs,
    counts: state.counts,
    loadFirst,
    loadMore,
    ensureTab,
    markStale,
    upsert,
    setRows,
    reset,
  };
}
