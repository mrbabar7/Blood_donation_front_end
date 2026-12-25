// One overlay at a time: the Admin popup first, then "What's new", then first-visit
// guidance (onboarding specification, section 11). Each says what it needs; only the
// one whose turn it is may be on screen. No imports, so tests run it in Node.

export type PopupNeed = "none" | "checking" | "wants";

const RANK: Record<string, number> = { announcement: 0, whatsNew: 1 }; // anything else is guidance
const rank = (name: string) => RANK[name] ?? 2;

/** Time for one overlay to close before the next opens; phones drop the second one otherwise. */
export const GAP_MS = 350;

export function createPopupTurns(later: (run: () => void, ms: number) => void = (run, ms) => void setTimeout(run, ms)) {
  const needs = new Map<string, PopupNeed>();
  const listeners = new Set<() => void>();
  let current: string | null = null;
  let closing = false;

  const settle = () => {
    if (closing) return;
    if (current) {
      if (needs.get(current) === "wants") return; // never replaced while someone reads it
      current = null;
      closing = true;
      listeners.forEach((f) => f());
      later(() => {
        closing = false;
        settle();
      }, GAP_MS);
      return;
    }
    const waiting = [...needs].filter(([, need]) => need !== "none").sort(([a], [b]) => rank(a) - rank(b));
    // A popup that is still being looked up holds back everything after it
    const first = waiting[0];
    if (!first || first[1] !== "wants") return;
    current = first[0];
    listeners.forEach((f) => f());
  };

  return {
    set(name: string, need: PopupNeed) {
      if ((needs.get(name) ?? "none") === need) return;
      if (need === "none") needs.delete(name);
      else needs.set(name, need);
      settle();
    },
    current: () => current,
    subscribe(f: () => void) {
      listeners.add(f);
      return () => void listeners.delete(f);
    },
  };
}

export const popupTurns = createPopupTurns();
