// From a position to a province, the nearest city of our own list, and an address a person can
// read. One set of rules for the whole app. No React Native here, so it runs under plain Node.
import { provinceBorders } from "../data/provinceBorders";
import { haversineKm } from "../utils/distance";
import { cityName, type Regions } from "./regions";

export type LatLng = { latitude: number; longitude: number };

/** What the phone's geocoder says about a position (expo-location). Any part can be missing. */
export type GeocodedPlace = {
  name?: string | null;
  street?: string | null;
  streetNumber?: string | null;
  district?: string | null;
  city?: string | null;
  subregion?: string | null;
  region?: string | null;
  country?: string | null;
  postalCode?: string | null;
  formattedAddress?: string | null;
};

// ---------------------------------------------------------------- names
/** Lower case, letters and digits only, one spelling of the Arabic letters Urdu text mixes up. */
const plain = (s?: string | null) =>
  (s ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, "")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[هة]/g, "ہ")
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]/g, "");

const ADMIN_WORDS = /\b(district|division|tehsil|taluka|city|cantonment|cantt)\b|ضلع|تحصیل|تعلقہ|ڈویژن|شہر/gi;
const place = (s?: string | null) => plain((s ?? "").replace(ADMIN_WORDS, " "));

const PROVINCE_NAMES: Record<string, string[]> = {
  Punjab: ["Punjab", "Panjab", "پنجاب"],
  Sindh: ["Sindh", "Sind", "سندھ"],
  "Khyber Pakhtunkhwa": [
    "Khyber Pakhtunkhwa", "KPK", "KP", "Khyber Pukhtunkhwa", "Khyber-Pakhtoonkhwa", "NWFP", "North-West Frontier Province",
    "FATA", "Federally Administered Tribal Areas", "خیبر پختونخوا", "خیبر پختونخواہ",
  ],
  Balochistan: ["Balochistan", "Baluchistan", "بلوچستان"],
  "Islamabad Capital Territory": ["Islamabad Capital Territory", "Islamabad", "ICT", "Federal Capital Territory", "اسلام آباد", "وفاقی دارالحکومت اسلام آباد", "وفاقی دارالحکومت"],
  "Azad Kashmir": ["Azad Kashmir", "AJK", "Azad Jammu and Kashmir", "Azad Jammu & Kashmir", "Azad Jammu Kashmir", "آزاد کشمیر", "آزاد جموں و کشمیر"],
  "Gilgit-Baltistan": ["Gilgit-Baltistan", "Gilgit Baltistan", "Northern Areas", "گلگت بلتستان", "گلگت-بلتستان"],
};
const PROVINCE_BY_NAME = new Map<string, string>();
for (const [canonical, names] of Object.entries(PROVINCE_NAMES))
  for (const n of names) PROVINCE_BY_NAME.set(plain(n), canonical);

/** The province a text names ("Punjab Province", "KPK", "پنجاب"), under its standard name. */
export const provinceNamed = (text?: string | null): string | null =>
  PROVINCE_BY_NAME.get(plain((text ?? "").replace(/\bprovince\b|صوبہ/gi, " "))) ?? null;

// ---------------------------------------------------------------- province
/** Whether a point is in a polygon (outline first, then holes). */
const inside = (rings: number[][], x: number, y: number) => {
  let odd = false;
  for (const r of rings)
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
      if (r[i + 1] > y !== r[j + 1] > y && x < ((r[j] - r[i]) * (y - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) odd = !odd;
  return odd;
};

/** Distance from a point to the border of a province, in km. */
const borderKm = (polygons: number[][][], x: number, y: number) => {
  const kx = 111.32 * Math.cos((y / 1000) * (Math.PI / 180)) / 1000;
  const ky = 110.57 / 1000;
  let best = Infinity;
  for (const rings of polygons)
    for (const r of rings)
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        const ax = (r[j] - x) * kx, ay = (r[j + 1] - y) * ky;
        const bx = (r[i] - x) * kx, by = (r[i + 1] - y) * ky;
        const dx = bx - ax, dy = by - ay;
        const len = dx * dx + dy * dy;
        const f = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
        best = Math.min(best, Math.hypot(ax + f * dx, ay + f * dy));
      }
  return best;
};

/** Our borders are simplified: this close to one, the geocoder knows better. */
const BORDER_KM = 3;
/** Small islands and river mouths lie outside the simplified coast. */
const COAST_KM = 25;

/**
 * The province of a position. The geocoder's answer is used next to a border, where it is the
 * more exact one; well inside a province the border map decides, so a wrong or missing answer
 * never moves a person to another province. Null: not in Pakistan.
 */
export function provinceAt(at: LatLng, geocoded?: GeocodedPlace | null): string | null {
  const x = at.longitude * 1000;
  const y = at.latitude * 1000;
  const named = provinceNamed(geocoded?.region) ?? provinceNamed(geocoded?.subregion);
  const mapped = Object.keys(provinceBorders).find((p) => provinceBorders[p].some((rings) => inside(rings, x, y)));
  if (mapped) return named && named !== mapped && borderKm(provinceBorders[named], x, y) <= BORDER_KM ? named : mapped;
  if (named && borderKm(provinceBorders[named], x, y) <= COAST_KM) return named;
  let near: string | null = null;
  let best = BORDER_KM;
  for (const p of Object.keys(provinceBorders)) {
    const km = borderKm(provinceBorders[p], x, y);
    if (km < best) [near, best] = [p, km];
  }
  return near;
}

// ---------------------------------------------------------------- city
export type AreaResult =
  | { ok: true; province: string; city: string; distanceKm: number }
  /** outside: not in Pakistan. not_covered: the province isn't on the list. no_city: none of its cities has a known position. */
  | { ok: false; problem: "outside" | "not_covered" | "no_city"; province: string | null };

/** The nearest city of this province's own list, by straight-line distance. */
export function nearestCity(at: LatLng, province: string, regions: Regions): { city: string; distanceKm: number } | null {
  let best: { city: string; distanceKm: number; district: boolean } | null = null;
  for (const city of regions.cities[province] ?? []) {
    const p = regions.points[province]?.[city];
    if (!p) continue; // no known position: it can still be chosen by hand
    const distanceKm = haversineKm(at.latitude, at.longitude, p[0], p[1]);
    const district = p[2] === 1;
    // A district and its main town share a point: the town is the better name
    if (!best || distanceKm < best.distanceKm || (distanceKm === best.distanceKm && best.district && !district)) best = { city, distanceKm, district };
  }
  return best && { city: best.city, distanceKm: best.distanceKm };
}

/** Province and city of a position, always values of the configured list. Works offline. */
export function resolveArea(at: LatLng, regions: Regions, geocoded?: GeocodedPlace | null): AreaResult {
  const found = provinceAt(at, geocoded);
  if (!found) return { ok: false, problem: "outside", province: null };
  // The admin team may have written the province in another way ("KPK")
  const province = regions.provinces.find((p) => p === found) ?? regions.provinces.find((p) => provinceNamed(p) === found);
  if (!province) return { ok: false, problem: "not_covered", province: found };
  const near = nearestCity(at, province, regions);
  return near ? { ok: true, province, ...near } : { ok: false, problem: "no_city", province };
}

/** A position that can belong to an address in this city: not one found in another part of the country. */
export function fitsCity(at: LatLng, province: string, city: string, regions: Regions, maxKm = 60): boolean {
  const p = regions.points[province]?.[city];
  return !p || haversineKm(at.latitude, at.longitude, p[0], p[1]) <= maxKm;
}

// ---------------------------------------------------------------- address line
/** "XW2P+XM" and its short and long forms. */
const PLUS_CODE = /(^|[^\p{L}\p{N}])[23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]{2,4}(?![\p{L}\p{N}])/giu;
const COORDINATES = /-?\d{1,3}\.\d{3,}\s*°?\s*[NSEW]?/gi;
/** Canal-colony villages are named by number: "7/1 AL", "153-EB", "Chak No. 45/12-L". */
const VILLAGE_NUMBER = /^\d{1,4}(\s*[-/]\s*\d{1,2})?\s*[-/]?\s*(A?L|[1-9]?-?R|RA|GB|RB|JB|EB|WB|SB|NB|BC|SP|KB|TDA|ML|DB|MB|DNB|HR|FW|WAH|GD)$/i;

const tidy = (s?: string | null) =>
  (s ?? "")
    .replace(PLUS_CODE, "$1 ")
    .replace(COORDINATES, " ")
    .replace(/\b(unnamed|unknown) (road|street)\b/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s,،.\-–]+|[\s,،\-–]+$/g, "");

/** True for text that says nothing to a person: a Plus Code, coordinates, a bare number. */
export const isUnreadableAddress = (s?: string | null) => !/\p{L}{2}|\d+\s*[-/]?\s*\p{L}/u.test(tidy(s));

export type AddressLine = {
  text: string;
  /** full: names the road, village or area. area: only says which city it is near. */
  detail: "full" | "area";
  /** The "near …" part of the text, "" when there is none. */
  near: string;
};

const MAX_LINE = 200;
/** Between Urdu parts: the mark keeps a Latin name in its place in right-to-left text. */
const URDU_COMMA = "،\u200F ";
/** Further out than this, the person is not in the city itself. */
const IN_CITY_KM = 4;

/**
 * An address line from what the geocoder knows, smallest place first: house and road, village,
 * neighbourhood, town. The province, the country, postal codes and the district are left out, and
 * so is a bigger city the geocoder names instead of ours. Nothing is invented: with nothing to
 * go on, the line only says which city it is near.
 */
export function addressLineFrom(geocoded: GeocodedPlace | null, area: { province: string; city: string; distanceKm: number }, regions: Regions, urdu = false): AddressLine {
  const label = cityName(regions, area.province, area.city, urdu);
  const near = urdu ? `${label} کے قریب` : `near ${label}`;
  const g = geocoded ?? {};

  const listed = new Set<string>();
  for (const p of regions.provinces)
    for (const c of regions.cities[p]) {
      listed.add(place(c));
      const ur = regions.cityUr[p]?.[c];
      if (ur) listed.add(place(ur));
    }
  // Shown beside the line already, or too big to say where the person is
  const broad = new Set([area.city, regions.cityUr[area.province]?.[area.city], g.subregion, g.region, area.province, g.country, "Pakistan", "پاکستان"].map(place));
  if (listed.has(place(g.city))) broad.add(place(g.city));

  const kept: string[] = [];
  const add = (raw?: string | null) => {
    let part = tidy(raw);
    if (g.postalCode) part = tidy(part.replace(new RegExp(`\\b${g.postalCode.replace(/\W/g, "")}\\b`), " "));
    if (!part || isUnreadableAddress(part) || provinceNamed(part) || broad.has(place(part))) return;
    if (VILLAGE_NUMBER.test(part)) part = urdu ? `گاؤں \u200E${part}` : `Village ${part}`;
    const key = plain(part);
    const same = kept.findIndex((k) => plain(k).includes(key) || key.includes(plain(k)));
    if (same < 0) kept.push(part);
    else if (key.length > plain(kept[same]).length) kept[same] = part;
  };

  const number = tidy(g.streetNumber);
  if (g.street) add([number, g.street].filter(Boolean).join(" "));
  add(g.name);
  for (const part of (g.formattedAddress ?? "").split(/[,،]/)) add(part);
  add(g.district);
  add(g.city);

  const parts = kept.slice(0, 4);
  if (!parts.length) return { text: urdu ? near : `Near ${label}`, detail: "area", near: urdu ? near : `Near ${label}` };
  const withNear = area.distanceKm > IN_CITY_KM;
  const line = (list: string[]) => [...list, ...(withNear ? [near] : [])].join(urdu ? URDU_COMMA : ", ");
  while (parts.length > 1 && line(parts).length > MAX_LINE) parts.pop();
  return { text: line(parts).slice(0, MAX_LINE), detail: "full", near: withNear ? near : "" };
}

/** The whole address in one line, for a form that has nothing but that line. */
export function wholeAddress(line: AddressLine, area: { province: string; city: string }, regions: Regions, urdu = false): string {
  const parts = [line.text, ...(line.near ? [] : [cityName(regions, area.province, area.city, urdu)]), (urdu && regions.provinceUr[area.province]) || area.province];
  return parts.join(urdu ? URDU_COMMA : ", ").slice(0, MAX_LINE);
}
