// The last Home summary of the Request Lifecycle, shared by the dock (which fetches it)
// and the Home screens (stats, donor tiles and sections), so Home makes one request, and
// the dock and the "Active requests" stat always show one number (UI/UX D: "same number
// as the dock").
import { useSyncExternalStore } from "react";
import type { LcHomeSummary } from "../api/requests";

type Role = "seeker" | "donor";
type State = { role: Role; summary: LcHomeSummary | null; failed: boolean } | null;
let state: State = null;
let loader: (() => void) | null = null;
const subs = new Set<() => void>();

const set = (next: State) => {
  state = next;
  subs.forEach((f) => f());
};

export const publishHome = (role: Role, summary: LcHomeSummary | null) => set({ role, summary, failed: false });

/** Loading failed: the last answer for this role is kept. */
export const publishHomeFailed = (role: Role) => set({ role, summary: state && state.role === role ? state.summary : null, failed: true });

/** The dock offers its loader while it is mounted, so any part of Home can refresh the summary. */
export function offerHomeLoader(f: () => void) {
  loader = f;
  return () => {
    if (loader === f) loader = null;
  };
}
export const reloadHome = () => loader?.();

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
const read = () => state;

/** The summary for this role, or null while nothing is loaded yet. */
export function useLifecycleHome(role: Role): LcHomeSummary | null {
  const s = useSyncExternalStore(subscribe, read, read);
  return s && s.role === role ? s.summary : null;
}

/** True when the first load of this role's summary failed and there is nothing to show. */
export function useLifecycleHomeFailed(role: Role): boolean {
  const s = useSyncExternalStore(subscribe, read, read);
  return !!s && s.role === role && s.failed && !s.summary;
}
