// Single-flight loader with a trailing re-run (no React imports: runs under
// plain Node in tests/coalescer.test.ts).
//
// run()      - if nothing is running, start; if a load is already running,
//              remember that ONE more load is wanted and share the promise of
//              the whole sequence. Any number of run() calls during a load
//              therefore cost exactly one extra load, and that extra load
//              starts after the earlier response arrived (so a response can
//              never overwrite a newer one).
// schedule() - run() after `delayMs` of quiet; used for socket bursts.
// cancel()   - drop a pending schedule() (unmount).
export type Coalescer = {
  run: () => Promise<void>;
  /** Like run(), but if a load is already running just wait for it (no follow-up load). */
  join: () => Promise<void>;
  schedule: (delayMs?: number) => void;
  cancel: () => void;
  isRunning: () => boolean;
};

export function createCoalescer(load: () => Promise<unknown>, defaultDelayMs = 400): Coalescer {
  let running: Promise<void> | null = null;
  let again = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const run = (): Promise<void> => {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      try {
        do {
          again = false;
          try {
            await load();
          } catch {
            // The loader owns its error handling; a throw must not wedge the queue.
          }
        } while (again);
      } finally {
        running = null;
      }
    })();
    return running;
  };

  return {
    run,
    join: () => running ?? run(),
    schedule(delayMs = defaultDelayMs) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void run();
      }, delayMs);
    },
    cancel() {
      if (timer) clearTimeout(timer);
      timer = null;
    },
    isRunning: () => running !== null,
  };
}
