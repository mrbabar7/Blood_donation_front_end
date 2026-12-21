// Display rules of the Appointment Request (boards 20, 21; UI/UX I).
// Pure: the server decides every state and refusal; this only lays out the date
// picker, the key times and the timeline. No imports, so tests run it in Node.

const H = 3600 * 1000;
const DAY = 24 * H;
const PKT = 5 * H;
export const MIN_BEFORE_CUTOFF = 6 * H; // D-17, Q-APT-3
export const CHOOSE_OPENS_BEFORE = 48 * H; // D-14
export const MAX_APPT_UNITS = 20;

/** The fixed times of a YYYY-MM-DD date in PKT (Q-APT-4), as epoch ms. */
export function appointmentTimes(dateKey: string) {
  const start = Date.parse(`${dateKey}T00:00:00Z`);
  const cutoff = start - PKT;
  return { cutoff, chooseOpensAt: cutoff - CHOOSE_OPENS_BEFORE, dateEnd: cutoff + DAY };
}

/** True when the date is still more than 6h from its cutoff (create, add a donor, +24h). */
export const apptOpen = (cutoffMs: number, nowMs: number) => cutoffMs - nowMs > MIN_BEFORE_CUTOFF;

export type DayChoice = { key: string; tooSoon: boolean; past: boolean };

/**
 * The calendar days from today (PKT) for `count` days (I.1): a day whose start has
 * passed is crossed out; a day within 6h of its cutoff is "too soon" (Simple instead).
 */
export function appointmentDays(nowMs: number, count = 21): DayChoice[] {
  const out: DayChoice[] = [];
  let day = Math.floor((nowMs + PKT) / DAY) * DAY;
  for (let i = 0; i < count; i += 1, day += DAY) {
    const key = new Date(day).toISOString().slice(0, 10);
    const { cutoff } = appointmentTimes(key);
    out.push({ key, past: cutoff <= nowMs, tooSoon: cutoff > nowMs && !apptOpen(cutoff, nowMs) });
  }
  return out;
}

/** The first day that can be picked. */
export const firstOpenDay = (nowMs: number) => appointmentDays(nowMs, 3).find((d) => !d.past && !d.tooSoon)?.key ?? null;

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
    { key: "lc2ApptChooseOpens", at: t.chooseOpensAt },
    { key: "lc2ApptCutoff", at: t.cutoff },
    { key: "lc2ApptDateEnds", at: t.dateEnd },
  ];
};
