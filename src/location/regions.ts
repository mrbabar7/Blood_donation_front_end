// The provinces and cities a person can choose, with where each city is on the map. The list
// comes from the admin dashboard (GET /regions); the bundled one stands in until it arrives or
// when it can't be read. No React Native here, so it runs under plain Node in the tests.
import { cityCoordinates } from "../data/cityCoordinates";
import { pakistanLocations } from "../data/pakistanLocations";

/** [latitude, longitude, 1 for a whole-district entry placed at its main town] */
export type CityPoint = [lat: number, lng: number, district?: 1];

export type Regions = {
  provinces: string[];
  /** Province -> its cities, in the order they are shown. */
  cities: Record<string, string[]>;
  /** Province -> city -> its point. A city without a known point is missing here. */
  points: Record<string, Record<string, CityPoint>>;
  /** Province -> its Urdu name. */
  provinceUr: Record<string, string>;
  /** Province -> city -> Urdu name: the same English name can be in two provinces. */
  cityUr: Record<string, Record<string, string>>;
};

/** One row of GET /regions. */
export type RegionRow = {
  province: string;
  provinceUr?: string;
  cities?: string[];
  citiesUr?: string[];
  cityCoords?: Record<string, number[]>;
};

const PROVINCE_UR: Record<string, string> = {
  Punjab: "پنجاب",
  Sindh: "سندھ",
  "Khyber Pakhtunkhwa": "خیبر پختونخوا",
  Balochistan: "بلوچستان",
  "Islamabad Capital Territory": "اسلام آباد",
  "Azad Kashmir": "آزاد کشمیر",
  "Gilgit-Baltistan": "گلگت بلتستان",
};

export const validPoint = (lat: unknown, lng: unknown): boolean =>
  typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng) &&
  Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

export function buildRegions(rows: RegionRow[]): Regions {
  const out: Regions = { provinces: [], cities: {}, points: {}, provinceUr: {}, cityUr: {} };
  for (const row of rows) {
    const p = row.province;
    if (!p || out.cities[p]) continue;
    const known = cityCoordinates[p] ?? {};
    const cities = [...new Set(row.cities ?? [])];
    out.provinces.push(p);
    out.cities[p] = cities;
    out.points[p] = {};
    out.cityUr[p] = {};
    const ur = row.provinceUr || PROVINCE_UR[p];
    if (ur) out.provinceUr[p] = ur;
    for (const c of cities) {
      const sent = row.cityCoords?.[c];
      if (sent && validPoint(sent[0], sent[1])) out.points[p][c] = sent[2] === 1 ? [sent[0], sent[1], 1] : [sent[0], sent[1]];
      else if (known[c]) out.points[p][c] = known[c][3] === 1 ? [known[c][0], known[c][1], 1] : [known[c][0], known[c][1]];
      const name = row.citiesUr?.[(row.cities ?? []).indexOf(c)] || known[c]?.[2];
      if (name) out.cityUr[p][c] = name;
    }
  }
  return out;
}

export const bundledRegions: Regions = buildRegions(
  Object.entries(pakistanLocations).map(([province, cities]) => ({ province, cities })),
);

/** The server's list, or the bundled one when it sent nothing usable. */
export const regionsFrom = (rows: RegionRow[] | null | undefined): Regions => {
  const built = buildRegions(Array.isArray(rows) ? rows : []);
  return built.provinces.length ? built : bundledRegions;
};

export const provinceName = (r: Regions, province: string, urdu: boolean) => (urdu && r.provinceUr[province]) || province;
/** Without a province (a donor row has none), the first one that has the city. */
export const cityName = (r: Regions, province: string, city: string, urdu: boolean) =>
  (urdu && (province ? r.cityUr[province]?.[city] : r.provinces.map((p) => r.cityUr[p]?.[city]).find(Boolean))) || city;

/** A city that is on the list of that province. */
export const isListed = (r: Regions, province: string, city: string) => !!r.cities[province]?.includes(city);
