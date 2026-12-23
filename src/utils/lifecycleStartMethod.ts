// "Start a request" (UI/UX A, D; boards 03, 07, 09): the seeker picks the method on
// Seeker Home or in Guided Search's method step, then a donor; the New request flow
// opens with that method preselected. Remembered for 30 minutes at most, so a later
// unrelated search starts from the default again. No imports.
export type StartMethod = "simple" | "streak" | "appointment";
export const START_METHODS: StartMethod[] = ["simple", "streak", "appointment"];

const TTL_MS = 30 * 60 * 1000;
let chosen: { method: StartMethod; at: number } | null = null;

export function setStartMethod(method: StartMethod, now = Date.now()) {
  chosen = { method, at: now };
}

export function getStartMethod(now = Date.now()): StartMethod | null {
  if (!chosen) return null;
  if (now - chosen.at > TTL_MS) {
    chosen = null;
    return null;
  }
  return chosen.method;
}

export function clearStartMethod() {
  chosen = null;
}

export const isStartMethod = (x: unknown): x is StartMethod => typeof x === "string" && (START_METHODS as string[]).includes(x);
