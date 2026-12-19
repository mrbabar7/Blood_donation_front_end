// Request status -> compact badge (concise label, semantic tone, icon) + the full explanation
// shown when the badge is tapped. Presentation only: the backend status string is never changed,
// renamed or re-mapped; the map is keyed by the server's exact values (see
// salam_back/services/donationLifecycle/constants.js and models/formModel.js).
//
// Exhaustive by construction: `Record<RequestStatus, ...>` fails to compile if a status is added to
// the RequestStatus union without a badge, and tests/requestStatusBadge.test.ts checks the map
// against every status and both languages. Anything the app does not know (a status added by a
// newer server) gets the neutral UNKNOWN badge instead of a wrong or blank one.
import type { TranslationKey } from "../i18n/translations";
import type { MaterialSymbolName } from "../theme/materialSymbolPaths";
import { ACTIVE_STATUSES, CLOSED_STATUSES } from "./requestLifecycle";
import type { BadgeTone, RequestStatus } from "./requestLifecycle";

export type StatusBadgeSpec = {
  /** Concise label that always fits a badge ("Locked", not "Locked by Seeker"). */
  label: TranslationKey;
  /** Full explanation for the seeker / donor, shown in the badge's info modal. */
  seekerInfo: TranslationKey;
  donorInfo: TranslationKey;
  tone: BadgeTone;
  icon: MaterialSymbolName;
};

export const STATUS_BADGE_SPEC: Record<RequestStatus, StatusBadgeSpec> = {
  pending: { label: "rsLabelPending", seekerInfo: "rsInfoPendingSeeker", donorInfo: "rsInfoPendingDonor", tone: "warning", icon: "hourglass" },
  accepted: { label: "rsLabelAccepted", seekerInfo: "rsInfoAcceptedSeeker", donorInfo: "rsInfoAcceptedDonor", tone: "success", icon: "checkCircle" },
  locked: { label: "rsLabelLocked", seekerInfo: "rsInfoLockedSeeker", donorInfo: "rsInfoLockedDonor", tone: "info", icon: "lock" },
  on_hold: { label: "rsLabelOnHold", seekerInfo: "rsInfoOnHoldSeeker", donorInfo: "rsInfoOnHoldDonor", tone: "warning", icon: "timer" },
  donation_started: { label: "rsLabelStarted", seekerInfo: "rsInfoStartedSeeker", donorInfo: "rsInfoStartedDonor", tone: "info", icon: "volunteerActivism" },
  seeker_not_yet: { label: "rsLabelNotYet", seekerInfo: "rsInfoNotYetSeeker", donorInfo: "rsInfoNotYetDonor", tone: "warning", icon: "help" },
  donation_agreed: { label: "rsLabelInProgress", seekerInfo: "rsInfoInProgressSeeker", donorInfo: "rsInfoInProgressDonor", tone: "success", icon: "verified" },
  completed: { label: "rsLabelCompleted", seekerInfo: "rsInfoCompletedSeeker", donorInfo: "rsInfoCompletedDonor", tone: "success", icon: "taskAlt" },
  rejected: { label: "rsLabelDeclined", seekerInfo: "rsInfoDeclinedSeeker", donorInfo: "rsInfoDeclinedDonor", tone: "danger", icon: "cancel" },
  expired: { label: "rsLabelExpired", seekerInfo: "rsInfoExpiredSeeker", donorInfo: "rsInfoExpiredDonor", tone: "neutral", icon: "schedule" },
  released: { label: "rsLabelReleased", seekerInfo: "rsInfoReleasedSeeker", donorInfo: "rsInfoReleasedDonor", tone: "neutral", icon: "history" },
  auto_released: { label: "rsLabelAutoReleased", seekerInfo: "rsInfoAutoReleasedSeeker", donorInfo: "rsInfoAutoReleasedDonor", tone: "neutral", icon: "swapHoriz" },
  donor_unable: { label: "rsLabelUnavailable", seekerInfo: "rsInfoUnavailableSeeker", donorInfo: "rsInfoUnavailableDonor", tone: "neutral", icon: "block" },
  reported: { label: "rsLabelReported", seekerInfo: "rsInfoReportedSeeker", donorInfo: "rsInfoReportedDonor", tone: "danger", icon: "warning" },
  cancelled_by_seeker: { label: "rsLabelCancelled", seekerInfo: "rsInfoCancelledSeeker", donorInfo: "rsInfoCancelledDonor", tone: "neutral", icon: "cancel" },
};

/** Shown for any status this app version does not know. Neutral on purpose. */
export const UNKNOWN_STATUS_BADGE: StatusBadgeSpec = {
  label: "rsLabelUnknown",
  seekerInfo: "rsInfoUnknown",
  donorInfo: "rsInfoUnknown",
  tone: "neutral",
  icon: "info",
};

/** Every status the app knows, in lifecycle order (active first, then closed). */
export const ALL_REQUEST_STATUSES: readonly RequestStatus[] = [...ACTIVE_STATUSES, ...CLOSED_STATUSES];

const isKnown = (s: unknown): s is RequestStatus =>
  typeof s === "string" && Object.prototype.hasOwnProperty.call(STATUS_BADGE_SPEC, s);

/** Badge for a backend status; a missing / unrecognised value gets the neutral fallback. */
export function statusBadgeSpec(status?: string | null): StatusBadgeSpec & { known: boolean } {
  return isKnown(status) ? { ...STATUS_BADGE_SPEC[status], known: true } : { ...UNKNOWN_STATUS_BADGE, known: false };
}

export const statusInfoKey = (spec: StatusBadgeSpec, role: "seeker" | "donor"): TranslationKey =>
  role === "seeker" ? spec.seekerInfo : spec.donorInfo;
