// Everything the app asks the phone about where it is: permission, the location switch, the
// position, and the names around it. Screens use this instead of expo-location, so each failure
// has one name and nothing can wait for ever.
import * as Location from "expo-location";
import { Linking, Platform } from "react-native";
import type { DetectedPlace, LocateProblem, LocateStage } from "./form";
import type { Regions } from "./regions";
import { addressLineFrom, fitsCity, resolveArea, type AreaResult, type GeocodedPlace, type LatLng } from "./resolve";

const GEOCODE_MS = 8000;
/** Rougher than this, the position may be in the next village. */
const ROUGH_METERS = 1000;

/** Rejects after `ms`; the work behind it is left to finish on its own. */
export function withDeadline<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    work.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); },
    );
  });
}

export type Fix = LatLng & { accuracy: number | null };
const usable = (c: { latitude?: number; longitude?: number } | null | undefined): boolean =>
  !!c && Number.isFinite(c.latitude) && Number.isFinite(c.longitude) && !(c.latitude === 0 && c.longitude === 0);
const toFix = (c: { latitude: number; longitude: number; accuracy?: number | null }): Fix => ({ latitude: c.latitude, longitude: c.longitude, accuracy: c.accuracy ?? null });

/**
 * The current position. A new install has no cached fix and its first balanced request can come
 * back empty or never answer, so a precise one follows at once, and a recent known position is
 * the last resort. Null when every attempt failed.
 */
async function readFix({ precise = false, maxAgeMs = 10 * 60_000 } = {}): Promise<Fix | null> {
  const { Balanced, High } = Location.Accuracy;
  const attempts: [Location.Accuracy, number][] = precise ? [[High, 12000], [Balanced, 8000]] : [[Balanced, 8000], [High, 12000]];
  for (const [accuracy, ms] of attempts) {
    try {
      const pos = await withDeadline(Location.getCurrentPositionAsync({ accuracy }), ms);
      if (usable(pos?.coords)) return toFix(pos.coords);
    } catch {
      // the next attempt
    }
  }
  try {
    const last = await withDeadline(Location.getLastKnownPositionAsync({ maxAge: maxAgeMs }), 3000);
    if (last && usable(last.coords)) return toFix(last.coords);
  } catch {
    // no known position either
  }
  return null;
}

export type LocateOptions = {
  /** Ask for the permission, and to switch location on. "permission": only the first. Off: only look, never show a prompt. */
  ask?: boolean | "permission";
  /** Start with the most exact reading, for a pin or an address. */
  precise?: boolean;
  maxAgeMs?: number;
  onStage?: (stage: LocateStage) => void;
};
export type LocateResult = { ok: true; fix: Fix } | { ok: false; problem: "permission_denied" | "permission_blocked" | "services_off" | "no_position"; /** The person was never asked. */ unasked?: boolean };

export async function locateDevice({ ask = true, onStage, ...read }: LocateOptions = {}): Promise<LocateResult> {
  try {
    onStage?.("permission");
    let perm = await Location.getForegroundPermissionsAsync();
    if (perm.status !== "granted" && ask && perm.canAskAgain !== false) perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== "granted") return { ok: false, problem: perm.canAskAgain === false ? "permission_blocked" : "permission_denied", ...(perm.status === "undetermined" ? { unasked: true } : {}) };

    if (!(await Location.hasServicesEnabledAsync().catch(() => true))) {
      // Android can offer to switch it on right here; a "no" rejects
      if (ask !== true || Platform.OS !== "android") return { ok: false, problem: "services_off" };
      const on = await Location.enableNetworkProviderAsync().then(() => true, () => false);
      if (!on) return { ok: false, problem: "services_off" };
    }
    onStage?.("position");
    const fix = await readFix(read);
    return fix ? { ok: true, fix } : { ok: false, problem: "no_position" };
  } catch {
    return { ok: false, problem: "no_position" };
  }
}

/** The last known position, only if the permission is already there. Never shows a prompt. */
export async function knownPosition(): Promise<LatLng | null> {
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    if (perm.status !== "granted") return null;
    const last = await withDeadline(Location.getLastKnownPositionAsync(), 3000);
    return last && usable(last.coords) ? { latitude: last.coords.latitude, longitude: last.coords.longitude } : null;
  } catch {
    return null;
  }
}

/** What the geocoder says about a position: {} when it knows nothing there, null when it can't be reached. */
export async function placeNames(at: LatLng): Promise<GeocodedPlace | null> {
  try {
    const found = await withDeadline(Location.reverseGeocodeAsync({ latitude: at.latitude, longitude: at.longitude }), GEOCODE_MS);
    return found?.[0] ?? {};
  } catch {
    return null;
  }
}

export type PlaceResult = { ok: true; place: DetectedPlace } | { ok: false; problem: LocateProblem };

/** Province, nearest listed city and address line of a point (a position, or a pin on the map). */
export async function describePoint(at: LatLng & { accuracy?: number | null }, regions: Regions, { needAddress = true, urdu = false } = {}): Promise<PlaceResult> {
  const names = await placeNames(at);
  const area = resolveArea(at, regions, names);
  if (!area.ok) return { ok: false, problem: area.problem };
  // Without the geocoder the province and city are still right, but there is no address to show
  if (!names && needAddress) return { ok: false, problem: "address_failed" };
  const line = addressLineFrom(names, area, regions, urdu);
  return {
    ok: true,
    place: {
      coords: { latitude: at.latitude, longitude: at.longitude },
      province: area.province,
      city: area.city,
      distanceKm: area.distanceKm,
      addressLine: line.text,
      detail: line.detail,
      near: line.near,
      approximate: (at.accuracy ?? 0) > ROUGH_METERS,
    },
  };
}

/** From "Use my current location" to a complete place, or the one reason there is none. */
export async function detectPlace(regions: Regions, opts: { needAddress?: boolean; urdu?: boolean; onStage?: (s: LocateStage) => void } = {}): Promise<PlaceResult> {
  const here = await locateDevice({ precise: true, maxAgeMs: 2 * 60_000, onStage: opts.onStage });
  if (!here.ok) return { ok: false, problem: here.problem };
  opts.onStage?.("address");
  return describePoint(here.fix, regions, opts);
}

/** Province and nearest listed city of a position, without the network. */
export const areaOf = (at: LatLng, regions: Regions): Extract<AreaResult, { ok: true }> | null => {
  const area = resolveArea(at, regions);
  return area.ok ? area : null;
};

/**
 * A map position for an address typed by hand, for the distance on request cards. It asks for no
 * permission and never holds up saving; a position in another part of the country is not used.
 */
export async function findTypedPlace(v: { province: string; city: string; addressLine: string }, regions: Regions): Promise<LatLng | null> {
  const lookup = async () => {
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== "granted") return null;
    const [found] = await Location.geocodeAsync(`${v.addressLine}, ${v.city}, ${v.province}, Pakistan`);
    if (!usable(found)) return null;
    const at = { latitude: found.latitude, longitude: found.longitude };
    return fitsCity(at, v.province, v.city, regions) ? at : null;
  };
  return withDeadline(lookup(), 4000).catch(() => null);
}

/** Where a person fixes this problem in the phone's settings, or null when settings can't help. */
export function settingsFor(problem: LocateProblem): (() => void) | null {
  if (problem === "permission_blocked") return () => { Linking.openSettings().catch(() => {}); };
  if (problem === "services_off")
    return () => {
      const open = Platform.OS === "android" ? Linking.sendIntent("android.settings.LOCATION_SOURCE_SETTINGS") : Linking.openSettings();
      open.catch(() => Linking.openSettings().catch(() => {}));
    };
  return null;
}
