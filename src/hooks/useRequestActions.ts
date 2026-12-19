import { useCallback, useEffect, useRef, useState } from "react";
import { createRequestLock, runLocked, RequestAction, RunResult } from "../utils/requestActionLock";

/**
 * Per-request Accept/Reject state for lists (Donor Home card, Requests tab).
 *   active[requestId] -> the action currently running for THAT request.
 * Rows without an entry stay fully interactive. Nothing is global: no shared
 * isLoading flag. The synchronous lock inside makes a rapid double tap a no-op,
 * and state updates are skipped after unmount so nothing leaks.
 */
export function useRequestActions() {
  const lockRef = useRef(createRequestLock());
  const mountedRef = useRef(true);
  const [active, setActive] = useState<Record<string, RequestAction>>({});

  useEffect(() => {
    mountedRef.current = true;
    const lock = lockRef.current;
    return () => {
      mountedRef.current = false;
      lock.clear();
    };
  }, []);

  const sync = useCallback(() => {
    if (mountedRef.current) setActive(lockRef.current.snapshot());
  }, []);

  const run = useCallback(
    <T,>(id: string, action: RequestAction, task: () => Promise<T>): Promise<RunResult<T>> =>
      runLocked(lockRef.current, id, action, task, sync),
    [sync],
  );

  return { active, run, isMounted: () => mountedRef.current };
}
