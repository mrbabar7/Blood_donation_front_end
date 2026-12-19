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

export type NotificationTap = {
  payload: RoutingPayload;
  source: "push" | "cold-start" | "inbox";
};

let pending: NotificationTap[] = [];
const listeners = new Set<() => void>();
const recentlySeen = new Map<string, number>();
const DUPLICATE_WINDOW_MS = 8000;
const LAST_HANDLED_KEY = "last_handled_notification_id";

export function enqueueNotificationTap(
  raw: any,
  source: NotificationTap["source"],
): boolean {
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
    pending.push({ payload, source });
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

export const takeNextNotificationTap = (): NotificationTap | undefined =>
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
