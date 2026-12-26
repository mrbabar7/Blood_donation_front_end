import AsyncStorage from "@react-native-async-storage/async-storage";

export type NotificationRole = "donor" | "seeker";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

const str = (v: any): string =>
  typeof v === "string" ? v : v == null ? "" : String(v);

export type RouteTarget = { pathname: string; params: Record<string, string> };

/** The Requests tab. `n` makes the screen open again when it is already showing. */
export const requestsListTarget = (): RouteTarget => ({ pathname: "/(tabs)/requests", params: { n: String(Date.now()) } });

export type TapSource = "push" | "cold-start" | "inbox" | "banner";

// --- Blood bank reservations -----------------------------------------------------
// Reservations are not donation requests: they are listed on the seeker's Requests tab.
export type ReservationNotificationTap = {
  kind: "reservation";
  notificationId?: string;
  source: TapSource;
};

export function parseReservationPayload(raw: any): { notificationId?: string } | null {
  if (!raw || typeof raw !== "object" || str(raw.type) !== "reservation_update") return null;
  const notificationId = str(raw.notificationId);
  return OBJECT_ID.test(notificationId) ? { notificationId } : {};
}

// --- Chat notifications --------------------------------------------------------
// Every chat entry point (foreground in-app banner, OS banner tap, background
// tap, cold-start tap, FCM-displayed tap) is normalised here and queued for
// <NotificationRouter/>, which waits for sign-in, the navigator and the end of
// the launch splash, re-checks access with the server, and only then opens
// the conversation.

export type ChatRoutingPayload = {
  /** The conversation ("r_<card>", "s_<id>" or "o_<id>"), or null for the chat list. */
  key: string | null;
  notificationId?: string;
};

export type ChatNotificationTap = {
  kind: "chat";
  chat: ChatRoutingPayload;
  source: TapSource;
};

// --- Request cards ---------------------------------------------------------------
// Push and In-App rows carry `{ engine: "v2", cardId }` and open the card itself; an
// ended card opens its history view on the same screen (Q-NOT-6, Q-NOT-7). The server
// decides which side the user is on.

// A Streak campaign notification (screen "Campaign") opens the campaign instead.
export type CardRoutingPayload = { cardId: string; notificationId?: string; campaignId?: string };

export type CardNotificationTap = {
  kind: "card";
  card: CardRoutingPayload;
  source: TapSource;
};

export type AnyNotificationTap = ReservationNotificationTap | ChatNotificationTap | CardNotificationTap;

export function parseCardNotificationPayload(raw: any): CardRoutingPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const params = parseParams(raw.params);
  const notificationId = str(raw.notificationId);
  const note = OBJECT_ID.test(notificationId) ? { notificationId } : {};
  if (str(raw.engine) !== "v2") return null;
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

const CHAT_KEY = /^[rso]_[a-f0-9]{24}$/;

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
 * Chat pushes and banners. New ones name the conversation (`key`). Those from before, which
 * may still be in the notification area, name the request card or the service conversation.
 */
export function parseChatNotificationPayload(raw: any): ChatRoutingPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const type = str(raw.type);
  const notificationId = str(raw.notificationId);
  const note = OBJECT_ID.test(notificationId) ? { notificationId } : {};
  if (type === "chat_list") return { key: null };
  if (!["chat_v2", "chat", "chat_message", "service_chat"].includes(type)) return null;
  if (CHAT_KEY.test(str(raw.key))) return { key: str(raw.key), ...note };
  if (type === "service_chat") {
    const m = str(raw.link).match(/^\/conversation\/([a-f0-9]{24})(\?as=org)?$/);
    return m ? { key: `${m[2] ? "o" : "s"}_${m[1]}`, ...note } : null;
  }
  const requestId = str(raw.requestId || raw.chatRoomId || parseParams(raw.params).requestId).toLowerCase();
  return OBJECT_ID.test(requestId) ? { key: `r_${requestId}`, ...note } : null;
}

export type ChatAccessOutcome = "open" | "unavailable" | "error";

/** What the live access check (GET /chats/:key) means for navigation. */
export function chatAccessOutcome(result: { status?: number } | null): ChatAccessOutcome {
  if (!result) return "error";
  const status = result.status ?? 0;
  if (status >= 200 && status < 300) return "open";
  if (status === 403 || status === 404) return "unavailable";
  return "error";
}

export const chatTarget = (key: string): RouteTarget =>
  key[0] === "r"
    ? { pathname: "/chat/[requestId]", params: { requestId: key.slice(2) } }
    : { pathname: "/conversation/[id]", params: { id: key.slice(2), ...(key[0] === "o" ? { as: "org" } : {}) } };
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
  const key = chat.notificationId || `chat:${chat.key}`;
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
  if (enqueueCardTap(raw, source)) return true;
  const reservation = parseReservationPayload(raw);
  if (!reservation) return false;

  const { notificationId } = reservation;
  const key = notificationId || "reservation_update";
  const now = Date.now();
  const last = recentlySeen.get(key);
  if (last !== undefined && now - last < DUPLICATE_WINDOW_MS) return true;
  recentlySeen.set(key, now);

  const push = () => {
    pending.push({ kind: "reservation", notificationId, source });
    listeners.forEach((l) => l());
  };

  if (source === "cold-start" && notificationId) {
    AsyncStorage.getItem(LAST_HANDLED_KEY)
      .then((handled) => {
        if (handled !== notificationId) push();
      })
      .catch(push);
  } else {
    push();
  }
  return true;
}

export const takeNextNotificationTap = (): AnyNotificationTap | undefined =>
  pending.shift();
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
