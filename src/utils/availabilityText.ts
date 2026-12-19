// Pure helpers for the resting-donor availability summary (no React, so they are
// trivially unit-testable). The server decides WHEN a donor returns
// (nextAvailableDate, UTC); this file only turns that instant into friendly text.

export const DAY_MS = 86400000;

export type RemainingLabel =
  | { key: "availSoon" }
  | { key: "availToday" }
  | { key: "availInOneDay" }
  | { key: "availInDays"; n: number };

const sameLocalDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/**
 * "Available in 42 days" / "Available in 1 day" / "Available today" / "Available soon".
 * Never negative: a date that has already passed (the server's scheduled job has
 * not flipped the donor yet) reads "Available soon".
 * `fallbackDays` is the server's daysRemaining, used only when the date is missing.
 */
export function remainingLabel(nextIso: string | null | undefined, nowMs: number = Date.now(), fallbackDays?: number): RemainingLabel {
  const nextMs = nextIso ? Date.parse(nextIso) : NaN;
  if (!Number.isFinite(nextMs)) {
    if (fallbackDays && fallbackDays > 1) return { key: "availInDays", n: Math.ceil(fallbackDays) };
    if (fallbackDays === 1) return { key: "availInOneDay" };
    return { key: "availSoon" };
  }
  const ms = nextMs - nowMs;
  if (ms <= 0) return { key: "availSoon" };
  if (ms < DAY_MS) return sameLocalDay(new Date(nextMs), new Date(nowMs)) ? { key: "availToday" } : { key: "availInOneDay" };
  const days = Math.ceil(ms / DAY_MS);
  return days <= 1 ? { key: "availInOneDay" } : { key: "availInDays", n: days };
}

/** DD MMM YYYY (e.g. "03 Dec 2026"); "" when there is no valid date. */
export function formatAvailabilityDate(iso: string | null | undefined, locale: string): string {
  const ms = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(ms)) return "";
  return new Date(ms).toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric" });
}

/**
 * Is this list entry a RESTING donor (cooldown window still open)?
 * Trusts the server's flag; older cached rows without it fall back to the date /
 * days-remaining the server also sent.
 */
export function isRestingDonor(d: { isAvailable: boolean; isResting?: boolean; nextAvailableDate?: string | null; daysRemaining?: number }, nowMs: number = Date.now()): boolean {
  if (d.isAvailable) return false;
  if (typeof d.isResting === "boolean") return d.isResting;
  const next = d.nextAvailableDate ? Date.parse(d.nextAvailableDate) : NaN;
  if (Number.isFinite(next)) return next > nowMs;
  return (d.daysRemaining ?? 0) > 0;
}
