import { useCallback, useEffect, useRef, useState } from "react";
import { callApi, CallHistoryItem } from "../api/call";
import { isMissed } from "../calls/history";
import { CALL_PAGE_SIZE, appendCallsPage, mergeCallsFirstPage, upsertCalls } from "../utils/callHistoryPaging";

// Paginated call history, shared by the Calls tab and the call-history screen. Each screen keeps its own
// copy of this state (and cursor). `missedOnly` pages through missed calls alone; call reset() when it changes.
//
//  - loadFirst(): the newest page (12 calls). Merged into what is on screen, never wiping it, so a
//    background reload does not re-skeletonize or lose the pages already scrolled through.
//  - loadMore(): the next older page near the bottom. Single-flight, cursor based, de-duplicated.
//  - merge(): a live socket row (a new call, or ringing -> missed / completed).
//  - reset(): a different account signed in; late responses of the previous one are discarded.
export function useCallHistory(opts: { isHidden?: (id: string) => boolean; missedOnly?: boolean } = {}) {
  const missedRef = useRef(opts.missedOnly);
  missedRef.current = opts.missedOnly;
  const isHiddenRef = useRef(opts.isHidden);
  isHiddenRef.current = opts.isHidden;

  const [items, setItemsState] = useState<CallHistoryItem[]>([]);
  const [hasMore, setHasMoreState] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);

  const itemsRef = useRef<CallHistoryItem[]>([]);
  const cursorRef = useRef<string | null>(null);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const epochRef = useRef(0);

  const setItems = useCallback((next: CallHistoryItem[] | ((prev: CallHistoryItem[]) => CallHistoryItem[])) => {
    const value = typeof next === "function" ? next(itemsRef.current) : next;
    itemsRef.current = value;
    setItemsState(value);
  }, []);
  const setHasMore = useCallback((v: boolean) => {
    hasMoreRef.current = v;
    setHasMoreState(v);
  }, []);

  const hidden = useCallback((id: string) => !!isHiddenRef.current?.(id), []);

  const loadFirst = useCallback(
    async (o: { replace?: boolean } = {}) => {
      const epoch = epochRef.current;
      const res = await callApi.getHistoryPage({ limit: CALL_PAGE_SIZE, missed: missedRef.current });
      if (epoch !== epochRef.current) return; // account changed while in flight
      const page = (res.data.calls ?? []).filter((c) => !hidden(c._id));
      const pg = res.data.pagination;
      const pageHasMore = !!pg?.hasMore;
      const merged = mergeCallsFirstPage(itemsRef.current.filter((c) => !hidden(c._id)), page, pageHasMore, !!o.replace);
      if (!merged.keptTail) {
        cursorRef.current = pg?.nextCursor ?? null;
        setHasMore(pageHasMore);
      }
      setMoreFailed(false);
      setItems(merged.items);
    },
    [hidden, setHasMore, setItems],
  );

  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current || !hasMoreRef.current || !cursorRef.current) return;
    const epoch = epochRef.current;
    const startedWith = cursorRef.current;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      const res = await callApi.getHistoryPage({ limit: CALL_PAGE_SIZE, cursor: startedWith, missed: missedRef.current });
      // A reset / refresh moved the cursor meanwhile: this page no longer fits the list.
      if (epoch !== epochRef.current || cursorRef.current !== startedWith) return;
      const pg = res.data.pagination;
      setItems((prev) => appendCallsPage(prev, res.data.calls ?? [], hidden));
      cursorRef.current = pg?.nextCursor ?? null;
      setHasMore(!!pg?.hasMore);
    } catch {
      if (epoch === epochRef.current) setMoreFailed(true); // footer offers "tap to retry"
    } finally {
      if (epoch === epochRef.current) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [hidden, setHasMore, setItems]);

  const merge = useCallback(
    (incoming: CallHistoryItem[]) => {
      const live = incoming.filter((c) => !hidden(c._id) && (!missedRef.current || isMissed(c)));
      if (live.length === 0) return;
      setItems((prev) => upsertCalls(prev, live, { ignoreOlderThanLoaded: hasMoreRef.current }));
    },
    [hidden, setItems],
  );

  /** After "clear all": the server hid everything, so there is nothing left to page. */
  const markExhausted = useCallback(() => {
    cursorRef.current = null;
    setHasMore(false);
    setMoreFailed(false);
  }, [setHasMore]);

  const reset = useCallback(() => {
    epochRef.current += 1;
    cursorRef.current = null;
    loadingMoreRef.current = false;
    setLoadingMore(false);
    setMoreFailed(false);
    setHasMore(false);
    setItems([]);
  }, [setHasMore, setItems]);

  // A response for this screen must never land after it is gone.
  useEffect(
    () => () => {
      epochRef.current += 1;
    },
    [],
  );

  return { items, setItems, hasMore, loadingMore, moreFailed, loadFirst, loadMore, merge, markExhausted, reset };
}
