// Display rules of the new Request Lifecycle card (boards 02, 07, 16; UI/UX G.5, K).
// Pure: it turns the server's card view into what the card shows. The server decides
// every state and every action (D-22); nothing here allows or refuses anything.
// No imports, so tests run it directly in Node.

export type LcRole = "seeker" | "donor";

export type LcAction = { action: string; enabled: boolean; reason: string | null };

export type LcDeadline = { kind: string; at: string; pktTime: string; pktDate: string; remainingMs: number } | null;

export type LcCardView = {
  id: string;
  engine: "v2";
  role: LcRole;
  method: string;
  requestId: string;
  unitId: string;
  bloodGroup: string;
  stage: string | null;
  label: string | null;
  holdReasons: string[];
  final: { status: string; at: string | null; by: string | null } | null;
  deadline: LcDeadline;
  /** While held: the countdown time kept ("Paused · [time] kept"). */
  paused?: { remainingMs: number } | null;
  validity: { hours: number | null; unlimited: boolean } | null;
  allowedActions: LcAction[];
  chatState: "open" | "read_only" | "none";
  version: number;
  t3ExtensionsLeft?: number;
  needsAttentionAt?: string | null;
  /** Unlimited check-in waiting for the seeker's answer (board 29). */
  checkIn?: { promptedAt: string; prompts: number } | null;
  createdAt: string | null;
  acceptedAt: string | null;
  contactShared: boolean;
  /** Report a Problem is offered from Accepted onward (RL-95). */
  canReportProblem?: boolean;
  notes?: string;
  seeker: { id: string; name: string; phone: string };
  location: { province: string; city: string; addressLine: string };
  donor: { id: string; name?: string; bloodType?: string; phone?: string };
};

const camel = (k: string) => k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase()).replace(/^./, (c) => c.toUpperCase());

/** Translation key of an action's button label. */
export const actionLabelKey = (action: string) => `lc2Act${camel(action)}`;

// Actions that end something are outlined in red (UI/UX C, Buttons).
const ENDING = new Set(["cancel_request", "remove", "cant_help_now", "cant_proceed", "no_longer_need", "cancel_arrangement"]);
export const isEndingAction = (action: string) => ENDING.has(action);

/** The one primary (filled) action: what the baseline expects next from this user (K.1, K.2). */
export function primaryAction(card: LcCardView): string | null {
  const enabled = card.allowedActions.filter((a) => a.enabled).map((a) => a.action);
  const held = card.holdReasons.length > 0;
  if (held && card.role === "seeker" && card.holdReasons.includes("donor_busy")) {
    return enabled.find((a) => a === "cancel_request" || a === "no_longer_need") ?? null;
  }
  const order = ["accept", "extend_24h", "choose", "keep", "confirm_arrangement", "donation_started", "mark_complete", "release"];
  return order.find((a) => enabled.includes(a)) ?? null;
}

/** One-line reason under a disabled button (UI/UX C: every disabled button carries one). */
export function disabledReasonKey(a: LcAction): string | null {
  if (a.enabled || !a.reason) return null;
  if (a.reason === "DECISION_WINDOW") return a.action === "choose" ? "lc2WhyChooseDecision" : "lc2WhyAcceptDecision";
  return `lc2Why${camel(a.reason.toLowerCase())}`;
}

// "[What] by" of the single countdown, per deadline and role (K.1).
const WHAT: Record<string, { seeker: string; donor: string }> = {
  t1: { seeker: "lc2CdValidUntil", donor: "lc2CdRespondBy" },
  pending_decision: { seeker: "lc2CdDecideBy", donor: "lc2CdSeekerDecidesBy" },
  post_accept: { seeker: "lc2CdDonorChoosesBy", donor: "lc2CdChooseBy" },
  a2: { seeker: "lc2CdDecideBy", donor: "lc2CdSeekerDecidesBy" },
  t2: { seeker: "lc2CdConfirmBy", donor: "lc2CdSeekerConfirmsBy" },
  t3: { seeker: "lc2CdDonorStartsBy", donor: "lc2CdTapStartedBy" },
  d9: { seeker: "lc2CdReviewFrom", donor: "lc2CdReviewFrom" },
};

/** "2d 4h", "7h 20m", "45m", "<1m". */
export function formatLeft(ms: number): string {
  const m = Math.floor(Math.max(0, ms) / 60000);
  if (m < 1) return "<1m";
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  if (d > 0) return h ? `${d}d ${h}h` : `${d}d`;
  if (h > 0) return mm ? `${h}h ${mm}m` : `${h}h`;
  return `${mm}m`;
}

const PKT_OFFSET_MS = 5 * 3600 * 1000;
const pktKey = (t: number) => new Date(t + PKT_OFFSET_MS).toISOString().slice(0, 10);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type Countdown = { whatKey: string; when: string; left: string; urgent: boolean; overdue: boolean };

/**
 * The card's one countdown, "[What] by [PKT time] · [time left]" (RL-22). The time
 * left is counted from the server's deadline and the device clock; under 3 hours it
 * turns red. Null when the card has no running countdown (held, final, Unlimited).
 */
export function countdown(card: LcCardView, nowMs: number): Countdown | null {
  const d = card.deadline;
  if (!d) return null;
  const what = WHAT[d.kind];
  if (!what) return null;
  const at = Date.parse(d.at);
  const leftMs = at - nowMs;
  const sameDay = pktKey(at) === pktKey(nowMs);
  const [, mo, da] = d.pktDate.split("-").map(Number);
  const when = sameDay ? d.pktTime : `${da} ${MONTHS[mo - 1]}, ${d.pktTime}`;
  return { whatKey: what[card.role], when, left: formatLeft(leftMs), urgent: leftMs < 3 * 3600 * 1000, overdue: leftMs <= 0 };
}

/** Footer chat line (UI/UX C): open, read-only, not yet, none while held. */
export function chatLineKey(card: LcCardView): string {
  if (card.chatState === "open") return "lc2ChatOpen";
  if (card.chatState === "read_only") return "lc2ChatReadOnly";
  if (card.final) return "lc2ChatNone";
  if (card.stage === "pending") return "lc2ChatNotYet";
  return "lc2ChatHeld";
}

/** "Your move:" / "Waiting:" / "Next:" sentence (G.5) for the states served so far. */
export function nextLineKey(card: LcCardView): string | null {
  if (card.final) {
    if (card.final.status === "completed_seeker_confirmed" || card.final.status === "completed_admin_verified") {
      return card.role === "seeker" ? "lc2NextThanks" : "lc2NextRestDonor";
    }
    if (card.role !== "seeker") return null;
    return ["rejected", "withdrawn", "expired", "released", "arrangement_cancelled", "confirmation_time_ended", "donation_not_started"].includes(card.final.status)
      ? "lc2NextFindAnother"
      : null;
  }
  if (card.holdReasons.length) {
    if (card.holdReasons.includes("donor_busy")) return card.role === "seeker" ? "lc2HeldDonorBusySeeker" : "lc2HeldDonorBusyDonor";
    return "lc2HeldUnitArranged";
  }
  const decision = card.label === "waiting_for_seeker_decision";
  if (card.stage === "pending" && card.checkIn) {
    if (card.role !== "seeker") return "lc2WaitDonorResponds";
    return card.checkIn.prompts >= 2 ? "lc2CheckinSecond" : "lc2CheckinAsk";
  }
  if (card.stage === "pending") {
    if (decision) return card.role === "seeker" ? "lc2MovePendingDecision" : "lc2WaitSeekerDecides";
    return card.role === "seeker" ? "lc2WaitDonorResponds" : "lc2MovePendingDonor";
  }
  if (card.stage === "accepted") {
    if (decision) return card.role === "seeker" ? "lc2MoveAcceptedDecision" : "lc2WaitSeekerDecides";
    return card.role === "seeker" ? "lc2WaitDonorChooses" : "lc2MoveAcceptedDonor";
  }
  const byStage: Record<string, [string, string]> = {
    seeker_selected: ["lc2MoveConfirm", "lc2WaitSeekerConfirms"],
    arrangement_confirmed: ["lc2WaitDonorStarts", "lc2MoveStartDonation"],
    donation_started: ["lc2MoveMarkComplete", "lc2WaitSeekerCompletes"],
    needs_attention: ["lc2NeedsAttentionNote", "lc2NeedsAttentionNote"],
  };
  const pair = card.stage ? byStage[card.stage] : undefined;
  return pair ? (card.role === "seeker" ? pair[0] : pair[1]) : null;
}

/** Translation key for a server refusal code; "This request has changed." by default (K.4). */
export function errorKey(code: string | undefined | null): string {
  const known = [
    "ALREADY_REQUESTED",
    "REJECTION_BLOCK",
    "DONOR_COMMITTED",
    "DONOR_UNAVAILABLE",
    "DONOR_RESTING",
    "DONOR_RESTRICTED",
    "DONOR_SUSPENDED",
    "BLOCKED",
    "SEEKER_BLOCKED",
    "ADDRESS_REQUIRED",
    "INVALID_VALIDITY",
    "NOTES_TOO_LONG",
    "UNIT_CLOSED",
  ];
  if (code && known.includes(code)) return `lc2Err${camel(code.toLowerCase())}`;
  return "lc2ErrRequestChanged";
}

/** Simple validity choices: 24 hours, 2 to 7 days, or Unlimited (C2 p.19, D-20). */
export const VALIDITY_CHOICES: { key: string; hours: number | null; unlimited: boolean }[] = [
  { key: "24h", hours: 24, unlimited: false },
  ...[2, 3, 4, 5, 6, 7].map((d) => ({ key: `${d}d`, hours: d * 24, unlimited: false })),
  { key: "unlimited", hours: null, unlimited: true },
];

/** Actions confirmed before sending: everything that ends something, plus Release and Choose. */
const CONFIRMED = new Set(["release", "choose", "cancel_selection", "confirm_arrangement", "donation_started", "mark_complete"]);
export const needsConfirm = (action: string) => ENDING.has(action) || CONFIRMED.has(action);

/** "Find Another Donor" (final, Unit may be open) or "Add Another Donor for This Unit" (live). */
export function addDonorOffer(card: LcCardView): "find" | "add" | null {
  if (card.role !== "seeker" || card.method !== "simple") return null;
  if (card.final) return nextLineKey(card) === "lc2NextFindAnother" ? "find" : null;
  if (card.holdReasons.includes("donor_busy")) return "find";
  return card.stage === "pending" || card.stage === "accepted" ? "add" : null;
}
