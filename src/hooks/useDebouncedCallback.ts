import { useCallback, useEffect, useRef } from "react";

// Trailing-edge debounce with a stable identity: calls within `delayMs` of each
// other collapse into one call with the LAST arguments. `cancel` drops a
// pending call (use it before an immediate, deliberate action); a pending call
// is also dropped on unmount.
export function useDebouncedCallback<A extends unknown[]>(fn: (...args: A) => void, delayMs = 300) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancel = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const debounced = useCallback(
    (...args: A) => {
      cancel();
      timer.current = setTimeout(() => {
        timer.current = null;
        fnRef.current(...args);
      }, delayMs);
    },
    [cancel, delayMs],
  );

  useEffect(() => cancel, [cancel]);
  return { debounced, cancel };
}
