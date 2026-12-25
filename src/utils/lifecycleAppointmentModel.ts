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

/** The bar of the timeline (I.2): the three zones as drawn on the board, not to scale. */
export const ZONES = [0.42, 0.29, 0.29];

/**
 * Where "now" is on the timeline: before Choose opens (zone 0), in the Choose window
 * (1), on the date (2) or after it (null), and its place on the bar, from 0 to 1.
 */
export function timelineNow(a: { chooseOpensAt: number; cutoff: number; dateEnd: number }, fromMs: number, nowMs: number): { zone: 0 | 1 | 2 | null; at: number } {
  const ends = [a.chooseOpensAt, a.cutoff, a.dateEnd];
  const zone = ends.findIndex((end) => nowMs < end);
  if (zone < 0) return { zone: null, at: 1 };
  const start = zone === 0 ? Math.min(fromMs, a.chooseOpensAt) : ends[zone - 1];
  const part = Math.max(0, Math.min(1, (nowMs - start) / Math.max(1, ends[zone] - start)));
  const before = ZONES.slice(0, zone).reduce((x, y) => x + y, 0);
  return { zone: zone as 0 | 1 | 2, at: before + ZONES[zone] * part };
}

/** "From sending", "Choose opens", "Cutoff" and "Date ends" (I.1), in order. Each has its text under `<key>Body`. */
export const keyTimes = (dateKey: string): { key: string; at: number | null; start: boolean }[] => {
  const t = appointmentTimes(dateKey);
  return [
    { key: "lc2ApptFromSending", at: null, start: true },
    { key: "lc2ApptChooseOpens", at: t.chooseOpensAt, start: true },
    { key: "lc2ApptCutoff", at: t.cutoff, start: true },
    { key: "lc2ApptDateEnds", at: t.dateEnd, start: false },
  ];
};

/**
 * What a Unit of a sent appointment offers (Q-APT-3, Q-APT-6): "find" a donor when no
 * card is open, "add" another candidate on a single Unit while nobody is arranged,
 * "too_late" within 6 hours of the cutoff, "over" after it, or nothing.
 */
export function apptUnitOffer(
  a: { multiUnit: boolean; cutoff: string; allowed: { findAnother: boolean } },
  u: { state: string; cards: { stage: string | null; holdReasons: string[] }[] },
  nowMs: number,
): "find" | "add" | "too_late" | "over" | null {
  if (u.state === "filled") return null;
  if (nowMs >= Date.parse(a.cutoff)) return "over";
  const live = u.cards.length > 0;
  if (live && (a.multiUnit || u.cards.some((c) => !["pending", "accepted"].includes(c.stage ?? "")))) return null;
  if (!a.allowed.findAnother || !apptOpen(Date.parse(a.cutoff), nowMs)) return "too_late";
  return live ? "add" : "find";
}
