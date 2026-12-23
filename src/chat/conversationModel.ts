// Pure helpers for service conversations (Professional Shared Chat): merging pages and
// live events without duplicates, the timeline with status lines from the request's
// own history, tick states, and text keys. The server decides what is allowed.
import type { ContextHistory, ConvMessage, ConversationKind, Side, WriteBlock } from "../api/conversations";

/** A random id for one send, so a retry never stores the message twice. */
export function newClientId(rand: () => number = Math.random, now: number = Date.now()): string {
  let s = "";
  for (let i = 0; i < 16; i++) s += "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(rand() * 36)];
  return `m${now.toString(36)}-${s}`;
}

/** A message shown while it is being sent, or after sending failed. */
export type LocalMessage = ConvMessage & { local?: "sending" | "failed"; localUri?: string };

const time = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : t;
};

/**
 * Newest first, one copy of each message. A server copy replaces the local one with the
 * same clientId (sent from this phone) and a newer copy replaces an older one (read
 * marks, withdrawal).
 */
export function mergeMessages(current: LocalMessage[], incoming: LocalMessage[]): LocalMessage[] {
  const byKey = new Map<string, LocalMessage>();
  const keyOf = (m: LocalMessage) => (m.clientId ? `c:${m.senderId}:${m.clientId}` : `i:${m.id}`);
  for (const m of [...current, ...incoming]) {
    const k = keyOf(m);
    const prev = byKey.get(k);
    if (!prev) byKey.set(k, m);
    else if (prev.local && !m.local) byKey.set(k, m);
    else if (!prev.local && m.local) continue;
    else byKey.set(k, { ...prev, ...m, readAt: m.readAt ?? prev.readAt, deliveredAt: m.deliveredAt ?? prev.deliveredAt });
  }
  return [...byKey.values()].sort((a, b) => time(b.createdAt) - time(a.createdAt) || (b.id < a.id ? -1 : 1));
}

/** Marks this side's messages read (or delivered) up to `at`, after a receipt event. */
export function applyReceipt(list: LocalMessage[], side: Side, kind: "read" | "delivered", at: string): LocalMessage[] {
  return list.map((m) => {
    if (m.side !== side || m.local) return m;
    if (time(m.createdAt) > time(at)) return m;
    if (kind === "read") return m.readAt ? m : { ...m, readAt: at, deliveredAt: m.deliveredAt ?? at };
    return m.deliveredAt ? m : { ...m, deliveredAt: at };
  });
}

export type TimelineItem =
  | { type: "message"; key: string; message: LocalMessage }
  | { type: "event"; key: string; status: string; at: string; by: string }
  | { type: "day"; key: string; day: string };

/** Pakistan-time day of an instant ("2026-12-22"). */
export function pkDayOf(iso: string): string {
  return new Date(time(iso) + 5 * 3600 * 1000).toISOString().slice(0, 10);
}

/**
 * Messages and the request's status changes in one list, newest first, with a day line
 * after the last item of each day (it shows above that day in an inverted list).
 * Status changes older than the oldest loaded message are left out while older
 * messages remain to be loaded, so they don't appear out of place.
 */
export function timeline(messages: LocalMessage[], history: ContextHistory[], { hasMore = false }: { hasMore?: boolean } = {}): TimelineItem[] {
  const oldest = messages.length ? time(messages[messages.length - 1].createdAt) : 0;
  const events = history.filter((h) => !hasMore || time(h.at) >= oldest).map((h, i) => ({ type: "event" as const, key: `e${i}-${h.status}-${h.at}`, status: h.status, at: h.at, by: h.by }));
  const items: { ms: number; item: TimelineItem }[] = [
    ...messages.map((m) => ({ ms: time(m.createdAt), item: { type: "message" as const, key: m.clientId ? `c${m.clientId}` : m.id, message: m } })),
    ...events.map((e) => ({ ms: time(e.at), item: e as TimelineItem })),
  ].sort((a, b) => b.ms - a.ms);
  const out: TimelineItem[] = [];
  for (let i = 0; i < items.length; i++) {
    out.push(items[i].item);
    const day = pkDayOf(new Date(items[i].ms).toISOString());
    const next = items[i + 1];
    if (!next || pkDayOf(new Date(next.ms).toISOString()) !== day) out.push({ type: "day", key: `d${day}`, day });
  }
  return out;
}

/** Tick state of one of my messages. */
export function tickState(m: LocalMessage): "sending" | "failed" | "sent" | "delivered" | "read" {
  if (m.local) return m.local;
  if (m.readAt) return "read";
  if (m.deliveredAt) return "delivered";
  return "sent";
}

/** Text key explaining why the composer is closed. */
export const writeBlockKey = (b: WriteBlock | string | null) => (b ? `convBlock_${["VIEW_ONLY", "ORGANIZATION_SUSPENDED", "CLOSED", "BLOCKED", "CHAT_MUTED", "CLOSED_BY_PLATFORM"].includes(b) ? b : "CLOSED"}` : null);

/** Text key of the sender's role ("Front desk", "Dispatcher", "Requester"...). */
export const senderRoleKey = (role: string) =>
  ({
    requester: "convRoleRequester",
    owner: "roleOwner",
    manager: "roleManager",
    inventory_officer: "roleInventoryOfficer",
    front_desk: "roleFrontDesk",
    dispatcher: "roleDispatcher",
    driver: "roleDriver",
    coordinator: "roleCoordinator",
    reception: "roleReception",
  } as Record<string, string>)[role] ?? "convRoleStaff";

/** Text key of what the conversation is about, for lists. */
export const kindKey = (k: ConversationKind | string) =>
  ({ bloodbank_reservation: "convKindReservation", ambulance_trip: "convKindTrip", hospital_request: "convKindHospital" } as Record<string, string>)[k] ?? "convKindReservation";

/** Inbox preview for the last message: its text, or a key for a photo or location. */
export function previewOf(last: { text: string; type: string; side: string } | null | undefined): { key: string | null; text: string } {
  if (!last || !last.type) return { key: "convNoMessages", text: "" };
  if (last.type === "image") return { key: "convPreviewPhoto", text: "" };
  if (last.type === "location") return { key: "convPreviewLocation", text: "" };
  return { key: null, text: last.text };
}

export const REPORT_REASONS = ["harassment", "spam", "scam", "inappropriate", "privacy", "other"] as const;
export const reportReasonKey = (r: string) => `convReport_${(REPORT_REASONS as readonly string[]).includes(r) ? r : "other"}`;

/** Which context screen to open from the conversation header. */
export function contextRoute(path: string): { pathname: string; params: Record<string, string> } | null {
  const [p, query = ""] = path.split("?");
  const params: Record<string, string> = {};
  for (const part of query.split("&").filter(Boolean)) {
    const [k, v = ""] = part.split("=");
    params[decodeURIComponent(k)] = decodeURIComponent(v);
  }
  const m = p.match(/^\/organization\/(reservations|dispatch|care-requests)\/([a-f0-9]{24})$/);
  if (m) return { pathname: `/organization/${m[1]}/[orgId]`, params: { orgId: m[2], ...params } };
  const t = p.match(/^\/(ambulance-trip|hospital-request)\/([a-f0-9]{24})$/);
  if (t) return { pathname: `/${t[1]}/[id]`, params: { id: t[2], ...params } };
  if (p === "/reservations") return { pathname: "/(tabs)/requests", params };
  return null;
}
