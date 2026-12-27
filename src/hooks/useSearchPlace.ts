import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { addressApi } from "../api/address";
import { useAuth } from "../context/AuthContext";
import { areaOf, knownPosition } from "../location/device";
import { chosenPlace, onPlaceChange, type SearchPlace } from "../location/searchPlace";
import { useRegions } from "./useRegions";

/**
 * The place services are searched from: the one chosen here, else where the phone was last,
 * else the city of the person's main address. Never asks for the location permission.
 * `ready` turns true once it is known whether there is such a place.
 */
export function useSearchPlace(): { place: SearchPlace | null; label: string; ready: boolean } {
  const chosen = useSyncExternalStore(onPlaceChange, chosenPlace, chosenPlace);
  const { token } = useAuth();
  const { regions, cityLabel, provinceLabel } = useRegions();
  const [found, setFound] = useState<SearchPlace | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      const at = await knownPosition();
      const area = at && areaOf(at, regions);
      if (at && area) return { province: area.province, city: area.city, at };
      if (!token) return null;
      const list = (await addressApi.listPage({ limit: 1 })).data.data ?? [];
      const main = list.find((a) => a.isPrimary) ?? list[0];
      const point = main?.city ? regions.points[main.province]?.[main.city] : null;
      return point ? { province: main.province, city: main.city, at: { latitude: point[0], longitude: point[1] } } : null;
    })()
      .then((p) => live && setFound(p))
      .catch(() => {}) // the person can still choose a city
      .finally(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, [token, regions]);

  const place = chosen ?? found;
  return useMemo(() => {
    const known = ready || !!place;
    if (!place) return { place, label: "", ready: known };
    const [city, province] = [cityLabel(place.province, place.city), provinceLabel(place.province)];
    return { place, label: city === province ? city : `${city}, ${province}`, ready: known };
  }, [place, ready, cityLabel, provinceLabel]);
}
