// Display rules of the new Requests screen and the Home dock (Step 8, boards 04,
// 05, 10–15). Pure: the server decides membership, counts and order; this only
// maps its answer to text keys and dock content.
import type { LcCampaignItem, LcListItem } from "../api/requests";
import { actionLabelKey, countdown, deadlineCountdown, primaryAction, type Countdown } from "./lifecycleCardModel";
import type { Lang } from "./lifecycleTime";

const camel = (k: string) => k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase()).replace(/^./, (c) => c.toUpperCase());

/** Chip label key: Active chips (G.2) and the N-3 History groups. */
export const chipLabelKey = (chip: string) => `lc2Chip${camel(chip)}`;

export const SORT_CHOICES = ["needs_action", "deadline", "newest", "oldest"] as const;
export const sortLabelKey = (sort: string) => `lc2Sort${camel(sort)}`;

// G.4 date choices; "Pick dates" opens the calendar (LifecycleDateRange).
export const DATE_CHOICES: { key: string; days: number | null }[] = [
  { key: "lc2DateAny", days: null },
  { key: "lc2Date7", days: 7 },
  { key: "lc2Date30", days: 30 },
];

// Method filter (G.4): Simple, Streak, Appointment; multi-select.
export const METHOD_CHOICES = ["simple", "streak", "appointment"] as const;
export const methodLabelKey = (m: string) => `lc2Method${camel(m)}`;

/** Number of filters in use, for the filter button badge (G.1). */
export const activeFilterCount = (f: { sort?: string | null; days?: number | null; method?: string; from?: string | null }) =>
  (f.sort && f.sort !== "needs_action" ? 1 : 0) + (f.days || f.from ? 1 : 0) + (f.method ? 1 : 0);

// ------------------------------------------------------------------ Streak campaign items
type ListItem = LcListItem;
/** A Streak campaign is one item everywhere (dock, Active, History); the rest are cards. */
export const isCampaignItem = (x: ListItem): x is LcCampaignItem => x.kind === "campaign";

/** Where tapping an item goes: the campaign, or the card. */
export const itemRoute = (x: ListItem) =>
  isCampaignItem(x)
    ? ({ pathname: "/lifecycle/campaign/[requestId]", params: { requestId: x.requestId } } as const)
    : ({ pathname: "/lifecycle/card/[cardId]", params: { cardId: x.id } } as const);

/** What a campaign asks of the seeker, as a text key; `{n}` is the Unit number. */
export function attentionText(a: { kind: string; unitNumber?: number }, t: (k: string) => string): string {
  const own: Record<string, string> = { campaign_decision: "lc2CampaignNeedsDecision", campaign_checkin: "lc2CampaignNeedsCheckin", open_unit: "lc2CampaignNeedsDonor" };
  return t(own[a.kind] ?? actionLabelKey(a.kind)).replace("{n}", String(a.unitNumber ?? ""));
}

/** The one countdown of an item. A campaign shows its most urgent decision, else its deadline. */
export function itemCountdown(x: ListItem, nowMs: number, lang: Lang = "en"): Countdown | null {
  if (!isCampaignItem(x)) return countdown(x, nowMs, lang);
  if (!x.deadline) return null;
  const what = x.deadline.kind === "cd" ? "lc2CdCampaignDeadline" : x.deadline.kind === "campaign_decision" ? "lc2CdCampaignDecisionDue" : "lc2CdDecideBy";
  return deadlineCountdown(x.deadline, what, nowMs, lang);
}

/**
 * Closed dock (F): "[n] ACTIVE · [n] NEED YOU", then the top item's action and the
 * other party, and its countdown. Null when there is no active item (dock hidden).
 */
export function dockContent(
  summary: { activeCount: number; needsYouCount: number; top: ListItem | null },
  nowMs: number,
  item: ListItem | null | undefined,
  t: (k: string) => string,
  lang: Lang = "en",
): { activeCount: number; needsYouCount: number; action: string | null; party: string; countdown: Countdown | null } | null {
  if (!summary || summary.activeCount <= 0 || !summary.top) return null;
  const top = item || summary.top;
  let action: string | null;
  let party: string;
  if (isCampaignItem(top)) {
    action = top.attention ? attentionText(top.attention, t) : null;
    party = shortName(top.attention?.donorName || "") || t("lc2CampaignTitle");
  } else {
    const key = top.needsYou ? primaryAction(top) : null;
    action = key ? t(actionLabelKey(key)) : null;
    party = shortName(top.role === "seeker" ? top.donor?.name || "" : top.seeker?.name || "");
  }
  return { activeCount: summary.activeCount, needsYouCount: summary.needsYouCount, action, party, countdown: itemCountdown(top, nowMs, lang) };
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

type DockItem = ListItem;
/**
 * The items the dock steps through when swiped sideways (F: "swipe the dock sideways
 * to step through the Needs you items; dots show position"). The commitment comes
 * first when it needs the user; with nothing waiting, the top item alone.
 */
export function dockItems(summary: {
  top: DockItem | null;
  commitment?: DockItem | null;
  groups?: { needs_you: DockItem[] };
}): DockItem[] {
  const items = [...(summary.commitment && summary.commitment.needsYou ? [summary.commitment] : []), ...((summary.groups && summary.groups.needs_you) || [])];
  if (items.length) return items;
  return summary.top ? [summary.top] : [];
}

/** Next index after a sideways swipe; dx < 0 is a swipe to the next item (mirrored in RTL). */
export function swipeIndex(index: number, count: number, dx: number, rtl = false): number {
  if (count <= 1 || Math.abs(dx) < 30) return index;
  const forward = rtl ? dx > 0 : dx < 0;
  return Math.min(count - 1, Math.max(0, index + (forward ? 1 : -1)));
}

// ------------------------------------------------------------------ Pick dates (G.4)
export type DateRange = { from: string | null; to: string | null };

/** Days of one month as YYYY-MM-DD, with leading nulls so Monday is the first column. */
export function monthGrid(year: number, month: number): (string | null)[] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${year}-${pad(month)}-${pad(i + 1)}`)];
}

/** First tap starts a range, the second closes it (either order); a third starts again. */
export function pickRange(r: DateRange, day: string): DateRange {
  if (!r.from || (r.from && r.to)) return { from: day, to: null };
  return day < r.from ? { from: day, to: r.from } : { from: r.from, to: day };
}

/** The donor eligibility strip (G.1): its text key and the date it names. */
export function eligibilityStrip(e: {
  eligible: boolean;
  restingUntil: string | null;
  available: boolean;
  committed: boolean;
  restrictedUntil: string | null;
} | null | undefined): { key: string; date: string | null; tone: "ok" | "warn" | "muted" } | null {
  if (!e) return null;
  if (e.restrictedUntil) return { key: "lc2EligRestricted", date: e.restrictedUntil, tone: "warn" };
  if (!e.eligible) return { key: "lc2EligResting", date: e.restingUntil, tone: "muted" };
  if (e.committed) return { key: "lc2EligCommitted", date: null, tone: "warn" };
  if (!e.available) return { key: "lc2EligSwitchOff", date: null, tone: "muted" };
  return { key: "lc2EligReady", date: null, tone: "ok" };
}

// ------------------------------------------------------------------ Discovery card (D)
/** Which state button a discovery card shows (UI/UX D table). */
export function lifecycleCardState(
  donor: { isAvailable?: boolean; lifecycle?: { openCardId: string | null; rejectionBlockUntil: string | null } | null },
  nowMs: number,
): "open" | "blocked" | "resting" | "send" {
  const lc = donor.lifecycle;
  if (lc?.openCardId) return "open";
  if (!donor.isAvailable) return "resting";
  if (lc?.rejectionBlockUntil && Date.parse(lc.rejectionBlockUntil) > nowMs) return "blocked";
  return "send";
}

/**
 * Discovery line under a donor (UI/UX D, board 04): "Seekability 70% · 2 pending ·
 * 1 accepted". The percentage is left out when the server hides it (null).
 */
export function lifecycleLine(
  x: { pending: number; accepted: number; seekability?: number | null },
  t: (k: string) => string,
): string {
  const parts: string[] = [];
  if (x.seekability != null) parts.push(t("lc2Seekability").replace("{n}", String(x.seekability)));
  if (x.pending || x.accepted) parts.push(t("lc2CountsLine").replace("{p}", String(x.pending)).replace("{a}", String(x.accepted)));
  return parts.join(" · ");
}
