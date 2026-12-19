import { createAsyncThunk, createSelector, createSlice, PayloadAction, ThunkAction, UnknownAction } from "@reduxjs/toolkit";
import { seekerApi } from "../api/seeker";
import { apiError } from "../api/client";
import {
  DonorSearchFilters,
  EMPTY_FILTERS,
  buildNearbyParams,
  cacheDisposition,
  canSearchDonors,
  donorQueryKey,
  mergeUnique,
  normalizeFilters,
  uniqueById,
} from "./donorSearchLogic";
import { readCachedFirstPage, writeCachedFirstPage } from "./donorSearchCache";

// ---------------------------------------------------------------------------
// Nearby-donor feed: filters, results, cursor pagination.
//
// Guarantees
//  * One list per query. Any change to filters / location / blood group calls
//    `openDonorSearch`, which resets items + cursor (`queryChanged`).
//  * Stale responses can never overwrite the current query: every request
//    stores its id in `activeRequestId` when it starts and its result is
//    applied only if that id is still the active one (older requests are also
//    aborted over the wire).
//  * Only one request is in flight at a time (`condition` + abort-on-restart).
//  * Pages are appended through `mergeUnique`, so overlapping pages never
//    produce duplicate rows.
// ---------------------------------------------------------------------------

export type NearbyDonor = {
  _id: string;
  userId?: string;
  fullName: string;
  bloodType: string;
  province?: string;
  district: string;
  profilePicture?: string;
  isOnline?: boolean;
  lastSeen?: string | null;
  isAvailable: boolean;
  daysRemaining?: number;
  rating?: number;
  totalRatings?: number;
  distanceKm?: number | null;
  // Set instead of distanceKm when the donor turned off "Show exact distance".
  distanceBand?: string | null;
  mobileNumber?: string | null;
  requestStatus?: string | null;
  requestId?: string | null;
  // Voluntary (green badge) vs compensation-based, decided by the backend.
  donorType?: "VOLUNTARY" | "COMPENSATION";
  badge?: "VOLUNTARY_HERO" | null;
  // Resting donors: UTC instant they return + whether this seeker asked to be notified.
  isResting?: boolean;
  nextAvailableDate?: string | null;
  isSubscribed?: boolean;
};

export type FetchError = { message: string; kind: "network" | "server" | "client"; code?: string };

export type DonorSearchState = {
  ownerId: string | null;
  // Filters of the query whose results are loaded / loading (used by thunks).
  filters: DonorSearchFilters;
  // What the filter chips / sheet currently show. Updated instantly on every
  // tap; `filters` follows once the (debounced) search actually starts.
  draftFilters: DonorSearchFilters;
  queryKey: string | null;
  items: NearbyDonor[];
  nextCursor: string | null;
  hasMore: boolean;
  // First page: idle -> loading (skeleton) | refreshing (rows stay) -> success | error
  status: "idle" | "loading" | "refreshing" | "success" | "error";
  // Next pages (footer): idle | loading | error
  pageStatus: "idle" | "loading" | "error";
  error: FetchError | null;
  pageError: FetchError | null;
  activeRequestId: string | null;
  fetchedAt: number | null;
  fromCache: boolean;
};

const initialState: DonorSearchState = {
  ownerId: null,
  filters: EMPTY_FILTERS,
  draftFilters: EMPTY_FILTERS,
  queryKey: null,
  items: [],
  nextCursor: null,
  hasMore: false,
  status: "idle",
  pageStatus: "idle",
  error: null,
  pageError: null,
  activeRequestId: null,
  fetchedAt: null,
  fromCache: false,
};

type SliceState = { donorSearch: DonorSearchState };
type ThunkConfig = { state: SliceState; rejectValue: FetchError };
type Page = { donors: NearbyDonor[]; nextCursor: string | null; hasMore: boolean; fetchedAt: number };

function toFetchError(err: any): FetchError {
  const status = err?.response?.status;
  const code: string | undefined = err?.response?.data?.code;
  const kind: FetchError["kind"] = !err?.response ? "network" : status >= 500 ? "server" : "client";
  return { message: apiError(err).message, kind, code };
}

function normalizePage(data: any): Page {
  const donors: NearbyDonor[] = Array.isArray(data?.donors) ? data.donors : [];
  const nextCursor: string | null = typeof data?.pagination?.nextCursor === "string" ? data.pagination.nextCursor : null;
  return { donors, nextCursor, hasMore: !!data?.pagination?.hasMore && !!nextCursor, fetchedAt: Date.now() };
}

// ---- async thunks ----------------------------------------------------------

export const fetchFirstPage = createAsyncThunk<
  Page,
  { filters: DonorSearchFilters; background?: boolean },
  ThunkConfig
>("donorSearch/fetchFirstPage", async ({ filters }, { signal, rejectWithValue, getState }) => {
  try {
    const res = await seekerApi.nearbyDonors(buildNearbyParams(filters), signal);
    const page = normalizePage(res.data);
    page.donors = uniqueById(page.donors);
    const { ownerId } = getState().donorSearch;
    if (ownerId && !signal.aborted) {
      // Fire-and-forget: persisting must never delay or fail the search.
      void writeCachedFirstPage(ownerId, donorQueryKey(filters), {
        items: page.donors,
        nextCursor: page.nextCursor,
        hasMore: page.hasMore,
        savedAt: page.fetchedAt,
      });
    }
    return page;
  } catch (err) {
    return rejectWithValue(toFetchError(err));
  }
});

export const fetchNextPage = createAsyncThunk<
  Page,
  { queryKey: string; cursor: string; filters: DonorSearchFilters },
  ThunkConfig
>(
  "donorSearch/fetchNextPage",
  async ({ filters, cursor }, { signal, rejectWithValue }) => {
    try {
      const res = await seekerApi.nearbyDonors(buildNearbyParams(filters, cursor), signal);
      return normalizePage(res.data);
    } catch (err) {
      return rejectWithValue(toFetchError(err));
    }
  },
  {
    // Concurrent-request guard: never start a page fetch while the first page
    // (or another page) is loading, when nothing follows, or for a query that
    // is no longer the active one.
    condition: ({ queryKey }, { getState }) => {
      const s = getState().donorSearch;
      return s.queryKey === queryKey && s.status === "success" && s.pageStatus !== "loading" && s.hasMore && !!s.nextCursor;
    },
  },
);

// ---- slice -----------------------------------------------------------------

const slice = createSlice({
  name: "donorSearch",
  initialState,
  reducers: {
    // Login / logout / account switch: a different user never inherits results.
    sessionChanged(state, action: PayloadAction<string | null>) {
      if (state.ownerId === action.payload) return;
      return { ...initialState, ownerId: action.payload };
    },
    // Filters / location / blood group changed: reset the list + pagination.
    queryChanged(state, action: PayloadAction<DonorSearchFilters>) {
      const next = normalizeFilters(action.payload);
      state.filters = next;
      state.draftFilters = next;
      state.queryKey = donorQueryKey(next);
      state.items = [];
      state.nextCursor = null;
      state.hasMore = false;
      state.status = "loading";
      state.pageStatus = "idle";
      state.error = null;
      state.pageError = null;
      state.activeRequestId = null;
      state.fetchedAt = null;
      state.fromCache = false;
    },
    // No blood group selected: nothing to search. Empties the list and returns to
    // the idle ("pick a blood group") state without a request.
    feedCleared(state, action: PayloadAction<DonorSearchFilters>) {
      const next = normalizeFilters(action.payload);
      state.filters = next;
      state.draftFilters = next;
      state.queryKey = null;
      state.items = [];
      state.nextCursor = null;
      state.hasMore = false;
      state.status = "idle";
      state.pageStatus = "idle";
      state.error = null;
      state.pageError = null;
      state.activeRequestId = null;
      state.fetchedAt = null;
      state.fromCache = false;
    },
    // UI-only: reflect a chip tap immediately, before the debounced search runs.
    draftFiltersEdited(state, action: PayloadAction<DonorSearchFilters>) {
      state.draftFilters = normalizeFilters(action.payload);
    },
    // Persisted first page loaded for the *current* query (SWR "stale" part).
    cacheHydrated(
      state,
      action: PayloadAction<{ queryKey: string; items: NearbyDonor[]; nextCursor: string | null; hasMore: boolean; savedAt: number }>,
    ) {
      const p = action.payload;
      // Ignore if the query moved on, or the network already answered.
      if (state.queryKey !== p.queryKey || state.status !== "loading" || state.items.length > 0) return;
      state.items = uniqueById(p.items);
      state.nextCursor = p.nextCursor;
      state.hasMore = p.hasMore;
      // The network request now runs alongside the cache read: while it is still
      // on the wire the cached rows are shown as a silent refresh, so a repeated
      // search for the same query is recognised as "already running".
      state.status = state.activeRequestId ? "refreshing" : "success";
      state.fetchedAt = p.savedAt;
      state.fromCache = true;
    },
    // Live update of one row (socket status events, Notify result, rating...).
    donorPatched(state, action: PayloadAction<{ donorId?: string; requestId?: string; patch: Partial<NearbyDonor> }>) {
      const { donorId, requestId, patch } = action.payload;
      for (const d of state.items) {
        if ((requestId && d.requestId === requestId) || (donorId && d._id === donorId)) Object.assign(d, patch);
      }
    },
  },
  extraReducers: (builder) => {
    builder
      // ---- first page ----
      .addCase(fetchFirstPage.pending, (state, action) => {
        const { filters, background } = action.meta.arg;
        const key = donorQueryKey(filters);
        state.activeRequestId = action.meta.requestId;
        state.pageStatus = "idle";
        state.pageError = null;
        state.error = null;
        if (background && state.queryKey === key && state.items.length > 0) {
          state.status = "refreshing"; // rows stay on screen
        } else {
          state.filters = filters;
          state.queryKey = key;
          state.items = [];
          state.nextCursor = null;
          state.hasMore = false;
          state.status = "loading";
          state.fromCache = false;
        }
      })
      .addCase(fetchFirstPage.fulfilled, (state, action) => {
        if (state.activeRequestId !== action.meta.requestId) return; // superseded
        state.items = action.payload.donors;
        state.nextCursor = action.payload.nextCursor;
        state.hasMore = action.payload.hasMore;
        state.status = "success";
        state.fetchedAt = action.payload.fetchedAt;
        state.fromCache = false;
        state.activeRequestId = null;
      })
      .addCase(fetchFirstPage.rejected, (state, action) => {
        if (action.meta.aborted) {
          // Cancelled because a fresh cached page made the request unnecessary:
          // nothing else replaced it, so release the slot (a superseded request
          // has already been replaced and is left alone).
          if (state.activeRequestId === action.meta.requestId) {
            state.activeRequestId = null;
            if (state.status === "refreshing") state.status = "success";
          }
          return;
        }
        if (state.activeRequestId !== action.meta.requestId) return;
        state.activeRequestId = null;
        state.error = action.payload ?? { message: action.error.message ?? "Request failed", kind: "client" };
        // A failed background revalidation keeps the (stale) rows visible.
        state.status = state.items.length > 0 ? "success" : "error";
      })
      // ---- next pages ----
      .addCase(fetchNextPage.pending, (state, action) => {
        state.pageStatus = "loading";
        state.pageError = null;
        state.activeRequestId = action.meta.requestId;
      })
      .addCase(fetchNextPage.fulfilled, (state, action) => {
        if (state.activeRequestId !== action.meta.requestId || state.queryKey !== action.meta.arg.queryKey) return;
        state.items = mergeUnique(state.items, action.payload.donors);
        state.nextCursor = action.payload.nextCursor;
        state.hasMore = action.payload.hasMore;
        state.pageStatus = "idle";
        state.activeRequestId = null;
      })
      .addCase(fetchNextPage.rejected, (state, action) => {
        if (action.meta.condition || action.meta.aborted) return; // skipped / cancelled: no state change
        if (state.activeRequestId !== action.meta.requestId) return;
        state.activeRequestId = null;
        state.pageStatus = "error";
        state.pageError = action.payload ?? { message: action.error.message ?? "Request failed", kind: "client" };
      });
  },
});

export const { sessionChanged, queryChanged, feedCleared, draftFiltersEdited, cacheHydrated, donorPatched } = slice.actions;
export default slice.reducer;

// ---- orchestration ---------------------------------------------------------

type AppThunk<R = void> = ThunkAction<R, SliceState, unknown, UnknownAction>;

// The request currently on the wire (first page OR next page). Restarting the
// search aborts it so a slow, superseded response is cancelled, not just ignored.
let inflight: { abort: (reason?: string) => void } | null = null;

export function cancelDonorSearch() {
  inflight?.abort("superseded");
  inflight = null;
}

const runFirstPage =
  (filters: DonorSearchFilters, background: boolean): AppThunk<Promise<unknown>> =>
  (dispatch) => {
    inflight?.abort("superseded");
    const request = dispatch(fetchFirstPage({ filters, background }));
    inflight = request;
    return request;
  };

/**
 * Entry point for every search (mount, chip tap, filter sheet, pull-to-refresh).
 *  - same query, fresh data            -> nothing to do
 *  - same query, stale data            -> keep rows, revalidate silently
 *  - same query + `force` (pull down)  -> keep rows, refetch
 *  - new query                         -> reset list + cursor, show skeletons,
 *                                         use the persisted first page if any,
 *                                         then fetch / revalidate
 */
export const openDonorSearch =
  (filters: DonorSearchFilters, opts: { force?: boolean } = {}): AppThunk<Promise<void>> =>
  async (dispatch, getState) => {
    filters = normalizeFilters(filters); // single-select is enforced here, not only in the chips
    // Required parameter: no blood group -> no request, no results.
    if (!canSearchDonors(filters)) {
      cancelDonorSearch();
      dispatch(feedCleared(filters));
      return;
    }
    const key = donorQueryKey(filters);
    const s = getState().donorSearch;
    const sameQuery = s.queryKey === key;

    if (sameQuery && s.status !== "idle" && s.status !== "error") {
      if (opts.force) {
        await dispatch(runFirstPage(filters, true));
        return;
      }
      if (s.status === "loading" || s.status === "refreshing") return; // identical request already running
      if (s.fetchedAt != null) {
        const d = cacheDisposition(s.fetchedAt);
        if (d === "fresh") return;
        if (d === "stale") {
          await dispatch(runFirstPage(filters, true));
          return;
        }
      }
    }

    // New (or expired / failed) query: reset the list and pagination.
    cancelDonorSearch();
    dispatch(queryChanged(filters));

    const ownerId = getState().donorSearch.ownerId;
    if (opts.force || !ownerId) {
      await dispatch(runFirstPage(filters, false));
      return;
    }

    // The network request starts NOW, in parallel with the persisted-cache read.
    // Before, every search first waited for AsyncStorage (a miss or a stale hit
    // still ended in a network call that could only start after the read).
    //  - cache answers first and is stale  -> rows appear at once, the request
    //    already running replaces them (same result as the old "revalidate")
    //  - network answers first             -> the late cache result is ignored
    //    (cacheHydrated only applies while the query is still empty + loading)
    //  - cache is still FRESH (< 30 s)     -> the request is cancelled again, so
    //    a fresh cache still means no network call, exactly as before
    const request = dispatch(runFirstPage(filters, false));
    const cachedRead = readCachedFirstPage(ownerId, key);
    const cached = await cachedRead;
    if (cached && getState().donorSearch.queryKey === key) {
      const before = getState().donorSearch;
      dispatch(cacheHydrated({ queryKey: key, ...cached }));
      const hydrated = getState().donorSearch;
      if (hydrated.fromCache && before.items.length === 0 && cacheDisposition(cached.savedAt) === "fresh") {
        cancelDonorSearch();
        return;
      }
    }
    await request;
  };

const startNextPage =
  (): AppThunk<Promise<unknown> | undefined> =>
  (dispatch, getState) => {
    const s = getState().donorSearch;
    if (!s.queryKey || !s.nextCursor || !s.hasMore || s.status !== "success" || s.pageStatus === "loading") return undefined;
    const request = dispatch(fetchNextPage({ queryKey: s.queryKey, cursor: s.nextCursor, filters: s.filters }));
    inflight = request;
    return request;
  };

/**
 * Called by the list's onEndReached. Safe to call repeatedly. After a failed
 * page it does nothing (no retry storm while the user keeps scrolling) - the
 * footer's Retry button is the only way to try again.
 */
export const loadMoreDonors =
  (): AppThunk<Promise<unknown> | undefined> =>
  (dispatch, getState) => {
    if (getState().donorSearch.pageStatus === "error") return undefined;
    return dispatch(startNextPage());
  };

/** Footer "Retry". A cursor the server no longer accepts restarts the query. */
export const retryNextPage =
  (): AppThunk<Promise<unknown> | undefined> =>
  (dispatch, getState) => {
    const s = getState().donorSearch;
    if (s.pageError?.code === "INVALID_CURSOR") return dispatch(openDonorSearch(s.filters, { force: true }));
    return dispatch(startNextPage());
  };

// ---- selectors (primitive / memoized so components re-render selectively) ---

export const selectDonorItems = (s: SliceState) => s.donorSearch.items;
export const selectDonorDraftFilters = (s: SliceState) => s.donorSearch.draftFilters;
export const selectDonorFetchedAt = (s: SliceState) => s.donorSearch.fetchedAt;
export const selectDonorStatus = (s: SliceState) => s.donorSearch.status;
export const selectDonorError = (s: SliceState) => s.donorSearch.error;
export const selectDonorHasMore = (s: SliceState) => s.donorSearch.hasMore;
export const selectDonorPageStatus = (s: SliceState) => s.donorSearch.pageStatus;
export const selectDonorCount = (s: SliceState) => s.donorSearch.items.length;

export const selectDonorFooter = createSelector(
  [selectDonorPageStatus, selectDonorHasMore, selectDonorCount],
  (pageStatus, hasMore, count) => ({ pageStatus, hasMore, hasItems: count > 0 }),
);
