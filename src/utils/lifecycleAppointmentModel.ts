// Display rules of the Appointment Request (boards 20, 21; UI/UX I).
// Pure: the server decides every state and refusal; this only lays out the date
// picker, the key times and the timeline. No imports, so tests run it in Node.

const H = 3600 * 1000;
const DAY = 24 * H;
const PKT = 5 * H;
export const MIN_BEFORE_CUTOFF = 6 * H; // D-17, Q-APT-3
export const CHOOSE_OPENS_BEFORE = 48 * H; // D-14

/** The fixed times of a YYYY-MM-DD date in PKT (Q-APT-4), as epoch ms. */
export function appointmentTimes(dateKey: string) {
  const start = Date.parse(`${dateKey}T00:00:00Z`);
  const cutoff = start - PKT;
  return { cutoff, chooseOpensAt: cutoff - CHOOSE_OPENS_BEFORE, dateEnd: cutoff + DAY };
}

/** True when the date is still more than 6h from its cutoff (create, add a donor, +24h). */
export const apptOpen = (cutoffMs: number, nowMs: number) => cutoffMs - nowMs > MIN_BEFORE_CUTOFF;

/** How a calendar day of the date picker behaves (I.1), at `nowMs`. */
export type DayState = "open" | "past" | "too_soon";
export function appointmentDayState(key: string, nowMs: number): DayState {
  const today = new Date(nowMs + PKT).toISOString().slice(0, 10);
  if (key < today) return "past"; // crossed out
  // Today has already started, so it is "too soon" as well: a Simple Request fits
  return apptOpen(appointmentTimes(key).cutoff, nowMs) ? "open" : "too_soon";
}

/** The first day that can be picked: tomorrow, or the day after when tomorrow is too soon. */
export function firstOpenDay(nowMs: number): string {
  const day = (n: number) => new Date(nowMs + PKT + n * DAY).toISOString().slice(0, 10);
  return appointmentDayState(day(1), nowMs) === "open" ? day(1) : day(2);
}

/** The calendar goes one year ahead (YYYY-MM). */
export const lastAppointmentMonth = (nowMs: number) => {
  const d = new Date(nowMs + PKT);
  return `${d.getUTCFullYear() + 1}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

/**
 * Timeline (I.2): three zones on one bar from `from` (sending) to the date end:
 * Pending and Accepted (Choose not open yet) · Choose window · the date. Returns each
 * zone's share of the bar and where "now" sits, all between 0 and 1.
 */
export function timeline(a: { chooseOpensAt: number; cutoff: number; dateEnd: number }, fromMs: number, nowMs: number) {
  const start = Math.min(fromMs, a.chooseOpensAt);
  const span = Math.max(1, a.dateEnd - start);
  const share = (x: number) => Math.max(0, Math.min(1, x / span));
  return {
    waiting: share(a.chooseOpensAt - start),
    choose: share(a.cutoff - a.chooseOpensAt),
    date: share(a.dateEnd - a.cutoff),
    now: share(nowMs - start),
  };
}

/** "Choose opens", "Cutoff" and "Date ends" in the order the timeline shows them. */
export const keyTimes = (dateKey: string) => {
  const t = appointmentTimes(dateKey);
  return [
    { key: "lc2ApptChooseOpens", at: t.chooseOpensAt, start: true },
    { key: "lc2ApptCutoff", at: t.cutoff, start: true },
    { key: "lc2ApptDateEnds", at: t.dateEnd, start: false },
  ];
};
