// Synchronous duplicate-tap guard shared by <AppButton> and <Button>.
//
// Component state (`isLoading`) only changes on the next render, so two taps in
// the same frame can both reach the handler. This lock closes that gap:
//   * run(fn) calls fn once and then refuses further calls until it is released;
//   * if fn returns a promise the lock is released when that promise settles
//     (resolve OR reject), so a failed request never leaves the button dead;
//   * if fn is synchronous (e.g. router.push) there is no "done" signal, so the
//     lock is held for `syncMs` to swallow double taps, then released.
// A rejection is never hidden: the lock is released and the error is reported
// with console.warn (callers such as Login catch their own errors, so this only
// fires for handlers that forgot to).
export type PressLock = {
  run: (fn: () => void | Promise<unknown>) => boolean;
  dispose: () => void;
  readonly locked: boolean;
};

export function createPressLock(syncMs = 600): PressLock {
  let locked = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const release = () => {
    locked = false;
  };
  return {
    get locked() {
      return locked;
    },
    run(fn) {
      if (locked) return false;
      locked = true;
      let result: void | Promise<unknown>;
      try {
        result = fn();
      } catch (e) {
        release();
        throw e;
      }
      if (result && typeof (result as Promise<unknown>).then === "function") {
        (result as Promise<unknown>).then(release, (err) => {
          release();
          console.warn("[pressLock] onPress promise rejected:", err);
        });
      } else {
        timer = setTimeout(release, syncMs);
      }
      return true;
    },
    dispose() {
      if (timer) clearTimeout(timer);
      timer = null;
    },
  };
}
