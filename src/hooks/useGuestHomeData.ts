import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { miscApi } from "../api/misc";
import { directoryApi, OrgType } from "../api/directory";

// Live data for the Guest Home, all from public endpoints (no account needed):
//   * /stats            -> active donors, lives saved, avg. match time (same source as About Us)
//   * /reviews (page 1) -> average rating + review count (same summary the Reviews screen shows)
//   * /directory counts -> "N listed" per directory (same source as the Directories screen)
// Everything loads in parallel and independently: one failing request never blanks the others.
// Data refreshes when the screen comes back into focus (at most once a minute) and on pull-to-refresh.

export type GuestStats = {
  loaded: boolean; // first attempt finished (success or not)
  failed: boolean; // the stats request failed and there is nothing to show yet
  totalDonors: number;
  livesSupported: number;
  avgMatchMinutes: number;
};

const STALE_MS = 60_000;

// API numbers can be missing, null, NaN or negative -> 0 ("no data yet"), never "undefined"/"NaN".
const clean = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
};

export function useGuestHomeData() {
  const [stats, setStats] = useState<GuestStats>({ loaded: false, failed: false, totalDonors: 0, livesSupported: 0, avgMatchMinutes: 0 });
  const [reviews, setReviews] = useState<{ avg: number; count: number }>({ avg: 0, count: 0 });
  const [counts, setCounts] = useState<Partial<Record<OrgType, number>> | null>(null);
  const alive = useRef(true);
  const lastLoad = useRef(0);
  const inFlight = useRef<Promise<void> | null>(null);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback((force: boolean): Promise<void> => {
    if (inFlight.current) return inFlight.current;
    if (!force && Date.now() - lastLoad.current < STALE_MS) return Promise.resolve();
    const p = Promise.allSettled([miscApi.getStats(), miscApi.getReviewsPage({ limit: 1 }), directoryApi.counts()])
      .then(([s, r, c]) => {
        if (!alive.current) return;
        if (s.status === "fulfilled") {
          lastLoad.current = Date.now();
          const d: any = s.value.data ?? {};
          setStats({
            loaded: true,
            failed: false,
            totalDonors: clean(d.totalDonors),
            livesSupported: clean(d.livesSupported),
            avgMatchMinutes: clean(d.avgMatchMinutes),
          });
        } else {
          // keep whatever we already showed; only flag a failure when there is nothing yet
          setStats((prev) => (prev.loaded && !prev.failed ? prev : { ...prev, loaded: true, failed: true }));
        }
        if (r.status === "fulfilled") {
          const d: any = r.value.data ?? {};
          const count = clean(d.count);
          const avg = Number(d.avgRating);
          setReviews({ count, avg: count > 0 && Number.isFinite(avg) ? Math.min(5, Math.max(0, avg)) : 0 });
        }
        if (c.status === "fulfilled" && c.value.data?.data) setCounts(c.value.data.data);
      })
      .finally(() => {
        inFlight.current = null;
      });
    inFlight.current = p;
    return p;
  }, []);

  useFocusEffect(
    useCallback(() => {
      load(false);
    }, [load])
  );

  const refresh = useCallback(() => load(true), [load]);
  return { stats, reviews, counts, refresh };
}
