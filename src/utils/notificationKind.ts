// Which icon and tab a notification belongs to in the inbox. Request Lifecycle rows say
// what happened (`data.event`); other rows are recognised by where they point.
export type NotificationKind = "accepted" | "attention" | "request" | "emergency" | "eligibility" | "community" | "info";

type Row = { message: string; link?: string; data?: { link?: string; engine?: string; event?: string; type?: string } };

const GOOD = new Set([
  "accepted", "kept", "seeker_selected", "arrangement_confirmed", "donation_started", "completed", "active_again",
  "admin_outcome_completed", "campaign_fulfilled", "restriction_lifted", "send_limit_open",
]);
// The reader has something to answer or decide, or a deadline is near
const ATTENTION = new Set([
  "pending_decision", "appt_pending_decision", "a2_opened", "checkin", "checkin_second", "remind_seeker", "release_prompt",
  "failure_reported", "needs_attention", "restriction_applied", "campaign_decision", "campaign_checkin", "campaign_checkin_second", "unit_reopened",
]);
const ELIGIBLE = new Set(["eligible_again", "presumed_rest_lifted"]);

const REQUEST_PAGE = /^\/(requests|blood-request|lifecycle)\//;
const START_PAGE = /^\/\(tabs\)\/(home|profile)/;

export function notificationKind(n: Row): NotificationKind {
  const event = n.data?.event ?? "";
  if (n.data?.engine === "v2") {
    if (ELIGIBLE.has(event)) return "eligibility";
    if (GOOD.has(event)) return "accepted";
    return ATTENTION.has(event) || event.startsWith("rem_") ? "attention" : "request";
  }
  if (n.data?.type === "donor_available") return "accepted";
  const link = `${n.link ?? n.data?.link ?? ""}`.toLowerCase();
  const text = `${link} ${n.message.toLowerCase()}`;
  // Only a blood request can be answered with "I can help". Messages about the account also
  // mention emergencies ("People who urgently need blood can now find you").
  if (/emergency|urgent/.test(text) && REQUEST_PAGE.test(link)) return "emergency";
  if (/heroes/.test(text)) return "community";
  if (/donor-card|eligible|eligib/.test(text)) return "eligibility";
  if (START_PAGE.test(link)) return "info";
  if (/request|accept|chat|complete/.test(text)) return "accepted";
  return "info";
}

/** The "Requests" tab of the inbox; the other tab is Community. */
export const isRequestKind = (k: NotificationKind) => k === "accepted" || k === "attention" || k === "request" || k === "emergency";
