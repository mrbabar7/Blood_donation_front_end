import { useEffect, useMemo, useState } from "react";
import { areaOf, knownPosition } from "../location/device";
import type { LatLng } from "../location/resolve";
import { useRegions } from "./useRegions";

/** The nearest listed city to a position, as it is shown; "" when there is none. */
export function useCityOf(at: LatLng | null | undefined): string {
  const { regions, cityLabel } = useRegions();
  const lat = at?.latitude;
  const lng = at?.longitude;
  return useMemo(() => {
    const area = lat != null && lng != null ? areaOf({ latitude: lat, longitude: lng }, regions) : null;
    return area ? cityLabel(area.province, area.city) : "";
  }, [lat, lng, regions, cityLabel]);
}

/** The city the phone was last in. Never asks for the permission. */
export function useCityHere(): string {
  const [at, setAt] = useState<LatLng | null>(null);
  useEffect(() => {
    let live = true;
    knownPosition().then((p) => live && setAt(p));
    return () => {
      live = false;
    };
  }, []);
  return useCityOf(at);
}
