// One paged donor list, shared by every screen that finds donors (Guided Search, Add and
// Find Another Donor, replacements, a new request). Pure: the request is passed in, the
// screen is told through `onChange` (src/hooks/useDonorPages.ts connects it to React).
//   - one request at a time: fast scrolling asks once
//   - a list that was replaced or left cancels its request, and a late answer is dropped
//   - pages are joined without duplicates, in the server's order
//   - a failed page waits for a tap; scrolling on does not ask again and again
import { mergeUnique } from "../store/donorSearchLogic";

/** Donors per page: fills a phone screen (5 to 8 rows) and a little more. */
export { PAGE_SIZE as DONOR_PAGE } from "../store/donorSearchLogic";
/** The most pages one Select All reads, so a tap never walks through a whole city. */
export const FILL_PAGES = 12;

export type DonorPage<T> = { donors: T[]; nextCursor: string | null; total?: number | null };
export type FetchDonors<T> = (cursor: string | null, signal: AbortSignal) => Promise<DonorPage<T>>;
export type DonorListState<T> = {
  donors: T[];
  /** The first page. "refreshing" keeps the rows on screen. */
  status: "loading" | "refreshing" | "ready" | "error";
  /** The pages after it. */
  more: "idle" | "loading" | "error";
  hasMore: boolean;
  /** Donors on all pages, when the server said so. */
  total: number | null;
  error: unknown;
};

export const emptyDonorList = <T,>(): DonorListState<T> => ({ donors: [], status: "loading", more: "idle", hasMore: false, total: null, error: null });
const codeOf = (err: any): string | undefined => err?.response?.data?.code;

export function createDonorPager<T extends { _id: string }>(fetchDonors: FetchDonors<T>, onChange: (s: DonorListState<T>) => void) {
  let state = emptyDonorList<T>();
  let cursor: string | null = null;
  let running: { abort: AbortController; page: Promise<boolean> | null } | null = null;
  let closed = false;

  const set = (patch: Partial<DonorListState<T>>) => {
    if (closed) return;
    state = { ...state, ...patch };
    onChange(state);
  };
  const begin = () => {
    running?.abort.abort();
    return (running = { abort: new AbortController(), page: null as Promise<boolean> | null });
  };

  /** The first page. `keep`: the rows stay until fresh ones, as many as before, arrive. */
  async function load(keep = false): Promise<void> {
    const mine = begin();
    const wanted = keep ? state.donors.length : 0;
    if (keep && state.donors.length) set({ status: "refreshing", more: "idle", error: null });
    else {
      cursor = null;
      set(emptyDonorList<T>());
    }
    try {
      let donors: T[] = [];
      let next: string | null = null;
      let total: number | null = null;
      do {
        const page: DonorPage<T> = await fetchDonors(next, mine.abort.signal);
        if (closed || running !== mine) return;
        if (!next) total = page.total ?? null;
        donors = mergeUnique(donors, page.donors);
        next = page.nextCursor;
      } while (next && donors.length < wanted);
      running = null;
      cursor = next;
      set({ donors, total, hasMore: !!next, status: "ready", more: "idle", error: null });
    } catch (error) {
      if (closed || running !== mine) return;
      running = null;
      set(state.donors.length ? { status: "ready" } : { status: "error", error });
    }
  }

  /** The next page, once. True when donors may have been added. */
  function readNext(): Promise<boolean> {
    if (running?.page) return running.page; // already on its way
    if (closed || running || !cursor || state.status !== "ready") return Promise.resolve(false);
    const mine = begin();
    set({ more: "loading" });
    mine.page = (async () => {
      try {
        const page = await fetchDonors(cursor, mine.abort.signal);
        if (closed || running !== mine) return false;
        running = null;
        cursor = page.nextCursor;
        set({ donors: mergeUnique(state.donors, page.donors), hasMore: !!cursor, more: "idle" });
        return true;
      } catch (error) {
        if (closed || running !== mine) return false;
        running = null;
        // The list behind the cursor changed: start it again
        if (codeOf(error) === "INVALID_CURSOR") await load(true);
        else set({ more: "error" });
        return false;
      }
    })();
    return mine.page;
  }

  return {
    get state() {
      return state;
    },
    load,
    /** Near the end of the list. Does nothing while a page loads or after one failed. */
    nearEnd: () => {
      if (state.more !== "error") void readNext();
    },
    /** "Show More", and trying a failed page again. */
    showMore: () => readNext(),
    /** Reads on until `enough` donors are there, the list ends, or the page limit. */
    async fill(enough: (donors: T[]) => boolean): Promise<T[]> {
      for (let n = 0; n < FILL_PAGES && !enough(state.donors); n += 1) if (!(await readNext())) break;
      return state.donors;
    },
    patch: (id: string, change: Partial<T>) => set({ donors: state.donors.map((x) => (x._id === id ? { ...x, ...change } : x)) }),
    close: () => {
      closed = true;
      running?.abort.abort();
      running = null;
    },
  };
}
export type DonorPager<T extends { _id: string }> = ReturnType<typeof createDonorPager<T>>;
