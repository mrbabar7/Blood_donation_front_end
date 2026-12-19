// Donation request lifecycle, as the APP sees it.
//
// The backend owns the state machine (services/donationLifecycle). The app only RENDERS
// `request.status` and offers the actions the server will accept for that status; it never
// invents a status of its own. Keep the groups below in sync with the server's
// services/donationLifecycle/constants.js.
import type { TranslationKey } from "../i18n/translations";

export type RequestStatus =
  | "pending" // Notified
  | "accepted"
  | "locked" // Locked by Seeker
  | "on_hold" // donor busy with another seeker's donation
  | "donation_started" // donor pressed Donation Started; seeker must agree (waiting_for_seeker_agreement)
  | "seeker_not_yet" // seeker answered "Not Yet": donor may message / remind, never re-start
  | "donation_agreed" // seeker agreed; I have donated / Mark Complete
  | "completed"
  | "rejected"
  | "expired"
  | "released" // Released by Seeker
  | "auto_released" // donor donated to another seeker
  | "donor_unable" // donor: "I can't donate at this time"
  | "reported" // seeker allegation
  | "cancelled_by_seeker"; // legacy

/** A seeker can't notify the donor again while a request in one of these is open. */
export const ACTIVE_STATUSES: readonly RequestStatus[] = [
  "pending",
  "accepted",
  "locked",
  "on_hold",
  "donation_started",
  "seeker_not_yet",
  "donation_agreed",
];

/** The donor said yes: contact details are visible and the existing chat is open. */
export const ACCEPTED_FAMILY: readonly RequestStatus[] = [
  "accepted",
  "locked",
  "on_hold",
  "donation_started",
  "seeker_not_yet",
  "donation_agreed",
];

/** Closed: left the active flow; the seeker is back to Notify / Re-notify. */
export const CLOSED_STATUSES: readonly RequestStatus[] = [
  "completed",
  "rejected",
  "expired",
  "released",
  "auto_released",
  "donor_unable",
  "reported",
  "cancelled_by_seeker",
];

export const isActiveStatus = (s?: string | null): boolean => !!s && (ACTIVE_STATUSES as readonly string[]).includes(s);
export const isAcceptedFamily = (s?: string | null): boolean => !!s && (ACCEPTED_FAMILY as readonly string[]).includes(s);
export const isClosedStatus = (s?: string | null): boolean => !!s && (CLOSED_STATUSES as readonly string[]).includes(s);

/** Closed requests after which the Home card shows "Re-notify" instead of "Notify". */
const RENOTIFY_LABEL_STATUSES: readonly string[] = ["expired", "released", "auto_released", "donor_unable", "reported"];
export const needsRenotifyLabel = (s?: string | null): boolean => !!s && RENOTIFY_LABEL_STATUSES.includes(s);

export type BadgeTone = "info" | "success" | "warning" | "danger" | "neutral";

export const STATUS_BADGE: Record<RequestStatus, { label: TranslationKey; tone: BadgeTone }> = {
  pending: { label: "lcStPending", tone: "warning" },
  accepted: { label: "lcStAccepted", tone: "success" },
  locked: { label: "lcStLocked", tone: "info" },
  on_hold: { label: "lcStOnHold", tone: "warning" },
  donation_started: { label: "lcStDonationStarted", tone: "info" },
  seeker_not_yet: { label: "lcStSeekerNotYet", tone: "warning" },
  donation_agreed: { label: "lcStDonationAgreed", tone: "success" },
  completed: { label: "lcStCompleted", tone: "success" },
  rejected: { label: "lcStRejected", tone: "danger" },
  expired: { label: "lcStExpired", tone: "neutral" },
  released: { label: "lcStReleased", tone: "neutral" },
  auto_released: { label: "lcStAutoReleased", tone: "neutral" },
  donor_unable: { label: "lcStDonorUnable", tone: "neutral" },
  reported: { label: "lcStReported", tone: "danger" },
  cancelled_by_seeker: { label: "lcStRejected", tone: "neutral" },
};

export const badgeFor = (status?: string | null) =>
  STATUS_BADGE[(status as RequestStatus) ?? "pending"] ?? STATUS_BADGE.pending;

/** Seeker Request tab: Active vs History. */
export const seekerTabFor = (s?: string | null): "active" | "history" => (isActiveStatus(s) ? "active" : "history");

/** Donor Requests tab: waiting for me / in progress / history. */
export const donorTabFor = (s?: string | null): "waiting" | "accepted" | "history" =>
  s === "pending" ? "waiting" : isAcceptedFamily(s) ? "accepted" : "history";

// ---- what the seeker / donor may do for a given status (UI gating only; the server decides) ----
export const seekerActionsFor = (s?: string | null) => ({
  message: isAcceptedFamily(s),
  lock: s === "accepted",
  release: s === "accepted" || s === "locked" || s === "on_hold",
  agree: s === "donation_started" || s === "seeker_not_yet",
  notYet: s === "donation_started" || s === "seeker_not_yet",
  report: s === "locked" || s === "donation_started" || s === "seeker_not_yet" || s === "donation_agreed",
  markComplete: s === "donation_agreed", // only after "Yes, Agree"
});

export const donorActionsFor = (s?: string | null, donorMarkedDonatedAt?: string | null) => ({
  message: isAcceptedFamily(s),
  startDonation: s === "locked",
  // hidden until the seeker agreed to proceed
  iHaveDonated: s === "donation_agreed" && !donorMarkedDonatedAt,
  // Hidden the moment Donation Started succeeds (donation_started) and while the seeker's
  // answer is "Not Yet" (seeker_not_yet): from then on the donor waits for the seeker.
  cannotDonate: (s === "locked" || s === "on_hold" || s === "donation_agreed") && !donorMarkedDonatedAt,
  // "Send Reminder to Seeker" (server enforces the cooldown) only while the seeker said Not Yet.
  nudgeSeeker: s === "seeker_not_yet",
});

/** Product rules mirrored from the server (services/donationLifecycle/constants.js). */
export const NUDGE_COOLDOWN_MS = 10 * 60 * 1000;
export const ESCALATE_AFTER_NOT_YET = 2;

/**
 * Seconds left of the reminder cooldown, measured against the SERVER's clock:
 * `serverOffsetMs` = serverTime - deviceTime at the last fetch, so a wrong device clock can't
 * unlock (or lock) the button. The server stays authoritative either way (HTTP 429).
 */
export function nudgeRemainingSec(
  lastNudgeAt: string | Date | null | undefined,
  serverOffsetMs = 0,
  deviceNowMs: number = Date.now(),
): number {
  if (!lastNudgeAt) return 0;
  const last = lastNudgeAt instanceof Date ? lastNudgeAt.getTime() : Date.parse(lastNudgeAt);
  if (!Number.isFinite(last)) return 0;
  const left = last + NUDGE_COOLDOWN_MS - (deviceNowMs + serverOffsetMs);
  return Math.max(0, Math.min(Math.ceil(left / 1000), Math.ceil(NUDGE_COOLDOWN_MS / 1000)));
}

/** 9:05 style countdown. */
export function formatCountdown(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Second (or later) "Not Yet": the donor gets escalation guidance. */
export const needsEscalation = (s?: string | null, notYetCount?: number | null): boolean =>
  s === "seeker_not_yet" && Number(notYetCount || 0) >= ESCALATE_AFTER_NOT_YET;

/**
 * Exact deadline in the app's locale convention (en-US / ur-PK), e.g.
 * "Oct 20, 2026, 12:00 AM". Never a countdown.
 */
export function formatExactDateTime(iso: string | Date | null | undefined, language: string): string {
  if (!iso) return "";
  const d = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(language === "ur" ? "ur-PK" : "en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Backend error -> a stable code the UI can react to (stale request, busy donor, ...). */
export function lifecycleErrorCode(err: any): string | undefined {
  return err?.response?.data?.code;
}

/** Codes meaning "the row changed under you": the UI refreshes instead of just erroring. */
export const STALE_CODES = new Set(["INVALID_STATE", "NOT_FOUND", "REQUEST_EXPIRED", "REQUEST_CANCELLED", "NOT_AGREED"]);
