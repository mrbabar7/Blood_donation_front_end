// Pure helpers behind the nearby-donor feed (no React / Redux / RN imports, so
// they run under plain Node in tests/donorSearchLogic.test.ts).

// Seeker Home loads 10 donors per request (first page and every scroll batch).
export const PAGE_SIZE = 10;

// Seeker Home loads donors within this radius of the seeker's current location on open.
export const DEFAULT_NEARBY_KM = 12;

// Stale-while-revalidate policy for the cached FIRST page of a query:
//   age <= FRESH_MS            -> show cache, do not hit the network
//   FRESH_MS < age <= STALE_MS -> show cache immediately, revalidate silently
//   age > STALE_MS             -> ignore cache, show skeletons, fetch
// Donor availability/online state changes quickly, hence the short windows.
export const FRESH_MS = 30_000;
export const STALE_MS = 10 * 60_000;

export type DonorSearchFilters = {
  bloodGroups: string[];
  availableOnly: boolean;
  province: string | null;
  city: string | null;
  maxDistanceKm: number | null;
  // "Show Compensation-based Donors too" - off by default (voluntary donors only).
  includeCompensation: boolean;
  userLocation: { latitude: number; longitude: number } | null;
  geoProvince: string | null;
  geoCity: string | null;
  // Board 15 "Sort by Distance or Seekability" (new engine only). Absent means distance.
  sortBy?: DonorSortBy;
};

export type DonorSortBy = "distance" | "seekability";

export const EMPTY_FILTERS: DonorSearchFilters = {
  bloodGroups: [],
  availableOnly: false,
  province: null,
  city: null,
  maxDistanceKm: null,
  includeCompensation: false,
  userLocation: null,
  geoProvince: null,
  geoCity: null,
};

// Seeker Home / Filters are SINGLE-select: at most one blood group is ever part of a query.
// Enforced here (the source of truth, applied by the store on every entry point) so a stray
// multi-value array can never reach the API - not just in the chip styling. If several are
// passed the most recently added one (last) wins.
export function singleGroupList(groups: string[] | null | undefined): string[] {
  const list = Array.isArray(groups) ? groups.filter((g) => typeof g === "string" && g.length > 0) : [];
  return list.length > 1 ? [list[list.length - 1]] : list;
}

// Tap on a blood-group chip: picking another group replaces the previous one; tapping the
// selected group again deselects it (back to the "pick a blood group" state).
export function toggleSingleGroup(current: string[] | null | undefined, group: string): string[] {
  return (current ?? []).includes(group) && (current ?? []).length === 1 ? [] : [group];
}

export function normalizeFilters<T extends DonorSearchFilters>(f: T): T {
  const groups = singleGroupList(f.bloodGroups);
  // Location modes are mutually exclusive at the search-state boundary too:
  // a live GPS query can never accidentally carry an older manual province/city.
  if (f.userLocation && (f.province || f.city)) {
    return { ...f, bloodGroups: groups, province: null, city: null };
  }
  return groups.length === f.bloodGroups.length ? f : { ...f, bloodGroups: groups };
}

// A blood group is REQUIRED to search: with none selected Seeker Home shows an
// empty "pick a blood group" state and nothing is fetched (the backend also
// returns an empty list for a missing group - it never means "all donors").
export function canSearchDonors(f: Pick<DonorSearchFilters, "bloodGroups">): boolean {
  return f.bloodGroups.length > 0;
}

// Identity of a result list. Anything that changes the list changes the key
// (so pagination resets and old responses are discarded). Coordinates are
// rounded to 3 decimals (~110 m) so standing still keeps hitting the cache.
export function donorQueryKey(f: DonorSearchFilters): string {
  const loc = f.userLocation
    ? `${f.userLocation.latitude.toFixed(3)},${f.userLocation.longitude.toFixed(3)}`
    : "-";
  return JSON.stringify([
    [...f.bloodGroups].sort(),
    f.availableOnly ? 1 : 0,
    (f.province ?? "").trim().toLowerCase(),
    (f.city ?? "").trim().toLowerCase(),
    f.maxDistanceKm ?? 0,
    f.includeCompensation ? 1 : 0,
    loc,
    (f.geoProvince ?? "").trim().toLowerCase(),
    (f.geoCity ?? "").trim().toLowerCase(),
    f.sortBy === "seekability" ? "s" : "d",
  ]);
}

// Query-string params for GET /seeker/nearby-donors.
export function buildNearbyParams(f: DonorSearchFilters, cursor?: string | null) {
  return {
    bloodType: f.bloodGroups.length > 0 ? singleGroupList(f.bloodGroups)[0] : undefined,
    availableOnly: f.availableOnly || undefined,
    province: f.province ?? undefined,
    district: f.city ?? undefined,
    userLat: f.userLocation?.latitude,
    userLng: f.userLocation?.longitude,
    maxDistanceKm: f.maxDistanceKm ?? undefined,
    includeCompensation: f.includeCompensation || undefined,
    geoProvince: f.geoProvince ?? undefined,
    geoDistrict: f.geoCity ?? undefined,
    sortBy: f.sortBy === "seekability" ? "seekability" : undefined,
    limit: PAGE_SIZE,
    cursor: cursor ?? undefined,
  };
}

// Appends `incoming` to `existing`, dropping any donor already present (pages
// can overlap when donors change between requests). Returns `existing`
// unchanged (same reference) when nothing new arrived.
export function mergeUnique<T extends { _id: string }>(existing: T[], incoming: T[]): T[] {
  const seen = new Set<string>();
  for (const d of existing) seen.add(d._id);
  const fresh: T[] = [];
  for (const d of incoming) {
    if (seen.has(d._id)) continue;
    seen.add(d._id);
    fresh.push(d);
  }
  return fresh.length === 0 ? existing : existing.concat(fresh);
}

// De-duplicates a single page (first-page responses).
export function uniqueById<T extends { _id: string }>(list: T[]): T[] {
  return mergeUnique([], list);
}

export type CacheDisposition = "fresh" | "stale" | "expired";

export function cacheDisposition(savedAt: number, now: number = Date.now()): CacheDisposition {
  const age = now - savedAt;
  if (age < 0) return "expired"; // clock moved backwards: don't trust it
  if (age <= FRESH_MS) return "fresh";
  if (age <= STALE_MS) return "stale";
  return "expired";
}
