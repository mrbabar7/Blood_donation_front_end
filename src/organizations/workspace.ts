// Pure helpers for the Other Services workspace of verified organizations (F2): roles,
// suspension reasons, and how licence renewals and ownership transfers are shown.
// The server decides who may do what; these only choose what to offer on screen.

export type PillKind = "ok" | "warn" | "neutral";
export type PillIcon = "hourglass" | "editNote" | "verified" | "block" | "cancel" | "warning" | "checkCircle";

export const ROLE_LABEL_KEY = {
  owner: "roleOwner",
  manager: "roleManager",
  inventory_officer: "roleInventoryOfficer",
  front_desk: "roleFrontDesk",
} as const;

export function roleLabelKey(role: string): (typeof ROLE_LABEL_KEY)[keyof typeof ROLE_LABEL_KEY] {
  return (ROLE_LABEL_KEY as Record<string, (typeof ROLE_LABEL_KEY)[keyof typeof ROLE_LABEL_KEY]>)[role] ?? "roleFrontDesk";
}

/** True when the role's permissions include `perm` (the owner has "*"). */
export function can(org: { permissions?: string[] | null } | null | undefined, perm: string): boolean {
  const list = org?.permissions ?? [];
  return list.includes("*") || list.includes(perm);
}

export function isOwner(org: { role?: string } | null | undefined): boolean {
  return org?.role === "owner";
}

/** Text key for why an organization is suspended. */
export function suspensionKey(code: string | null | undefined): "suspendedLicence" | "suspendedOwnerLeft" | "suspendedByTeam" {
  if (code === "licence_expired") return "suspendedLicence";
  if (code === "owner_left") return "suspendedOwnerLeft";
  return "suspendedByTeam";
}

export type RequestMeta = { kind: PillKind; icon: PillIcon; labelKey: RequestLabelKey };
export type RequestLabelKey =
  | "reqDraft" | "reqAwaitingNewOwner" | "reqAwaitingYou" | "reqSubmitted"
  | "reqApproved" | "reqRejected" | "reqCancelled" | "reqDeclined";

export function requestMeta(status: string, youAreNewOwner = false): RequestMeta {
  switch (status) {
    case "draft": return { kind: "warn", icon: "editNote", labelKey: "reqDraft" };
    case "awaiting_acceptance":
      return youAreNewOwner
        ? { kind: "warn", icon: "editNote", labelKey: "reqAwaitingYou" }
        : { kind: "neutral", icon: "hourglass", labelKey: "reqAwaitingNewOwner" };
    case "submitted": return { kind: "ok", icon: "hourglass", labelKey: "reqSubmitted" };
    case "approved": return { kind: "ok", icon: "verified", labelKey: "reqApproved" };
    case "rejected": return { kind: "warn", icon: "cancel", labelKey: "reqRejected" };
    case "declined": return { kind: "neutral", icon: "block", labelKey: "reqDeclined" };
    default: return { kind: "neutral", icon: "block", labelKey: "reqCancelled" };
  }
}

export const isOpenRequest = (status: string) => ["draft", "awaiting_acceptance", "submitted"].includes(status);

export function requestTypeKey(type: string): "reqTypeRenewal" | "reqTypeTransfer" {
  return type === "ownership_transfer" ? "reqTypeTransfer" : "reqTypeRenewal";
}

export const FILE_LABEL_KEY = {
  licence: "fileRenewedLicence",
  cnic_front: "fileCnicFront",
  cnic_back: "fileCnicBack",
  ownership_document: "fileOwnershipDocument",
} as const;

/**
 * What the viewer may do with a request, mirroring the server's rules so the screen offers
 * only actions that can succeed. `canRenew` is the viewer's licence.renew permission.
 */
export function requestActions(
  r: { type: string; status: string; youAreNewOwner?: boolean; startedByPlatform?: boolean } | null | undefined,
  viewer: { canRenew?: boolean; isOwner?: boolean; startedIt?: boolean } = {},
) {
  const none = { edit: false, submit: false, cancel: false, accept: false, decline: false, uploadAsTarget: false };
  if (!r) return none;
  const target = !!r.youAreNewOwner;
  const renewalDraft = r.type === "licence_renewal" && r.status === "draft";
  const transferWaiting = r.type === "ownership_transfer" && r.status === "awaiting_acceptance";
  return {
    edit: renewalDraft && !!viewer.canRenew,
    submit: renewalDraft && !!viewer.canRenew,
    cancel: !target && !r.startedByPlatform && isOpenRequest(r.status) && (!!viewer.startedIt || !!viewer.isOwner),
    accept: target && transferWaiting,
    decline: target && transferWaiting,
    uploadAsTarget: target && transferWaiting,
  };
}

/** Days until an ISO date (YYYY-MM-DD), counted in whole days; negative once past. */
export function daysUntil(iso: string | null | undefined, now: number = Date.now()): number | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const end = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  const today = Date.parse(new Date(now).toISOString().slice(0, 10) + "T00:00:00Z");
  return Math.round((end - today) / 86400000);
}
