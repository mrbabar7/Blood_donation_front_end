// Pure helpers for service conversations: text keys, the staff inbox preview and the way
// to the request. Messages of every chat are in model.ts. The server decides what is allowed.
import type { ConversationKind, WriteBlock } from "../api/conversations";

/** A random id for one send, so a retry never stores the message twice. */
export function newClientId(rand: () => number = Math.random, now: number = Date.now()): string {
  let s = "";
  for (let i = 0; i < 16; i++) s += "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(rand() * 36)];
  return `m${now.toString(36)}-${s}`;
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
