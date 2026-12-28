import { useEffect, useState } from "react";
import { callClock, type CurrentCall } from "../types";

/** How long the two have been talking, counting. Empty until they hear each other. */
export function useCallClock(call: CurrentCall | null): string {
  const running = !!call?.connectedAt && call.phase !== "ended";
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [running]);
  if (!call) return "";
  if (call.phase === "ended") return call.seconds ? callClock(call.seconds) : "";
  return running ? callClock((Date.now() - call.connectedAt) / 1000) : "";
}
