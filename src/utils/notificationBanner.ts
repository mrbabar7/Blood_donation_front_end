// What the in-app notification banner shows and when (no React here, so it is unit tested).
// The server says how important an event is for this person (`priority`) and which
// notification setting covers it (`pushCategory`):
//   high    shown, stays longest, and waits its turn when another banner is up
//   normal  shown briefly, only while nothing else is waiting
//   quiet   inbox only. An event without a priority (older server) counts as quiet
import { parseCardNotificationPayload } from "./notificationRouting";

export type BannerEvent = {
  _id: string;
  title?: string;
  message: string;
  link?: string;
  isRead?: boolean;
  createdAt?: string;
  priority?: string;
  pushCategory?: string;
  data?: { [key: string]: any };
};

export type BannerAction = "view" | "respond" | "donor" | "find";

export type BannerNotice = {
  id: string;
  /** The request it is about; a newer event of the same request replaces an older one. */
  subject: string;
  high: boolean;
  title: string;
  message: string;
  party: string;
  role: "donor" | "seeker" | null;
  action: BannerAction;
  /** Opened directly when the event is not about one request. */
  link: string;
  event: BannerEvent;
  at: number;
};

type Prefs = { newRequests?: boolean; statusChanges?: boolean; eligibilityReminders?: boolean } | null | undefined;

export const NOTICE_MS = { high: 8000, normal: 4500 };
/** A notice that waited longer than this is no longer news. The inbox still has it. */
export const NOTICE_WAIT_MS = 20000;
const WAITING_LIMIT = 3;

const PREF = { requests: "newRequests", status: "statusChanges", eligibility: "eligibilityReminders" } as const;

/** The same switches the server uses to hold back a push. */
export function prefsAllow(event: BannerEvent, prefs: Prefs): boolean {
  const key = PREF[event.pushCategory as keyof typeof PREF];
  return !key || prefs?.[key] !== false;
}

// The person has something to answer or decide
const RESPOND = new Set([
  "request_received", "pending_decision", "appt_pending_decision", "a2_opened", "checkin", "checkin_second", "remind_seeker",
  "release_prompt", "failure_reported", "needs_attention", "campaign_decision", "campaign_checkin", "campaign_checkin_second",
]);

export function subjectOf(event: BannerEvent): string {
  const card = parseCardNotificationPayload(event.data);
  if (card) return card.campaignId ? `campaign:${card.campaignId}` : `card:${card.cardId}`;
  return `${event.data?.type ?? event.data?.event ?? "note"}:${event.link ?? event.data?.link ?? event._id}`;
}

export function toNotice(event: BannerEvent, now: number): BannerNotice | null {
  if (!event?._id || event.isRead || !event.message) return null;
  if (event.priority !== "high" && event.priority !== "normal") return null;
  const card = parseCardNotificationPayload(event.data);
  const link = String(event.link || event.data?.link || "");
  if (!card && !link) return null; // nothing to open
  const role = event.data?.role;
  return {
    id: String(event._id),
    subject: subjectOf(event),
    high: event.priority === "high",
    title: event.title || event.message,
    message: event.title ? event.message : "",
    party: String(event.data?.party ?? ""),
    role: role === "donor" || role === "seeker" ? role : null,
    action: card ? (RESPOND.has(event.data?.event) ? "respond" : "view") : event.data?.type === "donor_available" ? "donor" : "find",
    link: card ? "" : link,
    event,
    at: now,
  };
}

/** The screen that already shows this request is open, so a banner would only repeat it. */
export function isOnScreen(notice: BannerNotice, pathname: string): boolean {
  const [kind, id] = notice.subject.split(":");
  const requestId = String(notice.event.data?.requestId ?? "");
  if (kind === "card" && pathname === `/lifecycle/card/${id}`) return true;
  if (kind === "campaign" && pathname === `/lifecycle/campaign/${id}`) return true;
  if (requestId && pathname === `/lifecycle/appointment/${requestId}`) return true;
  return !!notice.link && pathname === notice.link.split("?")[0];
}

/** Adds one arrival to what is waiting. One entry per request; high ones go first. */
export function addWaiting(waiting: BannerNotice[], notice: BannerNotice): BannerNotice[] {
  const rest = waiting.filter((w) => w.id !== notice.id && w.subject !== notice.subject);
  const high = [...rest.filter((w) => w.high), ...(notice.high ? [notice] : [])].slice(-WAITING_LIMIT);
  if (high.length) return high;
  return [notice];
}

export const dropSubject = (waiting: BannerNotice[], subject: string) => waiting.filter((w) => w.subject !== subject);
export const dropRead = (waiting: BannerNotice[], ids: readonly string[]) => waiting.filter((w) => !ids.includes(w.id));

/** The next one to show and what stays waiting; anything too old is left to the inbox. */
export function takeNext(waiting: BannerNotice[], now: number): { next: BannerNotice | null; rest: BannerNotice[] } {
  const fresh = waiting.filter((w) => now - w.at <= NOTICE_WAIT_MS);
  return { next: fresh[0] ?? null, rest: fresh.slice(1) };
}
