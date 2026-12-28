import type { UserRole, WorkspaceMode } from "../navigation/workspaceStore";
import type { RouteTarget, TapSource } from "./notificationRouting";

// Decides how a tapped notification opens: in which mode, and whether open screens would be
// closed for it. No navigation here, so every case can be tested (tests/notificationPlan).

/**
 * services: Other Services and its workspace. personal: Donor or Seeker, whichever is in use.
 * own: the person's own requests to a service and the chats about them; at home in every mode.
 * donor / seeker: only makes sense in that mode. any: the same in every mode.
 */
export type NotificationSide = "services" | "personal" | "own" | "donor" | "seeker" | "any";

const ANY_SIDE = ["/about", "/call-history", "/contact", "/heroes", "/help-center", "/language", "/legal/", "/reviews", "/team", "/privacy-data", "/notification-preferences", "/role-select"];

const OWN_SIDE = ["/blood-request/", "/ambulance-trip/", "/hospital-request/"];

const asRole = (v: unknown): UserRole => (v === "donor" || v === "seeker" ? v : null);

/** The side a server link belongs to. `role` is the server's own hint, when it sent one. */
export function linkSide(link: string, role?: unknown): NotificationSide {
  const [path, query = ""] = link.split("?");
  if (path === "/(tabs)/services" || path.startsWith("/organization/")) return "services";
  if (path.startsWith("/conversation/")) return /(^|&)as=org(&|$)/.test(query) ? "services" : "own";
  // Only the requester's list is ever sent as a plain link ("you can send again").
  if (path === "/(tabs)/requests") return asRole(role) ?? "seeker";
  if (OWN_SIDE.some((p) => path.startsWith(p))) return "own";
  if (ANY_SIDE.some((p) => (p.endsWith("/") ? path.startsWith(p) : path === p))) return "any";
  return "personal";
}

export const chatSide = (key: string | null): NotificationSide => (key?.[0] === "o" ? "services" : key?.[0] === "s" ? "own" : "personal");

export const isTab = (target: string | RouteTarget): boolean =>
  (typeof target === "string" ? target : target.pathname).startsWith("/(tabs)/");

export type OpenPlan = {
  /** The mode to change to first, or null to stay in the current one. */
  mode: WorkspaceMode;
  /** Open screens would close, so ask before leaving them. */
  ask: boolean;
};

export function planOpen(p: {
  side: NotificationSide;
  /** The item is one of the main tabs, not a page that can open on top. */
  tab: boolean;
  mode: WorkspaceMode;
  role: UserRole;
  /** The server's hint about who the item is for. */
  hint?: unknown;
  source: TapSource;
  /** Pages are open above the start page of the current mode. */
  deep: boolean;
}): OpenPlan {
  let mode: WorkspaceMode = null;
  if (p.side === "services" && p.mode !== "services") mode = "services";
  else if ((p.side === "donor" || p.side === "seeker") && p.mode !== p.side) mode = p.side;
  else if ((p.side === "personal" && (p.mode === "services" || !p.mode)) || (p.side === "own" && !p.mode)) mode = asRole(p.hint) ?? p.role ?? "seeker";
  // Reading through the notification list: a page opens on top, and Back returns to the list.
  if (mode && p.source === "inbox" && !p.tab && p.mode) mode = null;
  return { mode, ask: p.deep && (!!mode || p.tab) };
}
