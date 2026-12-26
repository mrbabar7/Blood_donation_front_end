// What an address form holds while a person fills it in, by hand or from their position, and what
// each step does to it. Province, city and address line always change together when a position is
// used, and a failed or cancelled attempt changes none of them. No React Native here.
import type { LatLng } from "./resolve";
import { fitsCity } from "./resolve";
import type { Regions } from "./regions";

export type LocationSource = "live" | "manual";
export type PlaceValue = {
  province: string;
  city: string;
  addressLine: string;
  coords: LatLng | null;
  /** How the address was entered; null for one saved before this was kept. */
  source: LocationSource | null;
};

export type LocateStage = "permission" | "position" | "address";
export type LocateProblem =
  | "permission_denied"
  | "permission_blocked"
  | "services_off"
  | "no_position"
  | "address_failed"
  | "outside"
  | "not_covered"
  | "no_city";

export type DetectedPlace = {
  coords: LatLng;
  province: string;
  city: string;
  distanceKm: number;
  addressLine: string;
  detail: "full" | "area";
  near: string;
  /** The phone only gave a rough position. */
  approximate: boolean;
  /** A point the person chose on the map, not where they are. */
  pinned?: boolean;
};

type Snapshot = Pick<LocationForm, "value" | "method" | "found">;
export type LocationForm = {
  value: PlaceValue;
  method: LocationSource | null;
  /** What is being done now; null when nothing is. */
  stage: LocateStage | null;
  problem: LocateProblem | null;
  found: DetectedPlace | null;
  /** What was there before the last switch, to go back to it. */
  before: Snapshot | null;
  /** The last address typed by hand, for the way back from the live location. */
  typed: PlaceValue | null;
  /** What the last switch to manual entry left in the form. */
  switched: "blank" | "restored" | null;
};

export const BLANK: PlaceValue = { province: "", city: "", addressLine: "", coords: null, source: null };
const hasContent = (v: PlaceValue) => !!(v.province || v.city || v.addressLine.trim());

export const newLocationForm = (value: PlaceValue = BLANK): LocationForm => ({
  value,
  // A province alone may just be the preset one
  method: value.source ?? (value.city || value.addressLine.trim() ? "manual" : null),
  stage: null,
  problem: null,
  found: null,
  before: null,
  typed: null,
  switched: null,
});

export type LocationAction =
  | { type: "reset"; value?: PlaceValue }
  | { type: "stage"; stage: LocateStage }
  | { type: "found"; place: DetectedPlace }
  | { type: "failed"; problem: LocateProblem }
  | { type: "cancelled" }
  | { type: "manual" }
  | { type: "undo" }
  | { type: "province"; province: string }
  | { type: "city"; city: string; regions: Regions }
  | { type: "addressLine"; text: string };

const quiet = { stage: null, problem: null } as const;
const snapshot = (s: LocationForm): Snapshot | null => (hasContent(s.value) ? { value: s.value, method: s.method, found: s.found } : null);

export function locationReducer(s: LocationForm, a: LocationAction): LocationForm {
  switch (a.type) {
    case "reset":
      return newLocationForm(a.value);
    case "stage":
      return { ...s, stage: a.stage, problem: null };
    case "failed":
      return { ...s, stage: null, problem: a.problem };
    case "cancelled":
      return { ...s, ...quiet };
    case "found": {
      const { coords, province, city, addressLine } = a.place;
      return {
        ...s,
        ...quiet,
        value: { province, city, addressLine, coords, source: a.place.pinned ? "manual" : "live" },
        method: "live",
        found: a.place,
        before: s.method === "live" ? s.before : snapshot(s),
        typed: s.method === "manual" && hasContent(s.value) ? s.value : s.typed,
        switched: null,
      };
    }
    case "manual": {
      if (s.method !== "live") return { ...s, ...quiet, method: "manual" };
      // The live address is not something the person typed: it doesn't stay behind
      return {
        ...s,
        ...quiet,
        value: s.typed ?? { ...BLANK, source: "manual" },
        method: "manual",
        found: null,
        before: snapshot(s),
        switched: s.typed ? "restored" : "blank",
      };
    }
    case "undo":
      return s.before ? { ...s, ...quiet, ...s.before, before: null, switched: null } : s;
    case "province": {
      if (a.province === s.value.province) return s;
      const live = s.method === "live";
      return {
        ...s,
        ...quiet,
        // Another province than the one the person is in: the detected line and position end with it
        value: { province: a.province, city: "", addressLine: live ? "" : s.value.addressLine, coords: null, source: "manual" },
        method: "manual",
        found: null,
        before: live ? snapshot(s) : s.before,
        switched: null,
      };
    }
    case "city": {
      if (a.city === s.value.city) return s;
      if (s.method !== "live") return { ...s, ...quiet, method: "manual", value: { ...s.value, city: a.city, coords: null, source: "manual" } };
      const { coords, province, addressLine } = s.value;
      const near = s.found?.near;
      return {
        ...s,
        ...quiet,
        found: null,
        value: {
          ...s.value,
          city: a.city,
          // "near Renala Khurd" is wrong once another city is chosen
          addressLine: near ? addressLine.split(near).join("").replace(/[\s,،\u200F]+$/, "").trim() : addressLine,
          coords: coords && fitsCity(coords, province, a.city, a.regions) ? coords : null,
        },
      };
    }
    case "addressLine": {
      if (s.method === "live") return { ...s, value: { ...s.value, addressLine: a.text } };
      return { ...s, method: "manual", value: { ...s.value, addressLine: a.text, coords: null, source: "manual" } };
    }
  }
}

export type PlaceErrors = Partial<Record<"province" | "city" | "addressLine", "required" | "notListed" | "unreadable">>;

/**
 * What still has to be fixed before saving. `saved` is the address as it was loaded: a city that
 * was valid when it was saved stays valid until the person changes it.
 */
export function placeErrors(v: PlaceValue, regions: Regions, opts: { withLine?: boolean; saved?: Pick<PlaceValue, "province" | "city"> | null; unreadable?: (s: string) => boolean } = {}): PlaceErrors {
  const out: PlaceErrors = {};
  const untouched = !!opts.saved && opts.saved.province === v.province && opts.saved.city === v.city;
  if (!v.province) out.province = "required";
  else if (!untouched && !regions.cities[v.province]) out.province = "notListed";
  if (!v.city) out.city = "required";
  else if (!untouched && !out.province && !regions.cities[v.province]?.includes(v.city)) out.city = "notListed";
  if (opts.withLine) {
    if (!v.addressLine.trim()) out.addressLine = "required";
    else if (opts.unreadable?.(v.addressLine)) out.addressLine = "unreadable";
  }
  return out;
}
