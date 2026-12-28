import { useCallback, useEffect, useState } from "react";

/** Seconds left until a moment. It follows the clock, so time spent outside the app counts. */
export function useCountdown(seconds = 0) {
  const [end, setEnd] = useState(() => Date.now() + seconds * 1000);
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((end - now) / 1000));
  const running = left > 0;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running, end]);
  const start = useCallback((s: number) => {
    const at = Date.now();
    setNow(at);
    setEnd(at + s * 1000);
  }, []);
  return { left, start };
}

/** 75 as "1:15". */
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
