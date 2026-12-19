// Generic helpers for lists shown NEWEST FIRST and loaded page by page (notifications today).
// Pure (no React / RN), so they run under plain Node in tests/listPagination.test.ts.

export type Accessors<T> = { id: (t: T) => string; ms: (t: T) => number };

/**
 * Applies a freshly loaded FIRST page to the list already on screen.
 *  - `replace` (pull-to-refresh): the page IS the list.
 *  - otherwise rows from pages the user already scrolled through stay below the new first
 *    page, unless they are newer than the page's last row (the server would have listed them,
 *    so they no longer exist).
 * `keptTail` tells the caller to keep its existing cursor / hasMore instead of the page's.
 */
export function mergeFirstPageDesc<T>(
  prev: T[],
  page: T[],
  pageHasMore: boolean,
  replace: boolean,
  a: Accessors<T>,
): { items: T[]; keptTail: boolean } {
  if (replace || !pageHasMore || page.length === 0) return { items: page, keptTail: false };
  const pageIds = new Set(page.map(a.id));
  const boundary = a.ms(page[page.length - 1]);
  const tail = prev.filter((x) => !pageIds.has(a.id(x)) && a.ms(x) <= boundary);
  return { items: [...page, ...tail], keptTail: tail.length > 0 };
}

/** Appends an OLDER page; rows already present (or `skip`ped, e.g. deleted this session) are ignored. */
export function appendPageDesc<T>(prev: T[], page: T[], a: Accessors<T>, skip?: (id: string) => boolean): T[] {
  const have = new Set(prev.map(a.id));
  const fresh = page.filter((x) => {
    const id = a.id(x);
    return !have.has(id) && !(skip && skip(id));
  });
  return fresh.length === 0 ? prev : [...prev, ...fresh];
}
