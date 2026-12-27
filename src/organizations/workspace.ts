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
  dispatcher: "roleDispatcher",
  driver: "roleDriver",
  coordinator: "roleCoordinator",
  reception: "roleReception",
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

export function requestTypeKey(type: string): "reqTypeRenewal" | "reqTypeTransfer" | "reqTypeNewBranch" {
  return type === "ownership_transfer" ? "reqTypeTransfer" : type === "new_branch" ? "reqTypeNewBranch" : "reqTypeRenewal";
}

export const FILE_LABEL_KEY = {
  licence: "fileLicenceCopy",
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
  // A new branch is prepared like a renewal; `canRenew` then means branch.manage.
  const renewalDraft = (r.type === "licence_renewal" || r.type === "new_branch") && r.status === "draft";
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

/**
 * How an organization's standing is shown. For a blood bank an expired licence and a pause
 * read differently from a suspension; other organizations have only the last.
 */
export function standingView(o: { type: string; status: string; standing?: string | null; suspension?: { code?: string | null } | null }): {
  ok: boolean;
  pillKind: PillKind;
  icon: PillIcon;
  labelKey: "orgStatusApproved" | "orgStatusSuspended" | "orgStatusLicenceExpired" | "orgStatusPaused";
  noteKey: "standingLicenceExpired" | "standingPaused" | "suspendedLicence" | "suspendedOwnerLeft" | "suspendedByTeam" | null;
} {
  const warn = { ok: false, pillKind: "warn", icon: "warning" } as const;
  if (o.type === "bloodbank" && o.standing === "licence_expired") return { ...warn, labelKey: "orgStatusLicenceExpired", noteKey: "standingLicenceExpired" };
  if (o.type === "bloodbank" && o.standing === "paused") return { ...warn, labelKey: "orgStatusPaused", noteKey: "standingPaused" };
  if (o.status === "suspended") return { ...warn, labelKey: "orgStatusSuspended", noteKey: o.suspension ? suspensionKey(o.suspension.code) : null };
  return { ok: true, pillKind: "ok", icon: "verified", labelKey: "orgStatusApproved", noteKey: null };
}

/** Days until an ISO date (YYYY-MM-DD), counted in whole days; negative once past. */
export function daysUntil(iso: string | null | undefined, now: number = Date.now()): number | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const end = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
  const today = Date.parse(new Date(now).toISOString().slice(0, 10) + "T00:00:00Z");
  return Math.round((end - today) / 86400000);
}

// ---- dashboard (F3) ---------------------------------------------------------------------

export type AlertAction = "renew" | "openRenewal" | "stock" | "team" | "dispatch" | "fleet" | "drivers" | "careRequests" | "care" | "beds" | "branches" | null;
export type AlertView = { textKey: string; vars: Record<string, string | number>; icon: PillIcon | "bloodtype" | "groups"; action: AlertAction };

/** How a dashboard alert reads and what its button does. */
export function alertView(a: { code: string; data?: Record<string, any> }): AlertView {
  const d = a.data ?? {};
  switch (a.code) {
    case "SUSPENDED":
      return { textKey: suspensionKey(d.reason), vars: {}, icon: "warning", action: d.reason === "licence_expired" ? "renew" : null };
    case "LICENCE_EXPIRED":
      return { textKey: "alertLicenceExpired", vars: {}, icon: "warning", action: d.renewalOpen ? "openRenewal" : "renew" };
    case "LICENCE_EXPIRING":
      return { textKey: "alertLicenceExpiring", vars: { n: d.days ?? 0 }, icon: "hourglass", action: d.renewalOpen ? "openRenewal" : "renew" };
    case "RENEWAL_NOT_SENT":
      return { textKey: "alertRenewalNotSent", vars: {}, icon: "editNote", action: "openRenewal" };
    case "STOCK_NEVER_SET":
      return { textKey: "alertStockNeverSet", vars: {}, icon: "bloodtype", action: "stock" };
    case "STOCK_STALE":
      return { textKey: "alertStockStale", vars: { n: d.days ?? 0 }, icon: "bloodtype", action: "stock" };
    case "STOCK_LOW":
      return {
        textKey: "alertStockLow",
        vars: { groups: [...(d.empty ?? []), ...(d.low ?? [])].join(", ") },
        icon: "bloodtype",
        action: "stock",
      };
    case "STOCK_EXPIRING":
      return { textKey: "alertStockExpiring", vars: { n: d.units ?? 0 }, icon: "hourglass", action: "stock" };
    case "BRANCH_PAUSED":
      return { textKey: d.by === "platform" ? "alertPausedByTeam" : "alertPaused", vars: {}, icon: "block", action: "branches" };
    case "NO_TEAM":
      return { textKey: "alertNoTeam", vars: {}, icon: "groups", action: "team" };
    // Ambulance services.
    case "TRIPS_WAITING":
      return { textKey: "alertTripsWaiting", vars: { n: d.count ?? 0 }, icon: "warning", action: "dispatch" };
    case "NO_VEHICLES":
      return { textKey: "alertNoVehicles", vars: {}, icon: "editNote", action: "fleet" };
    case "VEHICLE_REGISTRATION_EXPIRED":
      return { textKey: "alertVehicleRegExpired", vars: { plates: (d.plates ?? []).join(", ") }, icon: "warning", action: "fleet" };
    case "VEHICLE_REGISTRATION_EXPIRING":
      return { textKey: "alertVehicleRegExpiring", vars: { plates: (d.plates ?? []).join(", ") }, icon: "hourglass", action: "fleet" };
    case "VEHICLE_REJECTED":
      return { textKey: "alertVehicleRejected", vars: { plates: (d.plates ?? []).join(", ") }, icon: "block", action: "fleet" };
    case "VEHICLES_UNCHECKED":
      return { textKey: "alertVehiclesUnchecked", vars: { n: d.count ?? 0 }, icon: "hourglass", action: "fleet" };
    case "NO_VEHICLE_READY":
      return { textKey: "alertNoVehicleReady", vars: {}, icon: "warning", action: "fleet" };
    case "NO_DRIVERS":
      return { textKey: "alertNoDrivers", vars: {}, icon: "groups", action: "team" };
    case "DRIVER_LICENCE_MISSING":
      return { textKey: "alertDriverLicenceMissing", vars: { n: d.count ?? 0 }, icon: "editNote", action: "drivers" };
    case "DRIVER_LICENCE_EXPIRED":
      return { textKey: "alertDriverLicenceExpired", vars: { n: d.count ?? 0 }, icon: "warning", action: "drivers" };
    case "NO_DRIVER_ON_DUTY":
      return { textKey: "alertNoDriverOnDuty", vars: {}, icon: "groups", action: "drivers" };
    // Hospitals.
    case "CARE_REQUESTS_WAITING":
      return d.beds
        ? { textKey: "alertCareWaitingBeds", vars: { n: d.count ?? 0, beds: d.beds }, icon: "warning", action: "careRequests" }
        : { textKey: "alertCareWaiting", vars: { n: d.count ?? 0 }, icon: "hourglass", action: "careRequests" };
    case "NO_DEPARTMENTS":
      return { textKey: "alertNoDepartments", vars: { n: d.count ?? 0 }, icon: "editNote", action: "care" };
    case "NO_SERVICES":
      return { textKey: "alertNoServices", vars: {}, icon: "editNote", action: "care" };
    case "BEDS_NOT_REPORTED":
      return { textKey: "alertBedsNotReported", vars: { n: d.count ?? 0 }, icon: "editNote", action: "beds" };
    case "BEDS_STALE":
      return { textKey: "alertBedsStale", vars: { n: d.count ?? 0, hours: d.hours ?? 12 }, icon: "hourglass", action: "beds" };
    case "NO_SERVICE_ACCEPTING":
      return { textKey: "alertNoServiceAccepting", vars: {}, icon: "block", action: "care" };
    default:
      return { textKey: "alertOther", vars: {}, icon: "warning", action: null };
  }
}

export type BankAlert = { icon: "clock" | "warning" | "form" | "stock" | "person"; tone: "amber" | "maroon" | "info"; titleKey: string; textKey: string; vars: Record<string, string | number>; action: AlertAction };
/** A blood bank's alert as a line on its Today page: what it is, and what to know or do. */
export function bankAlert(a: { code: string; data?: Record<string, any> }, mayRenew: boolean): BankAlert {
  const d = a.data ?? {};
  const { action, textKey, vars } = alertView(a);
  const renew = d.renewalOpen ? "attRenewalSent" : mayRenew ? "attRenewNow" : "attAskToRenew";
  switch (a.code) {
    case "STOCK_EXPIRING":
      return { icon: "clock", tone: "amber", titleKey: d.units === 1 ? "attExpiringOne" : "attExpiring", textKey: "", vars: { n: d.units ?? 0 }, action };
    case "STOCK_LOW": {
      const [empty, low] = [d.empty ?? [], d.low ?? []];
      const n = empty.length + low.length;
      const both = empty.length && low.length;
      return { icon: "warning", tone: "maroon", titleKey: n > 1 ? "attLowMany" : low.length ? "attLowOne" : "attOutOne", textKey: n === 1 ? "attGroupStock" : both ? "attOutAndLow" : low.length ? "attLowGroups" : "attOutGroups", vars: { n, group: [...empty, ...low][0] ?? "", empty: empty.join(", "), low: low.join(", ") }, action };
    }
    case "STOCK_NEVER_SET":
      return { icon: "stock", tone: "amber", titleKey: "attNoStock", textKey: "attNoStockText", vars: {}, action };
    case "STOCK_STALE":
      return { icon: "stock", tone: "amber", titleKey: "attStale", textKey: "attStaleText", vars: { n: d.days ?? 0 }, action };
    case "LICENCE_EXPIRED":
      return { icon: "form", tone: "maroon", titleKey: "attLicenceExpired", textKey: renew, vars: {}, action };
    case "LICENCE_EXPIRING":
      return { icon: "form", tone: "info", titleKey: "attLicence", textKey: renew, vars: { n: d.days ?? 0 }, action };
    case "RENEWAL_NOT_SENT":
      return { icon: "form", tone: "amber", titleKey: "attRenewalDraft", textKey: "attRenewalDraftText", vars: {}, action };
    case "BRANCH_PAUSED":
      return { icon: "warning", tone: "amber", titleKey: "attPaused", textKey: d.by === "platform" ? "attPausedByTeam" : "attPausedByOwner", vars: {}, action };
    case "NO_TEAM":
      return { icon: "person", tone: "info", titleKey: "attNoTeam", textKey: "attNoTeamText", vars: {}, action };
    default:
      return { icon: "warning", tone: "maroon", titleKey: textKey, textKey: "", vars, action };
  }
}

/** Text key and values for one activity feed entry. */
export function activityView(a: { type: string; actorName?: string; actorType?: string; data?: Record<string, any> }): {
  textKey: string;
  vars: Record<string, string | number>;
} {
  const d = a.data ?? {};
  const name = a.actorName || "";
  const vars = { name, group: d.bloodGroup ?? "", units: d.units ?? "", number: d.number ?? "", target: d.targetName ?? "", branch: d.name ?? d.toBranch ?? "", plate: d.plate ?? "", driver: d.driverName ?? "", service: d.service ?? d.name ?? "", free: d.free ?? "" };
  const KEYS: Record<string, string> = {
    blood_request_received: "actRequestReceived",
    blood_request_question: "actRequestQuestion",
    blood_request_answered: "actRequestAnswered",
    blood_request_held: "actRequestHeld",
    blood_request_bags_changed: "actRequestBagsChanged",
    blood_request_extended: "actRequestExtended",
    blood_request_ready: "actRequestReady",
    blood_request_collected: "actRequestCollected",
    blood_request_declined: "actRequestDeclined",
    blood_request_cancelled: "actRequestCancelled",
    blood_request_not_answered: "actRequestNotAnswered",
    blood_request_not_collected: "actRequestNotCollected",
    blood_request_bank_unavailable: "actRequestBankUnavailable",
    organization_approved: "actOrgApproved",
    organization_suspended: d.reason === "licence_expired" ? "actOrgSuspendedLicence" : "actOrgSuspended",
    organization_reinstated: "actOrgReinstated",
    organization_licence_expiry_warning: "actLicenceWarning",
    organization_owner_left: "actOwnerLeft",
    member_left: "actMemberLeft",
    licence_renewal_started: "actRenewalStarted",
    licence_renewal_submitted: "actRenewalSubmitted",
    licence_renewal_approved: "actRenewalApproved",
    licence_renewal_rejected: "actRenewalRejected",
    licence_renewal_cancelled: "actRenewalCancelled",
    ownership_transfer_started: "actTransferStarted",
    ownership_transfer_accepted: "actTransferAccepted",
    ownership_transfer_declined: "actTransferDeclined",
    ownership_transfer_approved: "actTransferApproved",
    ownership_transfer_rejected: "actTransferRejected",
    ownership_transfer_cancelled: "actTransferCancelled",
    member_invited: "actMemberInvited",
    member_joined: "actMemberJoined",
    invitation_declined: "actInvitationDeclined",
    member_changed: "actMemberChanged",
    member_removed: "actMemberRemoved",
    member_left_self: "actMemberLeftSelf",
    new_branch_started: "actNewBranchStarted",
    new_branch_submitted: "actNewBranchSubmitted",
    new_branch_approved: "actNewBranchApproved",
    new_branch_rejected: "actNewBranchRejected",
    new_branch_cancelled: "actNewBranchCancelled",
    branch_updated: "actBranchUpdated",
    branch_closed: "actBranchClosed",
    branch_paused: d.side === "owner" ? "actBranchPaused" : "actBranchPausedByTeam",
    branch_resumed: d.side === "owner" ? "actBranchResumed" : "actBranchResumedByTeam",
    branch_licence_expired: "actBranchLicenceExpired",
    blood_times_changed: "actBloodTimesChanged",
    blood_received: "actBloodReceived",
    blood_cleared: "actBloodCleared",
    blood_back_to_testing: "actBloodBackToTesting",
    blood_discarded: "actBloodDiscarded",
    blood_transferred: "actBloodTransferred",
    vehicle_added: "actVehicleAdded",
    vehicle_updated: "actVehicleUpdated",
    vehicle_status: "actVehicleStatus",
    vehicle_removed: "actVehicleRemoved",
    vehicle_verified: "actVehicleVerified",
    vehicle_rejected: "actVehicleRejected",
    driver_licence_recorded: "actDriverLicence",
    driver_on_duty: "actDriverOnDuty",
    driver_off_duty: "actDriverOffDuty",
    trip_requested: "actTripRequested",
    trip_assigned: "actTripAssigned",
    trip_declined: "actTripDeclined",
    trip_cancelled: "actTripCancelled",
    trip_expired: "actTripExpired",
    trip_en_route: "actTripEnRoute",
    trip_at_pickup: "actTripAtPickup",
    trip_transporting: "actTripTransporting",
    trip_completed: "actTripCompleted",
    department_added: "actDepartmentAdded",
    department_updated: "actDepartmentUpdated",
    department_removed: "actDepartmentRemoved",
    service_added: "actServiceAdded",
    service_updated: "actServiceUpdated",
    service_removed: "actServiceRemoved",
    service_availability: "actServiceAvailability",
    beds_reported: "actBedsReported",
    care_request_received: "actCareReceived",
    care_request_accepted: "actCareAccepted",
    care_request_answered: "actCareAnswered",
    care_request_declined: "actCareDeclined",
    care_request_cancelled: "actCareCancelled",
    care_request_expired: "actCareExpired",
    care_request_completed: "actCareCompleted",
    care_request_no_show: "actCareNoShow",
  };
  let key = KEYS[a.type] ?? "actOther";
  // Entries by a member read "Ali confirmed…"; without a name they read without one.
  if (!name && ["actRenewalStarted", "actRenewalSubmitted", "actTransferStarted"].includes(key)) key += "Anon";
  return { textKey: key, vars };
}

/** "Just now", minutes, hours or days ago, as a text key and number. */
export function agoView(iso: string | null | undefined, now: number = Date.now()): { key: "agoJustNow" | "agoMinutes" | "agoHours" | "agoDays"; n: number } | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  const mins = Math.max(0, Math.floor((now - t) / 60000));
  if (mins < 1) return { key: "agoJustNow", n: 0 };
  if (mins < 60) return { key: "agoMinutes", n: mins };
  const hours = Math.floor(mins / 60);
  if (hours < 24) return { key: "agoHours", n: hours };
  return { key: "agoDays", n: Math.floor(hours / 24) };
}

// ---- the main pages of a blood bank ---------------------------------------------------------

export type BankPage = "today" | "requests" | "stock" | "messages" | "more";
/** What a member may do at one branch or another, when their role differs by branch. */
export const permissionsAnywhere = (o: { permissions: string[]; branchRoles?: { permissions: string[] }[] | null }): string[] =>
  o.branchRoles?.length ? [...new Set(o.branchRoles.flatMap((r) => r.permissions))] : o.permissions;
/** The pages in the bar. Messages are for those who answer requests. */
export function bankPages(permissions: string[]): BankPage[] {
  const has = (p: string) => can({ permissions }, p);
  return ["today", ...(has("reservations.view") ? ["requests" as const] : []), ...(has("inventory.view") ? ["stock" as const] : []), ...(has("reservations.manage") ? ["messages" as const] : []), "more"];
}

// ---- team (F4) --------------------------------------------------------------------------

export const ROLE_DESC_KEY = {
  owner: "roleOwnerDesc",
  manager: "roleManagerDesc",
  inventory_officer: "roleInventoryOfficerDesc",
  front_desk: "roleFrontDeskDesc",
  dispatcher: "roleDispatcherDesc",
  driver: "roleDriverDesc",
  coordinator: "roleCoordinatorDesc",
  reception: "roleReceptionDesc",
} as const;

/** "All branches", or the names of the member's branches. */
export function branchSummary(ids: string[] | null | undefined, branches: { id: string; name: string }[], allLabel: string): string {
  if (!ids || ids.length === 0) return allLabel;
  const names = ids.map((id) => branches.find((b) => b.id === id)?.name).filter(Boolean) as string[];
  return names.length ? names.join(", ") : allLabel;
}

export type AccessDraft = { role: string; branchIds: string[]; perBranch: boolean; branchRoles: Record<string, string> };
type Access = { role: string; branchIds?: string[] | null; branchRoles?: { branchId: string; role: string }[] | null };

export function accessDraftFrom(m: Access | null = null, branches: { id: string }[] = []): AccessDraft {
  const rows = m?.branchRoles ?? [];
  const at = m && !rows.length ? (m.branchIds?.length ? m.branchIds : branches.map((b) => b.id)).map((branchId) => ({ branchId, role: m.role })) : rows;
  return { role: m?.role ?? "", branchIds: m?.branchIds ?? [], perBranch: rows.length > 0, branchRoles: Object.fromEntries(at.map((r) => [r.branchId, r.role])) };
}

/** What is sent for the draft, or null while a choice is missing. `limited`: the person who
 * gives the role works at some branches only, so they must name the branches. */
export function accessPayload(a: AccessDraft, limited: boolean) {
  if (a.perBranch) {
    const branchRoles = Object.entries(a.branchRoles).filter(([, role]) => role).map(([branchId, role]) => ({ branchId, role }));
    return branchRoles.length ? { branchRoles } : null;
  }
  return a.role && !(limited && !a.branchIds.length) ? { role: a.role, branchIds: a.branchIds } : null;
}

/** "Manager · All branches", or "Main: Manager" and "North: Front desk", one on each line. */
export function accessSummary(m: Access, branches: { id: string; name: string }[], allLabel: string, roleName: (role: string) => string, between = "\n"): string {
  if (!m.branchRoles?.length) return `${roleName(m.role)} · ${branchSummary(m.branchIds, branches, allLabel)}`;
  return m.branchRoles.map((r) => [branches.find((b) => b.id === r.branchId)?.name, roleName(r.role)].filter(Boolean).join(": ")).join(between);
}

// ---- times of a blood bank's requests -----------------------------------------------------

export const REQUEST_TIME_KEY: Record<string, { label: string; hint: string }> = {
  urgentAlertMinutes: { label: "timeUrgentAlert", hint: "timeUrgentAlertHint" },
  urgentCloseMinutes: { label: "timeUrgentClose", hint: "timeUrgentCloseHint" },
  plannedCloseMinutes: { label: "timePlannedClose", hint: "timePlannedCloseHint" },
  holdMinutes: { label: "timeHold", hint: "timeHoldHint" },
  maxHoldMinutes: { label: "timeMaxHold", hint: "timeMaxHoldHint" },
  graceMinutes: { label: "timeGrace", hint: "timeGraceHint" },
  reminderMinutes: { label: "timeReminder", hint: "timeReminderHint" },
};
const TIME_STEPS = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480, 600, 720, 1080, 1440, 2160, 2880, 4320, 5760, 7200, 8640, 10080];
/** The times to step through: round ones within the range, its ends, and the one in use. */
export const timeSteps = (s: { value: number; min: number; max: number }): number[] =>
  [...new Set([s.min, s.max, s.value, ...TIME_STEPS])].filter((m) => m >= s.min && m <= s.max).sort((a, b) => a - b);

/** Times that contradict each other, as text keys. The server checks the same. */
export function timeErrors(v: Record<string, number>): Record<string, string> {
  const errors: Record<string, string> = {};
  if (v.holdMinutes > v.maxHoldMinutes) errors.holdMinutes = "timeHoldTooLong";
  if (v.urgentAlertMinutes >= v.urgentCloseMinutes) errors.urgentAlertMinutes = "timeAlertTooLate";
  return errors;
}

// ---- branches (F5) ----------------------------------------------------------------------

export type BranchForm = {
  name: string;
  phone: string;
  province: string;
  city: string;
  fullAddress: string;
  location: { latitude: number; longitude: number } | null;
  open24h: boolean;
  opensAt: string;
  closesAt: string;
  operatingDays: string[];
};

const clock = (m: number | null | undefined) =>
  m == null ? "" : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function parseHHMM(text: string): number | null {
  const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(text ?? "");
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h > 23 || min > 59 ? null : h * 60 + min;
}

export function branchFormFrom(b: Partial<{
  name: string; phone: string; province: string; city: string; fullAddress: string;
  address: { province?: string; city?: string; fullAddress?: string };
  location: { latitude: number; longitude: number } | null;
  open24h: boolean; openMinutes: number | null; closeMinutes: number | null; operatingDays: string[];
}> | null | undefined): BranchForm {
  const x = b ?? {};
  return {
    name: x.name ?? "",
    phone: x.phone ?? "",
    province: x.province ?? x.address?.province ?? "Punjab",
    city: x.city ?? x.address?.city ?? "",
    fullAddress: x.fullAddress ?? x.address?.fullAddress ?? "",
    location: x.location ?? null,
    open24h: !!x.open24h,
    opensAt: clock(x.openMinutes),
    closesAt: clock(x.closeMinutes),
    operatingDays: x.operatingDays ?? [],
  };
}

/**
 * The payload for the server from the form, and local errors (keyed like the server's)
 * for times that can't be read. `fields` limits it to what the screen edits.
 */
export function branchPayload(f: BranchForm, fields: (keyof BranchForm)[]): { payload: Record<string, unknown>; errors: Record<string, string> } {
  const payload: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  for (const k of fields) {
    if (k === "opensAt" || k === "closesAt") continue;
    if (k === "open24h") payload.open24h = f.open24h;
    else payload[k] = typeof f[k] === "string" ? (f[k] as string).trim() : f[k];
  }
  if (fields.includes("opensAt") && !f.open24h) {
    const open = f.opensAt.trim() ? parseHHMM(f.opensAt) : null;
    const close = f.closesAt.trim() ? parseHHMM(f.closesAt) : null;
    if (f.opensAt.trim() && open === null) errors.openMinutes = "invalidTime";
    if (f.closesAt.trim() && close === null) errors.closeMinutes = "invalidTime";
    payload.openMinutes = open;
    payload.closeMinutes = close;
  }
  return { payload, errors };
}

/** "09:00 to 21:00", or "" when either is missing. */
export function formatClockRange(open: number | null | undefined, close: number | null | undefined): string {
  return open == null || close == null ? "" : `${clock(open)} to ${clock(close)}`;
}

/** Today in Pakistan as YYYY-MM-DD (the server's calendar for expiry). */
export function pktToday(now: number = Date.now()): string {
  return new Date(now + 5 * 3600 * 1000).toISOString().slice(0, 10);
}
