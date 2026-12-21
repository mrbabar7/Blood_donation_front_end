// Display rules of the new Requests screen and the Home dock (Step 8, boards 04,
// 05, 10–15). Pure: the server decides membership, counts and order; this only
// maps its answer to text keys and dock content.
import type { LcCardView } from "./lifecycleCardModel";
import { countdown, primaryAction, actionLabelKey } from "./lifecycleCardModel";

const camel = (k: string) => k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase()).replace(/^./, (c) => c.toUpperCase());

/** Chip label key: Active chips (G.2) and the N-3 History groups. */
export const chipLabelKey = (chip: string) => `lc2Chip${camel(chip)}`;

export const SORT_CHOICES = ["needs_action", "deadline", "newest", "oldest"] as const;
export const sortLabelKey = (sort: string) => `lc2Sort${camel(sort)}`;

// G.4 date choices (Pick dates is not offered yet).
export const DATE_CHOICES: { key: string; days: number | null }[] = [
  { key: "lc2DateAny", days: null },
  { key: "lc2Date7", days: 7 },
  { key: "lc2Date30", days: 30 },
];

// Method filter: only Simple is served in Phase 1; Streak and Appointment come later.
export const METHOD_CHOICES = ["simple"] as const;

/** Number of filters in use, for the filter button badge (G.1). */
export const activeFilterCount = (f: { sort?: string | null; days?: number | null; method?: string }) =>
  (f.sort && f.sort !== "needs_action" ? 1 : 0) + (f.days ? 1 : 0) + (f.method ? 1 : 0);

/**
 * Closed dock (F): "[n] ACTIVE · [n] NEED YOU", then the top item's action and the
 * other party, and its countdown. Null when there is no active card (dock hidden).
 */
export function dockContent(
  summary: { activeCount: number; needsYouCount: number; top: (LcCardView & { needsYou: boolean }) | null },
  nowMs: number,
): { activeCount: number; needsYouCount: number; actionKey: string | null; party: string; countdown: ReturnType<typeof countdown> } | null {
  if (!summary || summary.activeCount <= 0 || !summary.top) return null;
  const top = summary.top;
  const action = top.needsYou ? primaryAction(top) : null;
  const other = top.role === "seeker" ? top.donor?.name || "" : top.seeker?.name || "";
  return {
    activeCount: summary.activeCount,
    needsYouCount: summary.needsYouCount,
    actionKey: action ? actionLabelKey(action) : null,
    party: shortName(other),
    countdown: countdown(top, nowMs),
  };
}

/** "Usman Javed" -> "Usman J." (F: the dock shows the party in short form). */
export function shortName(name: string): string {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] || "";
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

/** The server error codes of Step 8 that the app shows with its own text. */
export const accountDeletionRefused = (err: any): { cardId: string | null; message: string | null } | null => {
  const data = err?.response?.data;
  if (err?.response?.status !== 409 || data?.code !== "ACCOUNT_COMMITTED") return null;
  return { cardId: data?.cardId ?? null, message: data?.message ?? null };
};
export const switchLockedCommitted = (err: any) =>
  err?.response?.status === 409 && err?.response?.data?.code === "SWITCH_LOCKED_COMMITTED";
