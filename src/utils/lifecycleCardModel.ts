// Display rules of the new Request Lifecycle card (boards 02, 07, 16; UI/UX G.5, K).
// Pure: it turns the server's card view into what the card shows. The server decides
// every state and every action (D-22); nothing here allows or refuses anything.
import { dayMonth, formatLeft, pktClock, pktKey, pktLabel, pktStart, shortDay, type Lang } from "./lifecycleTime";
import { shownName } from "./deletedAccount";

export { formatLeft };

export type LcRole = "seeker" | "donor";

export type LcAction = { action: string; enabled: boolean; reason: string | null };

export type LcDeadline = { kind: string; at: string; pktTime: string; pktDate: string; remainingMs: number } | null;

export type LcCardView = {
  id: string;
  engine: "v2";
  role: LcRole;
  method: string | null;
  requestId: string | null;
  unitId: string | null;
  bloodGroup: string;
  stage: string | null;
  label: string | null;
  holdReasons: string[];
  /** `reason`: what the donor wrote with Can't Help Now, if anything. */
  final: { status: string; at: string | null; by: string | null; reason?: string | null } | null;
  /** Seeker, ended card: its Unit still needs a donor (K.3). */
  unitOpen?: boolean;
  /** Donor, Needs Attention: how many requests are held behind it (K.1). */
  heldRequests?: number;
  deadline: LcDeadline;
  /** While held: the countdown time kept ("Paused · [time] kept"). */
  paused?: { remainingMs: number } | null;
  validity: { hours: number | null; unlimited: boolean } | null;
  allowedActions: LcAction[];
  chatState: "open" | "read_only" | "none";
  /** Who an in-app call from this card rings; null while calls are closed. */
  callUserId?: string | null;
  version: number;
  t3ExtensionsLeft?: number;
  needsAttentionAt?: string | null;
  /** Unlimited check-in waiting for the seeker's answer (board 29). */
  checkIn?: { promptedAt: string; prompts: number } | null;
  createdAt: string | null;
  acceptedAt: string | null;
  /** Report a Problem is offered from Accepted onward (RL-95). */
  canReportProblem?: boolean;
  notes?: string;
  /** RL-77: the request's version and chosen address, for the seeker's edit screen. */
  requestEdit?: { version: number; addressId: string | null } | null;
  /** Donation Started · failure reported (G.6): who reported and whether it was answered. */
  failure?: { reportedBy: LcRole; reportedAt: string; byMe: boolean; answeredAt: string | null } | null;
  /** Needs Attention, the Admin outcome and appeals (G.7, G.8). */
  case?: LcCaseInfo | null;
  /** Streak: "Unit n of N · campaign", the CD and the campaign status (E, G.5, H). */
  campaign?: LcCardCampaign | null;
  /** Appointment: the date and its fixed PKT times (I.1 to I.4); "Unit n of N" when multi-unit. */
  appointment?: LcCardAppointment | null;
  seeker: { id: string; name: string; deleted?: boolean };
  location: { province: string; city: string; addressLine: string };
  donor: { id: string; name?: string; deleted?: boolean; bloodType?: string; area?: string };
  /** Seeker: every donor asked for this Unit, oldest first; null with one card per Unit. */
  unitDonors?: LcUnitDonor[] | null;
  /** Between the donor and the request, on a live card; a band when the donor hides the exact distance. */
  distance?: { km: number | null; band: string | null } | null;
  /** Declined: from when the seeker can ask this donor again (K.3). */
  requestAgainAt?: string | null;
  /** Completed: from when the donor can receive requests again (K.3). */
  availableAgainAt?: string | null;
  /** The seeker's rating of a completed donation; `stars` is null until given. */
  rating?: { stars: number | null } | null;
};

export type LcUnitDonor = { cardId: string; donorName: string; stage: string | null; holdReasons: string[]; final: { status: string } | null };

export type LcCardAppointment = {
  date: string;
  cutoff: string;
  chooseOpensAt: string;
  dateEnd: string;
  multiUnit: boolean;
  requestId?: string;
  unitNumber?: number | null;
  unitsTotal?: number;
};

export type LcCardCampaign = {
  requestId: string;
  status: string;
  unitNumber: number | null;
  unitsTotal: number;
  cd: string | null;
  unlimited: boolean;
  decisionDueAt: string | null;
};

export type LcCaseInfo = {
  status: "open" | "closed";
  outcome: { status: string; at: string | null; appealedFrom: string | null } | null;
  appeal: { deadline: string | null; canAppeal: boolean; mine: { status: string; at: string | null; decidedAt: string | null } | null };
  myStatement: { kind: "happened" | "not_happened"; via: string; details: string; at: string | null } | null;
  otherStatementGiven: boolean;
  restriction: { id: string; until: string | null; active: boolean; appeal: { status: string } | null } | null;
};

const camel = (k: string) => k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase()).replace(/^./, (c) => c.toUpperCase());

/** Translation key of an action's button label. */
export const actionLabelKey = (action: string) => `lc2Act${camel(action)}`;

// Actions that end something are outlined in red (UI/UX C, Buttons).
const ENDING = new Set(["cancel_request", "remove", "cant_help_now", "cant_proceed", "no_longer_need", "cancel_arrangement", "donation_didnt_happen"]);
export const isEndingAction = (action: string) => ENDING.has(action);

/** The one primary (filled) action: what the baseline expects next from this user (K.1, K.2). */
export function primaryAction(card: LcCardView): string | null {
  const enabled = card.allowedActions.filter((a) => a.enabled).map((a) => a.action);
  const held = card.holdReasons.length > 0;
  if (held && card.role === "seeker" && card.holdReasons.includes("donor_busy")) {
    return enabled.find((a) => a === "cancel_request" || a === "no_longer_need") ?? null;
  }
  // "I Have Donated" is the donor's answer to a failure report, so it is only a prompt then
  const order = ["accept", "extend_24h", "choose", "keep", "confirm_arrangement", "donation_started", "mark_complete", "release", ...(card.failure && !card.failure.byMe ? ["i_have_donated"] : [])];
  return order.find((a) => enabled.includes(a)) ?? null;
}

/** One-line reason under a disabled button (UI/UX C: every disabled button carries one). */
export function disabledReasonKey(a: LcAction): string | null {
  if (a.enabled || !a.reason) return null;
  if (a.reason === "DECISION_WINDOW") return a.action === "choose" ? "lc2WhyChooseDecision" : "lc2WhyAcceptDecision";
  // Streak frozen at the CD (K.1): "Accept returns if the campaign is extended"
  if (a.reason === "CAMPAIGN_FROZEN") return a.action === "accept" ? "lc2WhyAcceptFrozen" : a.action === "keep" ? "lc2WhyKeepFrozen" : "lc2WhyChooseFrozen";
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
  // 24h reply window after a failure report: the reporter waits, the other party replies
  fail: { seeker: "lc2CdReplyBy", donor: "lc2CdReplyBy" },
  // Streak: a Pending card shows the shared Campaign Deadline; frozen cards the decision
  cd: { seeker: "lc2CdCampaignDeadline", donor: "lc2CdCampaignDeadline" },
  campaign_decision: { seeker: "lc2CdCampaignDecisionDue", donor: "lc2CdCampaignDecisionDue" },
  // Appointment (I.3): T4, "Choose opens", then the cutoff where choosing closes
  t4: { seeker: "lc2CdValidUntil", donor: "lc2CdRespondBy" },
  choose_opens: { seeker: "lc2CdChooseOpens", donor: "lc2CdChooseOpens" },
  cutoff: { seeker: "lc2CdChoosingCloses", donor: "lc2CdChoosingCloses" },
};

export type Countdown = { whatKey: string; when: string; left: string; urgent: boolean; overdue: boolean; opens?: boolean; atCutoff?: boolean };

/**
 * The card's one countdown, "[What] by [PKT time] · [time left]" (RL-22). The time
 * left is counted from the server's deadline and the device clock; under 3 hours it
 * turns red. Null when the card has no running countdown (held, final, Unlimited).
 */
export function countdown(card: Pick<LcCardView, "deadline" | "role" | "failure" | "appointment">, nowMs: number, lang: Lang = "en"): Countdown | null {
  const d = card.deadline;
  if (!d) return null;
  const what = WHAT[d.kind];
  if (!what) return null;
  const whatKey = d.kind === "fail" && card.failure?.byMe ? "lc2CdOtherRepliesBy" : what[card.role];
  const cd = deadlineCountdown(d, whatKey, nowMs, lang);
  const a = card.appointment;
  if (!a) return cd;
  // Appointment (I.3): its fixed times read "20 Dec, 00:00" where the date starts and
  // "20 Dec, 24:00" where it ends; "Choose opens" is a start, so it is never urgent
  const at = Date.parse(d.at);
  if (at === Date.parse(a.dateEnd)) return { ...cd, when: pktLabel(d.at, lang) };
  const atCutoff = at === Date.parse(a.cutoff);
  if (d.kind === "choose_opens") return { ...cd, when: pktStart(d.at, lang), opens: true, urgent: false };
  return atCutoff ? { ...cd, when: pktStart(d.at, lang), atCutoff: d.kind !== "cutoff" } : cd;
}

/** "3h 10m left", "in 1d 4h" before something opens, "3h 10m left (cutoff)" when the cutoff ends it (I.3). */
export function leftText(cd: Countdown, t: (k: string) => string): string {
  const left = t(cd.opens ? "lc2CdIn" : "lc2CdLeft").replace("{time}", cd.left);
  return cd.atCutoff ? `${left} ${t("lc2CdAtCutoff")}` : left;
}

/** The countdown of any server deadline, in the app language. */
export function deadlineCountdown(d: NonNullable<LcDeadline>, whatKey: string, nowMs: number, lang: Lang = "en"): Countdown {
  const at = Date.parse(d.at);
  const leftMs = at - nowMs;
  const sameDay = pktKey(at) === pktKey(nowMs);
  // The server's pktTime is English ("6:05 PM"); Urdu writes the same instant as 18:05
  const clock = lang === "ur" ? pktClock(at) : d.pktTime;
  // The Campaign Deadline is the end of a day: "28 Dec, 24:00", as on the campaign screen
  const when = d.kind === "cd" ? pktLabel(d.at, lang) : sameDay ? clock : `${dayMonth(pktKey(at), lang)}${lang === "ur" ? "، " : ", "}${clock}`;
  return { whatKey, when, left: formatLeft(leftMs, lang), urgent: leftMs < 3 * 3600 * 1000, overdue: leftMs <= 0 };
}

/** Footer chat line (UI/UX C): open, read-only, not yet, none while held. */
export function chatLineKey(card: LcCardView): string {
  if (card.chatState === "open") return "lc2ChatOpen";
  if (card.chatState === "read_only") return "lc2ChatReadOnly";
  if (card.final) return "lc2ChatNone";
  if (card.stage === "pending") return "lc2ChatNotYet";
  return "lc2ChatHeld";
}

// Why a request ended, for its seeker and its donor (K.3). Completed cards thank instead.
const ENDED: Record<string, { seeker: string; donor: string }> = {
  rejected: { seeker: "lc2EndDeclined", donor: "lc2EndYouDeclined" },
  withdrawn: { seeker: "lc2EndWithdrawn", donor: "lc2EndYouDeclined" },
  released: { seeker: "lc2EndReleased", donor: "lc2EndYouReleased" },
  ended_by_seeker: { seeker: "lc2EndYouEnded", donor: "lc2EndTheyEnded" },
  cancelled_by_seeker: { seeker: "lc2EndYouEnded", donor: "lc2EndTheyEnded" },
  expired: { seeker: "lc2EndExpired", donor: "lc2EndExpired" },
  confirmation_time_ended: { seeker: "lc2EndNotConfirmed", donor: "lc2EndNotConfirmed" },
  donation_not_started: { seeker: "lc2EndNotStarted", donor: "lc2EndNotStarted" },
  donation_not_completed: { seeker: "lc2EndNotCompleted", donor: "lc2EndNotCompleted" },
  closed_unverified: { seeker: "lc2EndUnverified", donor: "lc2EndUnverified" },
  unit_filled: { seeker: "lc2EndUnitFilled", donor: "lc2EndUnitFilledDonor" },
  donor_donated_elsewhere: { seeker: "lc2EndElsewhere", donor: "lc2EndYouElsewhere" },
  appointment_window_closed: { seeker: "lc2EndCutoff", donor: "lc2EndCutoff" },
  appointment_date_passed: { seeker: "lc2NextApptDatePassed", donor: "lc2EndDatePassed" },
  campaign_ended: { seeker: "lc2EndWithCampaign", donor: "lc2EndWithCampaign" },
  account_closed: { seeker: "lc2EndAccountClosed", donor: "lc2EndAccountClosed" },
};
function endedKey(card: LcCardView): string | null {
  const f = card.final!;
  if (f.status === "arrangement_cancelled") return f.by === card.role ? "lc2EndYouCancelled" : "lc2EndTheyCancelled";
  return ENDED[f.status]?.[card.role] ?? null;
}

/** "Your move:" / "Waiting:" / "Next:" sentence (G.5) for the states served so far. */
export function nextLineKey(card: LcCardView): string | null {
  if (card.final) {
    if (card.final.status === "completed_seeker_confirmed" || card.final.status === "completed_admin_verified") {
      return card.role === "seeker" ? "lc2NextThanks" : "lc2NextRestDonor";
    }
    return endedKey(card);
  }
  if (card.holdReasons.length) {
    // Appointment held at the cutoff (N-9): stays held until it clears or the date ends
    if (heldAfterCutoff(card, Date.now())) return card.holdReasons.includes("donor_busy") ? "lc2ApptHeldAfterCutoff" : "lc2ApptHeldUnitAfterCutoff";
    if (card.holdReasons.includes("donor_busy")) return card.role === "seeker" ? "lc2HeldDonorBusySeeker" : "lc2HeldDonorBusyDonor";
    return "lc2HeldUnitArranged";
  }
  const decision = card.label === "waiting_for_seeker_decision";
  if (card.stage === "pending" && card.checkIn) {
    if (card.role !== "seeker") return "lc2WaitDonorResponds";
    return card.checkIn.prompts >= 2 ? "lc2CheckinSecond" : "lc2CheckinAsk";
  }
  if (card.label === "frozen_campaign") return card.role === "seeker" ? "lc2MoveCampaignDecision" : "lc2WaitCampaignDecision";
  if (card.stage === "pending") {
    if (decision && card.appointment && card.role === "seeker") return "lc2MoveApptDecision"; // no Unlimited
    if (decision) return card.role === "seeker" ? "lc2MovePendingDecision" : "lc2WaitSeekerDecides";
    return card.role === "seeker" ? "lc2WaitDonorResponds" : "lc2MovePendingDonor";
  }
  if (card.stage === "accepted") {
    if (decision) return card.role === "seeker" ? "lc2MoveAcceptedDecision" : "lc2WaitSeekerDecides";
    if (card.role === "donor" && chooseNotOpen(card)) return "lc2WaitChooseOpens";
    return card.role === "seeker" ? "lc2WaitDonorChooses" : "lc2MoveAcceptedDonor";
  }
  // The 12 hours to confirm end earlier when the cutoff comes first (I.3)
  if (card.stage === "seeker_selected" && card.appointment && card.deadline && Date.parse(card.deadline.at) === Date.parse(card.appointment.cutoff)) {
    return card.role === "seeker" ? "lc2MoveConfirmCutoff" : "lc2WaitConfirmCutoff";
  }
  if (card.stage === "donation_started" && card.failure) return card.failure.byMe ? "lc2WaitFailureReply" : "lc2MoveFailureReply";
  if (card.stage === "needs_attention" && card.case?.myStatement) return "lc2NeedsAttentionSent";
  const byStage: Record<string, [string, string]> = {
    seeker_selected: ["lc2MoveConfirm", "lc2WaitSeekerConfirms"],
    arrangement_confirmed: ["lc2WaitDonorStarts", "lc2MoveStartDonation"],
    donation_started: ["lc2MoveMarkComplete", "lc2WaitSeekerCompletes"],
    needs_attention: ["lc2NeedsAttentionNote", "lc2NeedsAttentionNote"],
  };
  const pair = card.stage ? byStage[card.stage] : undefined;
  return pair ? (card.role === "seeker" ? pair[0] : pair[1]) : null;
}

/** The card asks this user to do something now: the sentence is highlighted (board 02). */
export const isYourMove = (card: LcCardView): boolean => {
  const key = nextLineKey(card);
  return !card.final && !!key && (key.startsWith("lc2Move") || key.startsWith("lc2Checkin"));
};

/** That sentence in the app language, with the other party and the appointment's date where it names them. */
export function nextLineText(card: LcCardView, t: (k: string) => string, l: Lang = "en"): string | null {
  const key = nextLineKey(card);
  if (!key) return null;
  const other = shownName((card.role === "seeker" ? card.donor?.name : card.seeker?.name) || t(card.role === "seeker" ? "lc2Donor" : "lc2Seeker"), t("deletedAccount"));
  const text = t(key).replace("{name}", other).replace("{date}", card.appointment ? dayMonth(card.appointment.date, l) : "");
  const then = addDonorOffer(card) === "find" && card.final ? "lc2NextFindAnother" : key === "lc2EndCutoff" && card.role === "seeker" ? "lc2NextApptNewRequest" : null;
  return then ? `${text} ${t(then)}` : text;
}

/** Appointment: accepted, but Choose opens only 48 hours before the date. */
export const chooseNotOpen = (card: Pick<LcCardView, "allowedActions">) => card.allowedActions.some((a) => a.action === "choose" && a.reason === "CHOOSE_NOT_OPEN");

/** Appointment held when choosing closed (N-9): it ends when the hold clears or the date ends. */
export const heldAfterCutoff = (card: Pick<LcCardView, "appointment" | "holdReasons" | "final">, nowMs: number) =>
  !!card.appointment && !card.final && card.holdReasons.length > 0 && apptPhase(card.appointment, nowMs) !== "before";

/** "Your move: confirm it." -> the bold lead and the rest. No lead: the whole text. */
export function splitLead(text: string): { lead: string; text: string } {
  const m = /^([^:.]{1,24}:)\s+(.+)$/s.exec(text);
  return m ? { lead: m[1], text: m[2] } : { lead: "", text };
}

/** What a final card adds, with the date it names (K.3). `alone`: it says everything by itself. */
export function finalNote(card: LcCardView, nowMs: number): { key: string; at: string; alone: boolean } | null {
  if (!card.final) return null;
  if (card.requestAgainAt && Date.parse(card.requestAgainAt) > nowMs) return { key: "lc2RequestAgainAfter", at: card.requestAgainAt, alone: false };
  if (card.availableAgainAt && Date.parse(card.availableAgainAt) > nowMs) {
    const unverified = card.final.status === "closed_unverified";
    return { key: unverified ? "lc2RestingUntil" : "lc2AvailableAgainFrom", at: card.availableAgainAt, alone: !unverified };
  }
  return null;
}

/** "Simple", "Streak · Unit 2 of 5", "Appointment · Wed 7 Jan · Unit 1 of 3" (G.5). */
export function methodTag(card: LcCardView, t: (k: string) => string, l: Lang = "en"): string {
  const unit = campaignLine(card) ?? appointmentUnitLine(card);
  return [
    t(`lc2Method${camel(card.method || "simple")}`),
    card.appointment ? shortDay(card.appointment.date, l) : "",
    unit ? t("lc2UnitOfN").replace("{n}", String(unit.unit)).replace("{total}", String(unit.total)) : "",
  ].filter(Boolean).join(" · ");
}

/** Compact title (boards 05, 10): "Bushra Khan needs A+ · Okara" for a donor, "Usman Javed · A+" for a seeker. */
export function compactTitle(card: LcCardView, name: string, t: (k: string) => string): string {
  const group = `\u200E${card.bloodGroup}\u200E`;
  if (card.role === "seeker") return `${name} · ${group}`;
  return [t("lc2NeedsGroup").replace("{name}", name).replace("{group}", group), card.location.city].filter(Boolean).join(" · ");
}

/**
 * The one filled button. A reply to a failure report leads with Agree (K.1); Needs
 * Attention statements, Release and actions that end something are never filled.
 */
function filledAction(card: LcCardView): string | null {
  if (card.stage === "needs_attention") return null;
  if (card.failure && !card.failure.byMe) return card.allowedActions.find((a) => a.enabled && ["donation_didnt_happen", "cant_proceed"].includes(a.action))?.action ?? null;
  const main = primaryAction(card);
  return main && main !== "release" && !isEndingAction(main) ? main : null;
}

/**
 * The card's buttons in the order of the boards: the main action, then Chat while it is
 * open, then the rest, with those that end something last. With no main action to take,
 * Chat is the main one once the arrangement is confirmed (K.1).
 */
export function cardButtons(card: LcCardView, withChat: boolean): { action: string; enabled: boolean; kind: "primary" | "outline" | "ending" }[] {
  const primary = filledAction(card);
  const plain = card.stage === "needs_attention";
  const own = card.allowedActions.map((a) => ({
    action: a.action,
    enabled: a.enabled,
    kind: a.action === primary ? ("primary" as const) : isEndingAction(a.action) && !plain ? ("ending" as const) : ("outline" as const),
  }));
  const chat = withChat && card.chatState === "open" && !card.final
    ? [{ action: "chat", enabled: true, kind: !primary && card.stage === "arrangement_confirmed" ? ("primary" as const) : ("outline" as const) }]
    : [];
  return [...own.filter((b) => b.kind === "primary"), ...chat, ...own.filter((b) => b.kind === "outline"), ...own.filter((b) => b.kind === "ending")];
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
    "SEEKER_RESTRICTED",
    "STATEMENT_GIVEN",
    "APPEAL_GIVEN",
    "APPEAL_WINDOW_ENDED",
    // Streak (FD 11)
    "INVALID_UNITS",
    "INVALID_CAMPAIGN_DATE",
    "NO_DONOR_AVAILABLE",
    "CAMPAIGN_DECISION_PENDING",
    "CAMPAIGN_NOT_ACTIVE",
    "ADJUST_NEEDS_12H",
    "UNIT_NOT_REMOVABLE",
    "UNIT_HAS_CARD",
    "TOO_MANY_DONORS",
    "DONOR_REQUIRED",
    "MAX_UNITS",
    // Appointment (FD 10)
    "INVALID_APPOINTMENT_DATE",
    "APPOINTMENT_TOO_SOON",
    "APPOINTMENT_ACCEPTED",
    "UNIT_REQUIRED",
    // The hourly donor limit (LifecycleSendLimit shows its numbers) and too many refused calls
    "SEND_LIMIT_REACHED",
    "RATE_LIMITED",
  ];
  if (code && known.includes(code)) return `lc2Err${camel(code.toLowerCase())}`;
  return "lc2ErrRequestChanged";
}

/** Simple validity choices: 24 hours, 2 to 7 days, or Unlimited (C2 p.19, D-20). */
export const VALIDITY_CHOICES: { key: string; hours: number | null; unlimited: boolean }[] = [
  { key: "24h", hours: 24, unlimited: false },
  ...[2, 3, 4, 5, 6, 7].map((d) => ({ key: `${d}d`, hours: d * 24, unlimited: false })),
];

/** Actions confirmed before sending: everything that ends something, plus Release and Choose. */
const CONFIRMED = new Set(["release", "choose", "cancel_selection", "confirm_arrangement", "donation_started", "mark_complete", "i_have_donated"]);
export const needsConfirm = (action: string) => ENDING.has(action) || CONFIRMED.has(action);

/** Where an appointment is now: before the cutoff, on the date, or after the date. */
export function apptPhase(a: { cutoff: string; dateEnd: string }, nowMs: number): "before" | "on_date" | "after" {
  if (nowMs < Date.parse(a.cutoff)) return "before";
  return nowMs < Date.parse(a.dateEnd) ? "on_date" : "after";
}

/** What an appointment card adds under its buttons (I.3). */
export function apptNotes(card: Pick<LcCardView, "role" | "stage" | "label" | "final" | "holdReasons" | "appointment">, nowMs: number): string[] {
  if (!card.appointment || card.final) return [];
  if (card.stage === "arrangement_confirmed") return ["lc2ApptCutoffNoEffect"];
  if (card.stage === "pending" && card.role === "seeker" && card.label === "waiting_for_seeker_decision" && !card.holdReasons.length) return ["lc2ApptNoUnlimited"];
  if (card.role === "donor" && heldAfterCutoff(card, nowMs) && !card.holdReasons.includes("donor_busy")) return ["lc2ApptNoRelease"];
  return [];
}

/** Appointment card line: "Unit 2 of 3" on a multi-unit request. */
export function appointmentUnitLine(card: LcCardView): { unit: number; total: number } | null {
  const a = card.appointment;
  if (card.method !== "appointment" || !a || !a.multiUnit || !a.unitNumber || !a.unitsTotal) return null;
  return { unit: a.unitNumber, total: a.unitsTotal };
}

/** Streak card line: "Unit 2 of 5 · Campaign" (E, G.5). Null for other methods. */
export function campaignLine(card: LcCardView): { unit: number; total: number } | null {
  const c = card.campaign;
  if (card.method !== "streak" || !c || !c.unitNumber) return null;
  return { unit: c.unitNumber, total: c.unitsTotal };
}

/**
 * RL-77 "Edit notes and location": the seeker may change only the notes and the
 * location (never the blood group) while the card is still live.
 */
export function canEditRequest(card: Pick<LcCardView, "role" | "final" | "requestEdit">): boolean {
  return card.role === "seeker" && !card.final && !!card.requestEdit;
}

/**
 * The PATCH body for an RL-77 edit: only what changed, with the request version the
 * seeker saw. Null when nothing changed (Save stays disabled).
 */
export function editRequestBody(
  card: Pick<LcCardView, "notes" | "requestEdit">,
  draft: { notes: string; addressId: string | null },
): { notes?: string; addressId?: string; version: number } | null {
  if (!card.requestEdit) return null;
  const body: { notes?: string; addressId?: string; version: number } = { version: card.requestEdit.version };
  const notes = draft.notes.trim();
  if (notes !== (card.notes ?? "").trim()) body.notes = notes;
  if (draft.addressId && draft.addressId !== card.requestEdit.addressId) body.addressId = draft.addressId;
  return body.notes === undefined && body.addressId === undefined ? null : body;
}

const ARRANGED = ["seeker_selected", "arrangement_confirmed", "donation_started", "needs_attention"];
/** One donor of this Unit is already being arranged, so a new one starts On Hold (FD 9). */
export const unitInProgress = (card: Pick<LcCardView, "holdReasons" | "unitDonors">) =>
  card.holdReasons.includes("unit_being_arranged") || (card.unitDonors ?? []).some((x) => !x.final && ARRANGED.includes(x.stage ?? ""));

/**
 * The exact place, shown on the card once the arrangement is confirmed (Q-DISC-2). The
 * server sends it to the donor only from then on; the seeker always has their own address.
 */
export const showsExactPlace = (card: Pick<LcCardView, "role" | "stage" | "location">) =>
  !!card.location.addressLine && (card.role === "donor" || ["arrangement_confirmed", "donation_started", "needs_attention"].includes(card.stage ?? ""));

/** "Find Another Donor" (final, Unit may be open) or "Add Another Donor for This Unit" (live). */
export function addDonorOffer(card: LcCardView): "find" | "add" | null {
  if (card.role !== "seeker") return null;
  // An ended card offers another donor while its Unit still needs one (FD 11.3, K.3)
  if (card.final && (card.unitOpen === false || ["completed_seeker_confirmed", "completed_admin_verified", "unit_filled", "appointment_window_closed", "appointment_date_passed"].includes(card.final.status))) return null;
  // Single-unit Appointment takes several candidates as Simple does (Q-APT-6), not within
  // 6h of the cutoff (Q-APT-3); a multi-unit one refills Units from the appointment screen.
  if (card.method === "appointment") {
    const a = card.appointment;
    if (!a || a.multiUnit || Date.parse(a.cutoff) - Date.now() <= 6 * 3600 * 1000) return null;
  } else if (card.method !== "simple") return null;
  if (card.final) return "find";
  if (card.holdReasons.includes("donor_busy")) return "find";
  // The decision window already offers Find More Donors: one way in is enough
  if (card.allowedActions.some((a) => a.action === "find_more_donors")) return null;
  return card.stage === "pending" || card.stage === "accepted" ? "add" : null;
}

// ------------------------------------------------------------------ Needs Attention and outcome (G.7, G.8)
/** In Needs Attention every button is a statement: it opens the statement sheet (board 27). */
export const isStatementAction = (card: LcCardView, action: string) =>
  card.stage === "needs_attention" && ["mark_complete", "donation_didnt_happen", "i_have_donated", "cant_proceed"].includes(action);

/** The statement each button records (G.7): seeker "The donation happened" is the Mark as Complete statement. */
export const statementLabelKey = (action: string) =>
  ({
    mark_complete: "lc2StmtHappenedSeeker",
    donation_didnt_happen: "lc2StmtNotHappenedSeeker",
    i_have_donated: "lc2StmtHappenedDonor",
    cant_proceed: "lc2StmtNotHappenedDonor",
  })[action] ?? actionLabelKey(action);

/** Days left to appeal, counted up (a part day is a day), or null when no appeal is open. */
export function appealDaysLeft(card: LcCardView, nowMs: number): number | null {
  const c = card.case;
  if (!c || !c.appeal.canAppeal || !c.appeal.deadline) return null;
  const left = Date.parse(c.appeal.deadline) - nowMs;
  return left > 0 ? Math.ceil(left / (24 * 3600 * 1000)) : null;
}

/** "What this means for you" after an Admin outcome (G.8). */
export function outcomeMeaningKey(card: LcCardView): string | null {
  const status = card.case?.outcome?.status;
  if (!status) return null;
  if (status === "completed_admin_verified") return card.role === "seeker" ? "lc2OutcomeCompletedSeeker" : "lc2OutcomeCompletedDonor";
  if (status === "donation_not_completed") return card.role === "seeker" ? "lc2OutcomeNotCompletedSeeker" : "lc2OutcomeNotCompletedDonor";
  if (status === "closed_unverified") return card.role === "seeker" ? "lc2OutcomeUnverifiedSeeker" : "lc2OutcomeUnverifiedDonor";
  return null;
}

/** Button label (G.6, G.7): replies to a failure report read Agree / Disagree; Needs Attention buttons are statements. */
export function buttonLabelKey(card: LcCardView, action: string): string {
  if (isStatementAction(card, action)) return statementLabelKey(action);
  if (card.stage === "donation_started" && card.failure && !card.failure.byMe) {
    const reply: Record<string, string> = {
      donation_didnt_happen: "lc2AgreeDidntHappen",
      cant_proceed: "lc2AgreeCantProceed",
      mark_complete: "lc2DisagreeMarkComplete",
      i_have_donated: "lc2DisagreeIHaveDonated",
    };
    if (reply[action]) return reply[action];
  }
  return actionLabelKey(action);
}

/** "Failure reported, waiting for [other party]" (status fixture label). */
export const failureLabelKey = (card: LcCardView) =>
  card.failure?.reportedBy === "donor" ? "lc2LabelFailureReportedWaitSeeker" : "lc2LabelFailureReportedWaitDonor";
