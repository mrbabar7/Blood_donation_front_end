// How a finished call reads in the Calls list. Kept free of React so that it can be tested.
import type { CallHistoryItem } from "../api/call";
import type { CallTextKey } from "../i18n/callTranslations";

export type CallTone = "good" | "missed" | "quiet" | "live";
export type CallLook = {
  label: CallTextKey;
  tone: CallTone;
  /** in, out: an arrow. The others have a symbol of their own. */
  mark: "in" | "out" | "declined" | "unanswered" | "failed" | "live";
};

export function lookOf({ outcome, direction }: Pick<CallHistoryItem, "outcome" | "direction">): CallLook {
  const mine = direction === "outgoing";
  switch (outcome) {
    case "answered": return mine ? { label: "out_answered_out", tone: "good", mark: "out" } : { label: "out_answered_in", tone: "good", mark: "in" };
    case "missed": return { label: "out_missed", tone: "missed", mark: "in" };
    case "declined": return { label: mine ? "out_declined_out" : "out_declined_in", tone: "quiet", mark: "declined" };
    case "busy": return mine ? { label: "out_busy_out", tone: "quiet", mark: "unanswered" } : { label: "out_busy_in", tone: "missed", mark: "in" };
    case "no_answer": return { label: "out_no_answer", tone: "quiet", mark: "unanswered" };
    case "cancelled": return { label: "out_cancelled", tone: "quiet", mark: "out" };
    case "failed": return { label: "out_failed", tone: "quiet", mark: "failed" };
    case "ringing": return { label: "out_ringing", tone: "live", mark: mine ? "out" : "in" };
    case "ongoing": return { label: "out_ongoing", tone: "live", mark: "live" };
  }
}

/** Belongs in the "Missed" list. */
export const isMissed = (c: Pick<CallHistoryItem, "outcome" | "direction">) => lookOf(c).tone === "missed";

const DAY_MS = 86_400_000;
const midnight = (at: Date) => new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();

/** Newest first, one section for each day. `daysAgo` 0 is today. */
export function byDay(items: CallHistoryItem[], now = new Date()): { key: string; daysAgo: number; date: Date; data: CallHistoryItem[] }[] {
  const out: ReturnType<typeof byDay> = [];
  for (const c of items) {
    const date = new Date(c.createdAt);
    const key = String(midnight(date));
    if (out[out.length - 1]?.key !== key) out.push({ key, date, daysAgo: Math.max(0, Math.round((midnight(now) - midnight(date)) / DAY_MS)), data: [] });
    out[out.length - 1].data.push(c);
  }
  return out;
}
