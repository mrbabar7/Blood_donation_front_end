import { useEffect, useMemo, useState } from "react";
import { useLanguage } from "../context/LanguageContext";
import { miscApi } from "../api/misc";
import { bundledRegions, cityName, provinceName, regionsFrom, type Regions } from "../location/regions";

let latest: Regions = bundledRegions;

/** The provinces and cities a person can choose, with their Urdu names for the pickers. */
export function useRegions(enabled = true) {
  const { isRTL } = useLanguage();
  const [regions, setRegions] = useState<Regions>(latest);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    miscApi
      .getRegions()
      .then((res) => {
        const rows = res.data.regions ?? [];
        if (!rows.length) return;
        latest = regionsFrom(rows);
        if (live) setRegions(latest);
      })
      .catch(() => {}); // the bundled list stays
    return () => {
      live = false;
    };
  }, [enabled]);
  return useMemo(
    () => ({
      regions,
      provinceLabel: (p: string) => provinceName(regions, p, isRTL),
      cityLabel: (p: string, c: string) => cityName(regions, p, c, isRTL),
    }),
    [regions, isRTL],
  );
}
