// The last Home summary of the new Request Lifecycle, shared by the dock (which
// fetches it) and the Home screens (stats, donor tiles and sections), so Home makes
// one request, and the dock and the "Active requests" stat always show one number
// (UI/UX D: "same number as the dock").
import { useSyncExternalStore } from "react";
import type { LcHomeSummary } from "../api/requests";

type State = { role: "seeker" | "donor"; summary: LcHomeSummary | null } | null;
let state: State = null;
const subs = new Set<() => void>();

export function publishHome(role: "seeker" | "donor", summary: LcHomeSummary | null) {
  state = { role, summary };
  subs.forEach((f) => f());
}

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

/** The summary for this role, or null while the switch is off or nothing loaded yet. */
export function useLifecycleHome(role: "seeker" | "donor"): LcHomeSummary | null {
  const s = useSyncExternalStore(subscribe, () => state, () => state);
  return s && s.role === role ? s.summary : null;
}
