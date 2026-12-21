import AsyncStorage from "@react-native-async-storage/async-storage";
import { donorTabFor, seekerTabFor } from "./requestLifecycle";

export type NotificationRole = "donor" | "seeker";
export type NotificationRequestType = "direct" | "reservation";

export type NotificationType =
  | "request_received"
  | "request_reminder"
  | "request_cancelled"
  | "request_accepted"
  | "request_rejected"
  | "request_expired"
  | "donor_locked"
  | "donor_released"
  | "donation_started"
  | "donation_agreed"
  | "donation_not_agreed"
  | "donor_nudge"
  | "donation_on_hold"
  | "donor_available_again"
  | "donor_auto_released"
  | "donor_unable"
  | "donor_reported"
  | "request_renotified"
  | "donation_marked"
  | "donation_reminder"
  | "donation_completed"
  | "chat_history_deleted"
  | "reservation_update";

export type RoutingPayload = {
  type: NotificationType;
  role: NotificationRole;
  requestId: string;
  requestType: NotificationRequestType;
  notificationId?: string;
};

export const NOTIFICATION_ROUTE_MAP: Record<
  NotificationType,
  { roles: NotificationRole[]; target: "requestsList" }
> = {
  request_received: { roles: ["donor"], target: "requestsList" },
  request_reminder: { roles: ["donor"], target: "requestsList" },
  request_cancelled: { roles: ["donor"], target: "requestsList" },
  donation_completed: { roles: ["donor"], target: "requestsList" },
  request_accepted: { roles: ["seeker"], target: "requestsList" },
  request_rejected: { roles: ["seeker"], target: "requestsList" },
  request_expired: { roles: ["seeker"], target: "requestsList" },
  donation_marked: { roles: ["seeker"], target: "requestsList" },
  donation_reminder: { roles: ["seeker"], target: "requestsList" },
  chat_history_deleted: { roles: ["donor", "seeker"], target: "requestsList" },
  reservation_update: { roles: ["seeker"], target: "requestsList" },
  // donation lifecycle
  donor_locked: { roles: ["donor"], target: "requestsList" },
  donor_released: { roles: ["donor"], target: "requestsList" },
  donation_started: { roles: ["seeker"], target: "requestsList" },
  donation_agreed: { roles: ["donor"], target: "requestsList" },
  donation_not_agreed: { roles: ["donor"], target: "requestsList" },
  // donor reminder: opens the seeker's Requests tab on the exact card (Yes, Agree / Not Yet / Message)
  donor_nudge: { roles: ["seeker"], target: "requestsList" },
  donation_on_hold: { roles: ["seeker"], target: "requestsList" },
  donor_available_again: { roles: ["seeker"], target: "requestsList" },
  donor_auto_released: { roles: ["seeker"], target: "requestsList" },
  donor_unable: { roles: ["seeker"], target: "requestsList" },
  donor_reported: { roles: ["donor"], target: "requestsList" },
  request_renotified: { roles: ["donor"], target: "requestsList" },
};

const OBJECT_ID = /^[a-f0-9]{24}$/i;

const str = (v: any): string =>
  typeof v === "string" ? v : v == null ? "" : String(v);

/** Validates raw push / inbox `data`. Returns null when it isn't a request notification we can route. */
export function parseNotificationPayload(raw: any): RoutingPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const type = str(raw.type) as NotificationType;
  const role = str(raw.role) as NotificationRole;
  const requestType = str(raw.requestType) as NotificationRequestType;
  const requestId = str(raw.requestId);
  const notificationId = str(raw.notificationId);

  const entry = NOTIFICATION_ROUTE_MAP[type];
  if (!entry) return null;
  if (!entry.roles.includes(role)) return null;
  if (requestType !== "direct" && requestType !== "reservation") return null;
  if (!OBJECT_ID.test(requestId)) return null;
  if (notificationId && !OBJECT_ID.test(notificationId)) return null;

  return {
    type,
    role,
    requestType,
    requestId,
    ...(notificationId ? { notificationId } : {}),
  };
}

// --- Authoritative request context (from the API) -> where to open -----------

export type RequestContext = {
  requestId: string;
  role: NotificationRole;
  requestType: "direct";
  status: string;
};

export type RouteTarget = { pathname: string; params: Record<string, string> };

/** Requests tab for a role, optionally focusing one item. `n` forces a re-run when the same item is opened twice. */
export function requestsListTarget(
  role: NotificationRole,
  focus?: string,
  status?: string,
): RouteTarget {
  const params: Record<string, string> = { n: String(Date.now()) };
  if (focus) params.focus = focus;
  // Open the tab the request is in NOW (Locked / On Hold / Donation Started are "in progress").
  if (status)
    params.tab = role === "donor" ? donorTabFor(status) : seekerTabFor(status);
  return { pathname: "/(tabs)/requests", params };
}

/** Maps a validated payload + the API's authoritative context to a screen. */
export function resolveRouteTarget(
  payload: RoutingPayload,
  ctx: RequestContext | null,
): RouteTarget {
  const role = ctx?.role ?? payload.role;
  if (!ctx) return requestsListTarget(role);
  return requestsListTarget(role, ctx.requestId, ctx.status);
}

export type TapSource = "push" | "cold-start" | "inbox" | "banner";

export type NotificationTap = {
  kind?: "request";
  payload: RoutingPayload;
  source: TapSource;
};

// --- Chat notifications --------------------------------------------------------
// Every chat entry point (foreground in-app banner, OS banner tap, background
// tap, cold-start tap, FCM-displayed tap) is normalised here and queued for
// <NotificationRouter/>, which waits for sign-in, the navigator and the end of
// the launch splash, re-checks access with the server, and only then opens
// the conversation.

export type ChatRoutingPayload = {
  requestId: string;
  peerUserId?: string;
  notificationId?: string;
};

export type ChatNotificationTap = {
  kind: "chat";
  chat: ChatRoutingPayload;
  source: TapSource;
};

// --- New Request Lifecycle cards (engine "v2") --------------------------------
// Push and In-App rows of the new engine carry `{ engine: "v2", cardId }` and
// open the card itself; an ended card opens its history view on the same
// screen (Q-NOT-6, Q-NOT-7). The server decides which side the user is on.

// A Streak campaign notification (screen "Campaign") opens the campaign instead.
export type CardRoutingPayload = { cardId: string; notificationId?: string; campaignId?: string };

export type CardNotificationTap = {
  kind: "card";
  card: CardRoutingPayload;
  source: TapSource;
};

export type AnyNotificationTap = NotificationTap | ChatNotificationTap | CardNotificationTap;

export function parseCardNotificationPayload(raw: any): CardRoutingPayload | null {
  if (!raw || typeof raw !== "object") return null;
  if (str(raw.engine) !== "v2") return null;
  const params = parseParams(raw.params);
  const notificationId = str(raw.notificationId);
  const note = OBJECT_ID.test(notificationId) ? { notificationId } : {};
  if (str(raw.screen) === "Campaign") {
    const campaignId = str(raw.requestId || params.requestId);
    if (!OBJECT_ID.test(campaignId)) return null;
    return { cardId: "", campaignId, ...note };
  }
  const cardId = str(raw.cardId || params.cardId);
  if (!OBJECT_ID.test(cardId)) return null;
  return { cardId, ...note };
}

export const cardTarget = (cardId: string, campaignId?: string): RouteTarget =>
  campaignId
    ? { pathname: "/lifecycle/campaign/[requestId]", params: { requestId: campaignId } }
    : { pathname: "/lifecycle/card/[cardId]", params: { cardId } };

const CHAT_TYPES = new Set(["chat", "chat_message"]);

const parseParams = (raw: any): Record<string, any> => {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  if (typeof raw === "string") {
    try {
      const v = JSON.parse(raw);
      return v && typeof v === "object" ? v : {};
    } catch {
      return {};
    }
  }
  return {};
};

/**
 * Chat push / banner payloads. Accepts the current server shape
 * `{ type: "chat", chatRoomId, senderId, link, params }` and the additive v2
 * shape `{ type: "chat_message", requestId, peerUserId }`.
 */
export function parseChatNotificationPayload(raw: any): ChatRoutingPayload | null {
  if (!raw || typeof raw !== "object") return null;
  if (!CHAT_TYPES.has(str(raw.type))) return null;
  const params = parseParams(raw.params);
  const requestId = str(raw.requestId || raw.chatRoomId || params.requestId);
  if (!OBJECT_ID.test(requestId)) return null;
  const peer = str(raw.peerUserId || raw.senderId);
  const notificationId = str(raw.notificationId);
  return {
    requestId,
    ...(OBJECT_ID.test(peer) ? { peerUserId: peer } : {}),
    ...(OBJECT_ID.test(notificationId) ? { notificationId } : {}),
  };
}

export type ChatAccessOutcome = "open" | "unavailable" | "error";

/** What the live access check (GET /chat/:requestId/messages) means for navigation. */
export function chatAccessOutcome(result: { status?: number } | null): ChatAccessOutcome {
  if (!result) return "error";
  const status = result.status ?? 0;
  if (status >= 200 && status < 300) return "open";
  if (status === 403 || status === 404) return "unavailable";
  return "error";
}

export const chatTarget = (requestId: string): RouteTarget => ({
  pathname: "/chat/[requestId]",
  params: { requestId },
});
export const chatsListTarget = (): RouteTarget => ({ pathname: "/(tabs)/chats", params: {} });

/**
 * The launch splash (app/index.tsx) replaces the whole stack once its
 * animation ends. Nothing may navigate before that, or the destination is
 * thrown away. The splash route is "/".
 */
export const isLaunchSettled = (pathname: string | null | undefined) =>
  !!pathname && pathname !== "/";

let pending: AnyNotificationTap[] = [];
const listeners = new Set<() => void>();
const recentlySeen = new Map<string, number>();
const DUPLICATE_WINDOW_MS = 8000;
const LAST_HANDLED_KEY = "last_handled_notification_id";

export function enqueueChatTap(raw: any, source: TapSource): boolean {
  const chat = parseChatNotificationPayload(raw);
  if (!chat) return false;
  const key = chat.notificationId || `chat:${chat.requestId}`;
  const now = Date.now();
  const last = recentlySeen.get(key);
  // The same tap can reach us twice (listener + cold-start, expo + FCM).
  if (last !== undefined && now - last < DUPLICATE_WINDOW_MS && source !== "banner") return true;
  recentlySeen.set(key, now);
  pending.push({ kind: "chat", chat, source });
  listeners.forEach((l) => l());
  return true;
}

export function enqueueCardTap(raw: any, source: TapSource): boolean {
  const card = parseCardNotificationPayload(raw);
  if (!card) return false;
  const key = card.notificationId || `card:${card.cardId || card.campaignId}:${str(raw?.event)}`;
  const now = Date.now();
  const last = recentlySeen.get(key);
  if (last !== undefined && now - last < DUPLICATE_WINDOW_MS) return true;
  recentlySeen.set(key, now);
  pending.push({ kind: "card", card, source });
  listeners.forEach((l) => l());
  return true;
}

export function enqueueNotificationTap(
  raw: any,
  source: TapSource,
): boolean {
  // New-engine cards first: their payloads never carry the legacy routing fields.
  if (enqueueCardTap(raw, source)) return true;
  const payload = parseNotificationPayload(raw);
  if (!payload) return false;

  const key =
    payload.notificationId ||
    `${payload.type}:${payload.requestId}:${payload.role}`;
  const now = Date.now();
  const last = recentlySeen.get(key);
  if (last !== undefined && now - last < DUPLICATE_WINDOW_MS) return true;
  recentlySeen.set(key, now);

  const push = () => {
    pending.push({ kind: "request", payload, source });
    listeners.forEach((l) => l());
  };

  if (source === "cold-start" && payload.notificationId) {
    AsyncStorage.getItem(LAST_HANDLED_KEY)
      .then((handled) => {
        if (handled !== payload.notificationId) push();
      })
      .catch(push);
  } else {
    push();
  }
  return true;
}

export const takeNextNotificationTap = (): AnyNotificationTap | undefined =>
  pending.shift();
export const hasPendingNotificationTaps = () => pending.length > 0;
export const clearPendingNotificationTaps = () => {
  pending = [];
};
export const subscribeNotificationTaps = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const rememberHandledNotification = (id?: string) => {
  if (id) AsyncStorage.setItem(LAST_HANDLED_KEY, id).catch(() => {});
};
