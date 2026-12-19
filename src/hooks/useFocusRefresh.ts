import { useCallback, useEffect, useMemo, useRef } from "react";
import { useFocusEffect } from "expo-router";
import { getDataVersion } from "../api/requestSharing";
import { createCoalescer } from "../utils/coalescer";
import { LastLoad, shouldRefreshOnFocus } from "../utils/focusPolicy";

export type LoadOptions = { fresh: boolean };

// One place for the "load on focus / pull-to-refresh / socket burst" pattern the
// dashboards and tabs share:
//   * `load` reports success by returning anything but `false`;
//   * loads never overlap - extra asks collapse into one follow-up load that
//     starts after the earlier response arrived (no out-of-order overwrites);
//   * regaining focus only reloads when it can matter (see utils/focusPolicy.ts);
//   * `refresh(true)` is pull-to-refresh / Retry: always hits the network;
//   * `schedule()` turns a burst of socket events into one load.
export function useFocusRefresh(
  load: (opts: LoadOptions) => Promise<boolean | void>,
  minIntervalMs = 10_000,
) {
  const loadRef = useRef(load);
  loadRef.current = load;
  const last = useRef<LastLoad | null>(null);
  const freshNext = useRef(false);
  // Data version the load that is running right now started under (null = idle).
  const runningVersion = useRef<number | null>(null);

  const coalescer = useMemo(
    () =>
      createCoalescer(async () => {
        const loader = loadRef.current;
        const fresh = freshNext.current;
        freshNext.current = false;
        const version = getDataVersion();
        runningVersion.current = version;
        try {
          const ok = await loader({ fresh });
          if (ok !== false) last.current = { at: Date.now(), version, loader };
        } finally {
          runningVersion.current = null;
        }
      }),
    [],
  );

  useEffect(() => () => coalescer.cancel(), [coalescer]);

  useFocusEffect(
    useCallback(() => {
      if (
        shouldRefreshOnFocus({
          last: last.current,
          loader: load,
          version: getDataVersion(),
          now: Date.now(),
          minIntervalMs,
        })
      ) {
        // A load already running under the current data version (e.g. the mount-time load of
        // a screen that also loads on first focus) is as fresh as a new one would be: wait
        // for it instead of queueing a duplicate.
        if (coalescer.isRunning() && runningVersion.current === getDataVersion()) void coalescer.join();
        else void coalescer.run();
      }
    }, [load, coalescer, minIntervalMs]),
  );

  const refresh = useCallback(
    (fresh = false) => {
      if (fresh) freshNext.current = true;
      return coalescer.run();
    },
    [coalescer],
  );
  const schedule = useCallback((delayMs?: number) => coalescer.schedule(delayMs), [coalescer]);
  // For mount-time loads: starts a load unless one is already running, never queues a duplicate.
  const ensure = useCallback(() => coalescer.join(), [coalescer]);
  return { refresh, schedule, ensure };
}
