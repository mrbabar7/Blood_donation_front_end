// When should a tab/screen reload because it regained focus? (pure; tested in
// tests/focusPolicy.test.ts)
//
// Reload when ANY of these holds:
//   - it never loaded successfully,
//   - the loader changed (e.g. the role switched, so a different endpoint is needed),
//   - the app's data version moved on (a mutation was sent, or a request-related
//     socket event arrived, since the last successful load),
//   - the last successful load is older than `minIntervalMs`.
// Otherwise the data on screen is exactly what a reload would return, so the
// focus reload is skipped (this is what removes a full refetch on every quick
// tab hop).
export type LastLoad = { at: number; version: number; loader: unknown };

export function shouldRefreshOnFocus(args: {
  last: LastLoad | null;
  loader: unknown;
  version: number;
  now: number;
  minIntervalMs: number;
}): boolean {
  const { last, loader, version, now, minIntervalMs } = args;
  if (!last) return true;
  if (last.loader !== loader) return true;
  if (last.version !== version) return true;
  const age = now - last.at;
  if (age < 0) return true; // clock moved backwards
  return age >= minIntervalMs;
}
