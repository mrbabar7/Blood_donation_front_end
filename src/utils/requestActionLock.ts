// Per-request in-flight lock for request actions (Accept / Reject and the donation lifecycle).
//
// Pure (no React) so it is unit-tested with `node --test`. The React side lives
// in src/hooks/useRequestActions.ts. Two layers stop duplicate submissions:
//   1. this lock — checked and set SYNCHRONOUSLY, so two taps in the same frame
//      (before React re-renders the disabled button) still produce ONE call;
//   2. the disabled/loading UI driven by the hook's state.
// The lock is keyed by request id, so one row never blocks another.

export type RequestAction =
  | "accept"
  | "reject"
  // donation lifecycle (seeker): lock / release / agree / not yet / report / bulk re-notify
  | "lock"
  | "release"
  | "agree"
  | "notYet"
  | "report"
  | "renotify"
  // donation lifecycle (donor)
  | "start"
  | "cannot"
  | "markDonated"
  // donor: "Send Reminder to Seeker" and dismissing an expired card
  | "nudge"
  | "dismiss";

export function createRequestLock() {
  const inFlight = new Map<string, RequestAction>();
  return {
    /** true = this caller now owns the request; false = something is already running for it. */
    tryAcquire(id: string, action: RequestAction): boolean {
      if (!id || inFlight.has(id)) return false;
      inFlight.set(id, action);
      return true;
    },
    release(id: string) {
      inFlight.delete(id);
    },
    current(id: string): RequestAction | undefined {
      return inFlight.get(id);
    },
    snapshot(): Record<string, RequestAction> {
      return Object.fromEntries(inFlight);
    },
    clear() {
      inFlight.clear();
    },
  };
}

export type RequestLock = ReturnType<typeof createRequestLock>;

export type RunResult<T> =
  | { started: false }
  | { started: true; ok: true; value: T }
  | { started: true; ok: false; error: unknown };

/**
 * Runs `task` for `id` under the lock. Never throws: the outcome is returned so
 * callers handle success and failure explicitly. The lock is always released in
 * `finally`, and `onChange` fires after every acquire/release so a UI can mirror it.
 */
export async function runLocked<T>(
  lock: RequestLock,
  id: string,
  action: RequestAction,
  task: () => Promise<T>,
  onChange?: () => void,
): Promise<RunResult<T>> {
  if (!lock.tryAcquire(id, action)) return { started: false };
  onChange?.();
  try {
    return { started: true, ok: true, value: await task() };
  } catch (error) {
    return { started: true, ok: false, error };
  } finally {
    lock.release(id);
    onChange?.();
  }
}

/** Accessibility/UI helper: which label a row's button should show. */
export function rowButtonState(active: RequestAction | undefined, button: RequestAction) {
  return {
    loading: active === button,
    // Both buttons of the row are disabled while either action runs.
    disabled: !!active,
  };
}
