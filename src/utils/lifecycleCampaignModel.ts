// Display rules of the Streak Parent Campaign (boards 17, 18, 19, 26; UI/UX H).
// Pure: it turns the server's campaign view into what the screens show. The server
// decides every state and every allowed action; nothing here allows anything.
// No imports, so tests run it directly in Node.

export type CampaignStatus = "active" | "awaiting_decision" | "closing" | "fulfilled" | "partially_fulfilled" | "not_fulfilled";

const H = 3600 * 1000;
const DAY = 24 * H;
const PKT = 5 * H;
export const MIN_UNITS = 2;
export const MAX_UNITS = 20;

/** Campaign statuses always carry the word "Campaign" (H.1). */
export const campaignStatusKey = (status: string) =>
  ({
    active: "lc2CampaignActive",
    awaiting_decision: "lc2CampaignAwaiting",
    closing: "lc2CampaignClosing",
    fulfilled: "lc2CampaignFulfilled",
    partially_fulfilled: "lc2CampaignPartial",
    not_fulfilled: "lc2CampaignNotFulfilled",
  })[status] ?? "lc2CampaignActive";

export const isFinalCampaign = (status: string) => ["fulfilled", "partially_fulfilled", "not_fulfilled"].includes(status);

/** "UNIT n · FILLED / IN PROGRESS / OPEN, NEEDS A DONOR" (H.2). */
export const unitStateKey = (state: string) =>
  ({ filled: "lc2UnitFilled", in_progress: "lc2UnitInProgress", open: "lc2UnitOpen" })[state] ?? "lc2UnitOpen";

/** Segment bar: one segment per Unit, by its state (H.1); open Units are dashed. */
export function segments(units: { state: string; current?: { stage: string | null; holdReasons?: string[] } | null }[]) {
  return units.map((u) => {
    if (u.state === "filled") return { tone: "completed" as const, dashed: false };
    if (u.state === "open") return { tone: "open" as const, dashed: true };
    const held = !!u.current?.holdReasons?.length;
    return { tone: held ? ("on_hold" as const) : ((u.current?.stage ?? "pending") as string), dashed: false };
  });
}

/** Early extension preview (H.5.1): counted from the later of the current deadline and now. */
export function extendPreview(cdIso: string | null, nowMs: number, days: number): { atMs: number; fromDeadline: boolean } {
  const cd = cdIso ? Date.parse(cdIso) : 0;
  const base = Math.max(cd, nowMs);
  return { atMs: base + days * DAY, fromDeadline: cd >= nowMs };
}

/**
 * Dates the seeker may pick for the Campaign Deadline (Q-STK-15): the CD is the end
 * of the date (24:00 PKT) and must be at least 24 hours away. `count` dates from
 * the earliest allowed one, as YYYY-MM-DD.
 */
export function campaignDateChoices(nowMs: number, count = 10): string[] {
  const out: string[] = [];
  let day = Math.floor((nowMs + PKT) / DAY) * DAY; // start of today in PKT, as a UTC day number
  while (out.length < count) {
    const endUtc = day + DAY - PKT;
    if (endUtc - nowMs >= DAY) out.push(new Date(day).toISOString().slice(0, 10));
    day += DAY;
  }
  return out;
}

/** "Mon 7 Jan" for a YYYY-MM-DD key. */
export function shortDay(key: string): string {
  const d = new Date(`${key}T00:00:00Z`);
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()];
  const mo = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()];
  return `${wd} ${d.getUTCDate()} ${mo}`;
}

/** "7 Jan, 24:00 PKT" style label of an instant in PKT (the CD is always a day end). */
export function pktLabel(iso: string): string {
  const t = Date.parse(iso) + PKT;
  const d = new Date(t);
  const mo = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()];
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  // A day end reads "24:00" of the previous day
  if (h === 0 && m === 0) {
    const prev = new Date(t - 1);
    return `${prev.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][prev.getUTCMonth()]}, 24:00`;
  }
  return `${d.getUTCDate()} ${mo}, ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// ------------------------------------------------------------------ choosing donors (C2 p.20, H.4)
export type Pick = { id: string; selected: boolean };

/**
 * Show More (C2 p.20): replaces the donors the seeker did NOT select with the next
 * ones, keeping the selected ones and the list length. `fresh` are new candidates
 * not already in the list.
 */
export function showMore(list: Pick[], fresh: string[]): Pick[] {
  const queue = fresh.filter((id) => !list.some((p) => p.id === id));
  return list.map((p) => (p.selected ? p : queue.length ? { id: queue.shift() as string, selected: false } : p));
}

/** The donors to send to: the selected ones, at most `units`. */
export const selectedIds = (list: Pick[], units: number) => list.filter((p) => p.selected).slice(0, units).map((p) => p.id);

/** Adjust Units stepper bounds (H.6): increase only when the server allows it. */
export function adjustBounds(total: number, allowed: { increase: boolean; decrease: boolean }) {
  return { canAdd: allowed.increase && total < MAX_UNITS, canRemove: allowed.decrease && total > MIN_UNITS };
}
