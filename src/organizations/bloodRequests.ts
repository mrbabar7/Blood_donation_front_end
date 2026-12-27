// What the blood request pages know without asking the server: how each status reads for
// staff and for the person who asked, the time left, and the checks before sending.
import type { BloodRequestStatus } from "../api/bloodRequests";
import type { MaterialSymbolName } from "../theme/materialSymbolPaths";
import { clockText } from "./finder";
import { BLOOD_GROUPS } from "./bloodStock";

type Pill = { kind: "ok" | "warn" | "neutral"; icon: MaterialSymbolName; labelKey: string };
const pill = (kind: Pill["kind"], icon: MaterialSymbolName, labelKey: string): Pill => ({ kind, icon, labelKey });

const CLOSED: Record<string, Pill> = {
  collected: pill("ok", "checkCircle", "brCollected"),
  cancelled: pill("neutral", "cancel", "brCancelled"),
  not_provided: pill("neutral", "block", "brNotProvided"),
  not_answered: pill("neutral", "hourglass", "brNotAnswered"),
  not_collected: pill("neutral", "schedule", "brNotCollected"),
};
export const STAFF_STATUS: Record<BloodRequestStatus, Pill> = {
  sent: pill("warn", "notifications", "brNew"),
  checking: pill("warn", "search", "brChecking"),
  needs_info: pill("neutral", "help", "brWaitingReply"),
  held: pill("warn", "bloodtype", "brHeldNotReady"),
  ready: pill("ok", "taskAlt", "brReady"),
  ...CLOSED,
} as Record<BloodRequestStatus, Pill>;
export const MY_STATUS: Record<BloodRequestStatus, Pill> = {
  sent: pill("warn", "hourglass", "brSent"),
  checking: pill("warn", "search", "brBankChecking"),
  needs_info: pill("warn", "help", "brQuestionForYou"),
  held: pill("ok", "bloodtype", "brHeldForYou"),
  ready: pill("ok", "taskAlt", "brReady"),
  ...CLOSED,
} as Record<BloodRequestStatus, Pill>;

/** How a request that ended reads for the person who asked. */
export const MY_ENDING: Record<string, string> = {
  collected: "brNextCollected",
  cancelled: "brNextCancelled",
  not_provided: "brNextNotProvided",
  not_answered: "brNextNotAnswered",
  not_collected: "brNextNotCollected",
};
/** Why it ended, when there is more to say than the status. */
export const CLOSED_REASON_KEY: Record<string, string> = {
  no_stock: "brWhyNoStock",
  needs_doctor_paper: "brWhyDoctorPaper",
  cannot_reach: "brWhyCannotReach",
  outside_hours: "brWhyOutsideHours",
  bag_problem: "brWhyBagProblem",
  bank_unavailable: "brWhyBankUnavailable",
  no_reply_to_bank: "brWhyNoReply",
};
export const BLOOD_DECLINE_KEY: Record<string, string> = {
  no_stock: "brDeclineNoStock",
  needs_doctor_paper: "brDeclineDoctorPaper",
  cannot_reach: "brDeclineCannotReach",
  outside_hours: "brDeclineOutsideHours",
  bag_problem: "brDeclineBagProblem",
  bank_unavailable: "brStepBankClosed",
  other: "discardOther",
};
export const REQUEST_STEP_KEY: Record<string, string> = {
  sent: "brStepSent",
  opened: "brStepOpened",
  asked: "brStepAsked",
  answered: "brStepAnswered",
  held: "brStepHeld",
  ready: "brStepReady",
  bags_changed: "brStepBagsChanged",
  extended: "brStepExtended",
  contact_changed: "brStepContactChanged",
  collected: "brStepCollected",
  cancelled: "brStepCancelled",
  declined: "brStepDeclined",
  bank_closed: "brStepBankClosed",
  not_answered: "brStepNotAnswered",
  not_collected: "brStepNotCollected",
};

/** A status can come from a newer server than this app. */
export const statusPill = (side: "staff" | "mine", status: string): Pill =>
  (side === "staff" ? STAFF_STATUS : MY_STATUS)[status as BloodRequestStatus] ?? pill("neutral", "info", "actOther");

/** The short mark staff see on a request: at the end of its line and in the header. */
const STAFF_MARK: Record<string, { labelKey: string; tone: "amber" | "info" | "good" | "plain" }> = {
  sent: { labelKey: "brTabWaiting", tone: "amber" },
  checking: { labelKey: "brChecking", tone: "amber" },
  needs_info: { labelKey: "brTabAsked", tone: "info" },
  held: { labelKey: "brTabHeld", tone: "amber" },
  ready: { labelKey: "brTabReady", tone: "good" },
  collected: { labelKey: "brCollected", tone: "good" },
  cancelled: { labelKey: "brCancelled", tone: "plain" },
  not_provided: { labelKey: "brDeclined", tone: "plain" },
};
export const staffMark = (status: string) => STAFF_MARK[status] ?? { labelKey: "brTabClosed", tone: "plain" as const };

/** The time left until `iso`, in the largest unit that still says something. */
export function timeLeft(iso: string | null | undefined, now: number = Date.now()): { key: "brTimeUp" | "brMinutesLeft" | "brHoursLeft" | "brDaysLeft"; n: number; soon: boolean } | null {
  const at = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(at)) return null;
  const minutes = Math.ceil((at - now) / 60000);
  if (minutes <= 0) return { key: "brTimeUp", n: 0, soon: true };
  if (minutes < 60) return { key: "brMinutesLeft", n: minutes, soon: true };
  if (minutes < 48 * 60) return { key: "brHoursLeft", n: Math.floor(minutes / 60), soon: false };
  return { key: "brDaysLeft", n: Math.floor(minutes / 1440), soon: false };
}

/** The time left, to the minute while it is short: "3 h 12 min". */
export function leftText(iso: string | null | undefined, t: (key: string, vars?: Record<string, number>) => string, now: number = Date.now()): { text: string; over: boolean } | null {
  const at = timeLeft(iso, now);
  if (!at) return null;
  return at.key === "brHoursLeft" ? { text: spanText(Math.ceil((Date.parse(iso!) - now) / 60000), t), over: false } : { text: t(at.key, { n: at.n }), over: at.key === "brTimeUp" };
}

/** Minutes as "45 min" or "6 h". */
export const spanView = (minutes: number): { key: "brSpanMinutes" | "brSpanHours"; n: number } =>
  minutes && minutes % 60 === 0 ? { key: "brSpanHours", n: minutes / 60 } : { key: "brSpanMinutes", n: minutes };

/** Any number of minutes, such as an average: "45 min", "2 h 10 min". */
export function spanText(minutes: number, t: (key: string, vars?: Record<string, number>) => string): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? t("brSpanHours", { n: h }) : "", m || !h ? t("brSpanMinutes", { n: m }) : ""].filter(Boolean).join(" ");
}
/** When the request that has waited longest was sent. */
export const oldestWaiting = (items: { sentAt: string }[]): string | null => items.reduce<string | null>((a, r) => (!a || r.sentAt < a ? r.sentAt : a), null);

/** How long something has waited, in the largest unit that says something. */
export function waitedFor(iso: string | null | undefined, now: number = Date.now()): { key: "brMinutesLeft" | "brHoursLeft" | "brDaysLeft"; n: number } | null {
  const at = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(at)) return null;
  const minutes = Math.max(1, Math.floor((now - at) / 60000));
  if (minutes < 60) return { key: "brMinutesLeft", n: minutes };
  if (minutes < 48 * 60) return { key: "brHoursLeft", n: Math.floor(minutes / 60) };
  return { key: "brDaysLeft", n: Math.floor(minutes / 1440) };
}

export const REPORT_DAYS = [7, 30, 90] as const;
/** Why blood wasn't provided, as staff chose it or as the system noted it. */
export const REPORT_REASON_KEY: Record<string, string> = { ...BLOOD_DECLINE_KEY, no_reply_to_bank: "reportNoReply" };

const HOLD_CHOICES = [30, 60, 120, 240, 360, 720, 1440, 2880, 4320];
/** Hold times to offer: this bank's usual one, and round ones up to its longest. */
export const holdChoices = (usual: number, longest: number): number[] =>
  [...new Set([usual, ...HOLD_CHOICES])].filter((m) => m <= longest).sort((a, b) => a - b);
/** New deadlines, in minutes from now: later than the current one and within the longest hold. */
export function extendChoices({ holdUntil, heldAt }: { holdUntil: string | null; heldAt: string | null }, longest: number, now: number = Date.now()): number[] {
  const latest = Date.parse(heldAt ?? "") + longest * 60000;
  const until = Date.parse(holdUntil ?? "");
  return HOLD_CHOICES.filter((m) => now + m * 60000 > until && now + m * 60000 <= latest);
}

export const NOT_SURE = "not_sure";
export const MAX_REQUEST_UNITS = 20;
/** The units a link carries, as a number the request form takes. */
export const unitsFrom = (x: unknown): number => Math.min(MAX_REQUEST_UNITS, Math.max(1, Math.floor(Number(x)) || 1));
export const phoneLooksRight = (phone: string) => /^[+()\-\s\d]{7,20}$/.test(phone.trim()) && phone.replace(/\D/g, "").length >= 7;

/** The last day blood can be asked for. */
export const lastDay = (today: string): string => new Date(Date.parse(`${today}T00:00:00Z`) + 30 * 86400000).toISOString().slice(0, 10);

export type AskForm = { bloodGroup: string; component: string; units: number; urgency: string; neededOn: string; contactPhone: string; contactName: string; hospital: string };

/** Checks a request before sending it. The errors are text keys; the server checks again. The
 *  page says what the bank will see and that sending agrees to it. */
export function askPayload(f: AskForm, branchId: string, today: string) {
  const errors: Partial<Record<keyof AskForm, string>> = {};
  if (!(BLOOD_GROUPS as readonly string[]).includes(f.bloodGroup)) errors.bloodGroup = "chooseBloodGroup";
  if (!f.component) errors.component = "brChooseComponent";
  if (!f.urgency) errors.urgency = "brChooseWhen";
  const neededOn = f.urgency === "planned" ? f.neededOn : "";
  if (f.urgency === "planned") {
    const last = lastDay(today);
    if (!neededOn || neededOn < today || neededOn > last) errors.neededOn = "brDateRange";
  }
  if (!phoneLooksRight(f.contactPhone)) errors.contactPhone = "brPhoneWrong";
  return {
    errors,
    payload: {
      branchId, bloodGroup: f.bloodGroup, component: f.component, units: f.units, urgency: f.urgency, ...(neededOn ? { neededOn } : {}),
      contactPhone: f.contactPhone.trim(), contactName: f.contactName.trim(), hospital: f.hospital.trim(), consent: true,
    },
  };
}

// ---- where a request stands -------------------------------------------------------

const PKT = 5 * 3600 * 1000;
/** The day and the time in Pakistan, as "2026-12-27" and "3:30 PM". */
export function dayAndTime(iso: string | null | undefined): { day: string; time: string } | null {
  const at = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(at)) return null;
  const d = new Date(at + PKT);
  return { day: d.toISOString().slice(0, 10), time: clockText(d.getUTCHours() * 60 + d.getUTCMinutes()) };
}

export type TrackStep = { key: string; state: "done" | "now" | "next"; at?: string | null; hint?: string; values?: Record<string, number>; seenAt?: string | null };
type Tracked = { status: string; stage: string; sentAt: string; openedAt: string | null; closedAt: string | null; history: { type: string; at: string }[] };

/** The way from sending to collecting, or how it ended. */
export function trackSteps(r: Tracked): TrackStep[] {
  const last = (type: string) => [...r.history].reverse().find((h) => h.type === type)?.at ?? null;
  const sent: TrackStep = { key: "brTrackSent", state: "done", at: r.sentAt };
  if (r.stage === "request")
    return [
      sent,
      { key: "brTrackChecking", state: "now", ...(r.openedAt ? { seenAt: r.openedAt } : { hint: "brNotSeen" }) },
      { key: "brTrackHeld", state: "next", hint: "brTrackHeldHint" },
      { key: "brTrackReadyThen", state: "next", hint: "brTrackCodeHint" },
    ];
  const collected = r.status === "collected";
  if (r.stage === "reservation" || collected) {
    const ready = collected || r.status === "ready";
    return [
      sent,
      { key: "brTrackHeldBy", state: "done", at: last("held") },
      { key: "brReady", ...(ready ? { state: "done", at: last("ready") } : { state: "next", hint: "brTrackReadyHint" }) },
      { key: "brCollected", ...(collected ? { state: "done", at: r.closedAt } : { state: "next", hint: "brTrackCollectedHint" }) },
    ];
  }
  const held = last("held");
  return [
    sent,
    ...(r.openedAt ? [{ key: "brStepOpened", state: "done" as const, at: r.openedAt }] : []),
    ...(held ? [{ key: "brTrackHeldBy", state: "done" as const, at: held }] : []),
    { key: REQUEST_STEP_KEY[r.history[r.history.length - 1]?.type] ?? statusPill("mine", r.status).labelKey, state: "now", at: r.closedAt },
  ];
}
