// Where the person is looking for a service, when that isn't where they are. Chosen on the
// Other Services home and used by the lists of blood banks, hospitals and ambulances until the
// app closes. It is never sent as the person's own position.
import type { Regions } from "./regions";
import type { LatLng } from "./resolve";

export type SearchPlace = { province: string; city: string; at: LatLng };

let chosen: SearchPlace | null = null;
const listeners = new Set<() => void>();

export const chosenPlace = (): SearchPlace | null => chosen;
export function choosePlace(place: SearchPlace | null): void {
  chosen = place;
  listeners.forEach((tell) => tell());
}
export function onPlaceChange(tell: () => void): () => void {
  listeners.add(tell);
  return () => void listeners.delete(tell);
}

export type CityRow = { province: string; city: string; at: LatLng };
type Named = { regions: Regions; label: (province: string, city: string) => string };

/** Cities that match what was typed, in English or Urdu. Those starting with it come first. */
export function findCities({ regions, label }: Named, typed: string, limit = 30): CityRow[] {
  const q = typed.trim().toLowerCase();
  const first: CityRow[] = [];
  const rest: CityRow[] = [];
  for (const province of regions.provinces) {
    for (const city of regions.cities[province] ?? []) {
      const point = regions.points[province]?.[city];
      if (!point) continue; // without a position nothing could be sorted by it
      const names = [city.toLowerCase(), label(province, city).toLowerCase()];
      const row = { province, city, at: { latitude: point[0], longitude: point[1] } };
      if (!q || names.some((n) => n.startsWith(q))) first.push(row);
      else if (names.some((n) => n.includes(q))) rest.push(row);
      if (first.length >= limit) return first;
    }
  }
  return [...first, ...rest].slice(0, limit);
}
