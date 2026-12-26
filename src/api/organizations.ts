import { apiClient } from "./client";
import type {
  ApplicationStatus,
  Day,
  DocumentKind,
  EditableItem,
  MissingItem,
} from "../organizations/wizard";

// Organization registration applications (features F1 and F2, server routes/organizationRouter.js).
// Only the person who started an application can read or change it; documents are
// private and are only opened through short-lived links the server signs.

export type OrganizationType = "bloodbank" | "ambulance" | "hospital";

export type OrganizationConfig = {
  openTypes: OrganizationType[];
  provinces: { name: string; enabled: boolean }[];
  licensingAuthorities: Record<
    string,
    Partial<Record<OrganizationType, { code: string; name: string }>>
  >;
  legalForms: { key: string; label: string; registrationRequired: boolean }[];
  documentKinds: DocumentKind[];
  maxOpenApplications: number;
  /** The new blood bank form, or null (or absent) while the server keeps it off. */
  bloodBank?: BloodBankOptions | null;
};

export type Option = { key: string; label: string };
export type BloodBankOptions = { form: number; components: Option[]; facilities: Option[]; licenceKinds: Option[] };

/** What a blood bank offers and how to reach it (new form only). */
export type BloodServices = {
  components?: string[];
  facilities?: string[];
  hospitalBased?: boolean | null;
  parentHospital?: string;
  email?: string;
  website?: string;
  secondPhone?: string;
};
export type ResponsibleDoctor = { fullName?: string; pmdcNumber?: string };

/** Where an organization stands. An expired licence or a pause is not a suspension. */
export type Standing = "active" | "paused" | "licence_expired" | "suspended" | string;

export type ApplicationDocument = {
  id: string;
  kind: DocumentKind;
  mimeType: string;
  bytes: number;
  originalName?: string;
  uploadedAt?: string;
};

export type OrganizationSection = {
  legalName?: string;
  tradingName?: string;
  legalForm?: string;
  registrationNumber?: string;
  registrationAuthority?: string;
};

export type BranchSection = {
  name?: string;
  phone?: string;
  province?: string;
  city?: string;
  fullAddress?: string;
  location?: { latitude: number; longitude: number } | null;
  open24h?: boolean;
  openMinutes?: number | null;
  closeMinutes?: number | null;
  operatingDays?: Day[];
};

export type RepresentativeSection = {
  fullName?: string;
  designation?: string;
  cnic?: string;
  isOwner?: boolean | null;
};

export type LicenceSection = {
  number?: string;
  issueDate?: string;
  expiryDate?: string;
  authority?: { code: string; name: string } | null;
  /** New blood bank form only: regular or provisional. */
  kind?: string;
};

// What the applicant is told about the review (feature F2). Reviewer notes and the
// checklist stay with the review team; only outcomes and requests reach the applicant.
export type ApplicantReview = {
  video: {
    status: "scheduled" | "passed" | "failed" | "no_show";
    scheduledAt?: string | null;
    method?: string;
    methodLabel: string;
    link: string;
    instructions: string;
  } | null;
  corrections: { section: string; field: string; reason: string }[];
  correctionMessage: string;
  rejection: { reasons: string[]; note: string } | null;
  decidedAt: string | null;
  organizationStatus: string | null;
  standing?: Standing | null;
  suspension: { reason: string; at?: string | null } | null;
};

export type SectionName = "organization" | "branch" | "representative" | "licence" | "services" | "doctor";

export type OrganizationApplication = {
  id: string;
  type: OrganizationType;
  status: ApplicationStatus;
  /** 2: the new blood bank form. */
  form?: number;
  services?: BloodServices;
  doctor?: ResponsibleDoctor;
  revision: number;
  organization: OrganizationSection;
  branch: BranchSection;
  representative: RepresentativeSection;
  licence: LicenceSection;
  documents: ApplicationDocument[];
  missing: MissingItem[];
  canEdit: boolean;
  canSubmit: boolean;
  canWithdraw: boolean;
  /** Set while corrections are requested: the only items that can change. */
  editableItems: EditableItem[] | null;
  review?: ApplicantReview;
  createdAt?: string;
  updatedAt?: string;
  submittedAt?: string | null;
  resubmittedAt?: string | null;
  withdrawnAt?: string | null;
};

export type MemberRole = "owner" | "manager" | "inventory_officer" | "front_desk" | "dispatcher" | "driver" | "coordinator" | "reception";

/** An organization the signed-in person belongs to (Other Services workspace). */
export type WorkspaceOrganization = {
  id: string;
  type: OrganizationType;
  name: string;
  legalName: string;
  status: "verified" | "suspended" | "under_review" | "closed" | string;
  standing?: Standing | null;
  suspension: { reason: string; code: "admin" | "licence_expired" | "owner_left" | string; at: string | null } | null;
  role: MemberRole;
  branchIds: string[];
  permissions: string[];
  mainBranch: { id: string; name: string; licence: { number: string; expiryDate: string } } | null;
};

export type RequestType = "licence_renewal" | "ownership_transfer" | "new_branch";
export type RequestStatus = "draft" | "awaiting_acceptance" | "submitted" | "approved" | "rejected" | "cancelled" | "declined";
export type RequestFileKind = "licence" | "cnic_front" | "cnic_back" | "ownership_document";

export type OrganizationRequest = {
  id: string;
  type: RequestType;
  status: RequestStatus;
  revision: number;
  organizationId: string;
  organizationName: string;
  branchId: string | null;
  requestedByName: string;
  startedByPlatform: boolean;
  targetName: string;
  youAreNewOwner: boolean;
  youStartedIt: boolean;
  data: {
    branch?: { name?: string; phone?: string; province?: string; city?: string; fullAddress?: string; location?: { latitude: number; longitude: number } | null; open24h?: boolean; openMinutes?: number | null; closeMinutes?: number | null; operatingDays?: string[] };
    licence?: { number?: string; issueDate?: string; expiryDate?: string; kind?: string };
    number?: string; issueDate?: string; expiryDate?: string; kind?: string;
    services?: BloodServices; doctor?: ResponsibleDoctor;
    note?: string; formerOwnerStays?: boolean;
    newOwner?: { fullName?: string; designation?: string; cnic?: string };
  };
  files: { id: string; kind: RequestFileKind; status: string; mimeType: string; bytes: number; originalName: string; uploadedAt: string }[];
  missingFiles: { kind: RequestFileKind; label: string }[];
  decision: { at: string | null; note: string } | null;
  submittedAt: string | null;
  createdAt: string;
  updatedAt?: string;
};

export type PickedFile = { uri: string; name: string; mimeType: string };

const base = "/organizations";

export const organizationsApi = {
  config: () =>
    apiClient
      .get<{ config: OrganizationConfig }>(`${base}/config`)
      .then((r) => r.data.config),

  list: () =>
    apiClient
      .get<{ applications: OrganizationApplication[] }>(`${base}/applications`)
      .then((r) => r.data.applications ?? []),

  create: (type: OrganizationType) =>
    apiClient
      .post<{ application: OrganizationApplication }>(`${base}/applications`, { type })
      .then((r) => r.data.application),

  get: (id: string) =>
    apiClient
      .get<{ application: OrganizationApplication }>(`${base}/applications/${id}`)
      .then((r) => r.data.application),

  saveSection: (id: string, section: SectionName, data: object, revision?: number) =>
    apiClient
      .put<{ application: OrganizationApplication }>(
        `${base}/applications/${id}/sections/${section}`,
        { data, revision },
      )
      .then((r) => r.data.application),

  uploadDocument: (id: string, kind: DocumentKind, file: PickedFile) => {
    const form = new FormData();
    // React Native's FormData takes a { uri, name, type } file descriptor.
    form.append("file", { uri: file.uri, name: file.name, type: file.mimeType } as any);
    return apiClient
      .put<{ application: OrganizationApplication }>(
        `${base}/applications/${id}/documents/${kind}`,
        form,
        {
          headers: { "Content-Type": "multipart/form-data" },
          transformRequest: (body) => body,
          timeout: 60000,
        },
      )
      .then((r) => r.data.application);
  },

  removeDocument: (id: string, documentId: string) =>
    apiClient
      .delete<{ application: OrganizationApplication }>(
        `${base}/applications/${id}/documents/${documentId}`,
      )
      .then((r) => r.data.application),

  documentLink: (id: string, documentId: string) =>
    apiClient
      .get<{ link: { url: string; expiresInSeconds: number; mimeType: string } }>(
        `${base}/applications/${id}/documents/${documentId}/link`,
      )
      .then((r) => r.data.link),

  submit: (id: string, revision: number) =>
    apiClient
      .post<{ application: OrganizationApplication }>(
        `${base}/applications/${id}/submit`,
        { declarationAccepted: true, revision },
      )
      .then((r) => r.data.application),

  withdraw: (id: string) =>
    apiClient
      .post<{ application: OrganizationApplication }>(`${base}/applications/${id}/withdraw`)
      .then((r) => r.data.application),

  discard: (id: string) => apiClient.delete(`${base}/applications/${id}`),
};

export type StockLevel = "high" | "medium" | "low" | "none";
export type DashboardAlert = {
  code: string;
  severity: "critical" | "warning" | "info";
  branchId?: string;
  data: Record<string, any>;
};
export type ActivityItem = {
  id: string;
  type: string;
  branchId: string | null;
  actorType: "user" | "admin" | "system";
  actorName: string;
  data: Record<string, any>;
  at: string;
};
export type DashboardBranch = {
  id: string;
  name: string;
  city: string;
  isMain: boolean;
  status: string;
  licence: { number: string; expiryDate: string; daysLeft: number };
  listed: boolean;
  listingId: string | null;
  stock: { bloodGroup: string; level: StockLevel }[] | null;
  stockUpdatedAt: string | null;
  expiringUnits: number | null;
};
export type Dashboard = {
  organization: { id: string; type: OrganizationType; name: string; legalName: string; status: string; standing?: Standing | null; suspension: WorkspaceOrganization["suspension"]; verifiedAt: string | null };
  you: { role: MemberRole; permissions: string[]; branchIds: string[] };
  branchId: string | null;
  branches: DashboardBranch[];
  reservations: {
    pending: number;
    confirmedToday: number;
    declinedToday: number;
    oldestPendingAt: string | null;
    waiting: { id: string; bloodGroup: string; units: number; requesterName: string; branchId: string | null; createdAt: string }[];
  } | null;
  fleet?: {
    vehicles: number;
    byStatus: Record<string, number>;
    ready: number;
    unchecked: number;
    rejected: string[];
    registrationExpired: string[];
    registrationExpiring: string[];
    drivers: number;
    driversOnDuty: number;
    driversWithoutLicence: number;
    licencesExpired: number;
  } | null;
  trips?: { waiting: number; underWay: number; completedToday: number; missedToday: number; oldestWaitingAt: string | null } | null;
  hospital?: {
    departments: number;
    services: number;
    accepting: number;
    unavailable: number;
    bedsTotal: number;
    bedsFree: number;
    branchesWithoutDepartments: number;
    bedsNotReported: number;
    bedsStale: number;
  } | null;
  careRequests?: { waiting: number; waitingBeds: number; oldestWaitingAt: string | null; accepted: number; receivedToday: number; missedToday: number } | null;
  team: { total: number; byRole: Partial<Record<MemberRole, number>> };
  requests: { id: string; type: RequestType; status: RequestStatus }[];
  alerts: DashboardAlert[];
  activity: ActivityItem[];
  generatedAt: string;
};

export type TeamMember = {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
  role: MemberRole;
  branchIds: string[];
  since: string;
  you: boolean;
  canEdit: boolean;
};
export type TeamInvitation = {
  id: string;
  organizationId: string;
  organizationName: string;
  targetName: string;
  role: Exclude<MemberRole, "owner">;
  branchIds: string[];
  branchNames?: string[];
  status: "pending" | "accepted" | "declined" | "cancelled" | "expired";
  invitedByName: string;
  expiresAt: string;
  createdAt: string;
  canCancel?: boolean;
};
export type Team = {
  members: TeamMember[];
  invitations: TeamInvitation[];
  canManage: boolean;
  assignableRoles: Exclude<MemberRole, "owner">[];
  organizationType?: OrganizationType;
  roles?: MemberRole[];
  yourBranchIds: string[];
};

export type OrgBranch = {
  id: string;
  name: string;
  isMain: boolean;
  status: "active" | "closed" | string;
  phone: string;
  address: { province: string; city: string; fullAddress: string };
  location: { latitude: number; longitude: number };
  open24h: boolean;
  openMinutes: number | null;
  closeMinutes: number | null;
  operatingDays: string[];
  licence: { number: string; authorityName: string; issueDate: string; expiryDate: string };
  listed: boolean;
  hiddenReason: string;
  closedAt: string | null;
  closedReason: string;
  updatedAt: string;
  canEdit: boolean;
  canClose: boolean;
};

export type InventoryBranch = {
  id: string;
  name: string;
  isMain: boolean;
  mode: "units" | "levels";
  listed: boolean;
  publicStock: { bloodGroup: string; level: StockLevel }[];
  stockUpdatedAt: string | null;
  counts: { bloodGroup: string; byComponent: Record<string, number>; level: StockLevel }[];
  totalUnits: number;
  expiringSoon: { units: number; lots: number };
  lastMovementAt: string | null;
};
export type InventorySummary = {
  components: string[];
  bloodGroups: string[];
  levels: { low: number; medium: number; high: number };
  expiringDays: number;
  canUpdate: boolean;
  branches: InventoryBranch[];
};
export type InventoryLot = {
  id: string;
  branchId: string;
  bloodGroup: string;
  component: string;
  units: number;
  initialUnits: number;
  collectedOn: string;
  expiresOn: string;
  daysLeft: number;
  reference: string;
  source: string;
  status: "available" | "depleted" | "expired" | "discarded";
  revision: number;
  createdAt: string;
};
export type InventoryMovement = {
  id: string;
  branchId: string;
  lotId: string;
  type: string;
  bloodGroup: string;
  component: string;
  units: number;
  reason: string;
  note: string;
  actorName: string;
  at: string;
};

export type StaffReservationStatus = "pending" | "confirmed" | "declined" | "cancelled" | "fulfilled" | "no_show" | "expired";
export type StaffReservation = {
  id: string;
  branchId: string | null;
  bankName: string;
  bloodGroup: string;
  units: number;
  requesterName: string;
  requesterPhone: string;
  neededBy: string;
  note: string;
  status: StaffReservationStatus;
  holdUntil: string | null;
  declineReason: string;
  staffNote: string;
  closedReason: string;
  issuedUnits: number;
  history: { status: string; at: string; by: "seeker" | "staff" | "system"; byName: string; note: string }[];
  revision: number;
  createdAt: string;
  respondedAt: string | null;
};
export type StaffReservationList = {
  items: StaffReservation[];
  hasMore: boolean;
  canManage: boolean;
  counts: Partial<Record<"pending" | "confirmed", number>>;
  limits: { holdHoursDefault: number; holdHoursMax: number };
  declineReasons: string[];
};

/** Verified organizations: the workspace, licence renewals and ownership transfers (F2). */
export const workspaceApi = {
  organizations: () =>
    apiClient
      .get<{ organizations: WorkspaceOrganization[] }>(`${base}/workspace`)
      .then((r) => r.data.organizations ?? []),

  dashboard: (orgId: string, branchId?: string | null) =>
    apiClient
      .get<{ dashboard: Dashboard }>(`${base}/workspace/${orgId}/dashboard`, { params: branchId ? { branchId } : {} })
      .then((r) => r.data.dashboard),

  activity: (orgId: string, before?: string | null) =>
    apiClient
      .get<{ items: ActivityItem[]; hasMore: boolean }>(`${base}/workspace/${orgId}/activity`, { params: { limit: 20, ...(before ? { before } : {}) } })
      .then((r) => r.data),

  team: (orgId: string) => apiClient.get<Team>(`${base}/workspace/${orgId}/team`).then((r) => r.data),

  invite: (orgId: string, body: { contact: string; role: string; branchIds: string[] }) =>
    apiClient.post<{ invitation: TeamInvitation }>(`${base}/workspace/${orgId}/team/invitations`, body).then((r) => r.data.invitation),

  cancelInvitation: (orgId: string, id: string) =>
    apiClient.post<{ invitation: TeamInvitation }>(`${base}/workspace/${orgId}/team/invitations/${id}/cancel`).then((r) => r.data.invitation),

  updateMember: (orgId: string, membershipId: string, body: { role?: string; branchIds?: string[] }) =>
    apiClient.put(`${base}/workspace/${orgId}/team/members/${membershipId}`, body).then((r) => r.data.member),

  removeMember: (orgId: string, membershipId: string) => apiClient.delete(`${base}/workspace/${orgId}/team/members/${membershipId}`),

  leave: (orgId: string) => apiClient.post(`${base}/workspace/${orgId}/leave`),

  myInvitations: () =>
    apiClient.get<{ invitations: TeamInvitation[] }>(`${base}/invitations`).then((r) => r.data.invitations ?? []),

  acceptInvitation: (id: string) =>
    apiClient.post<{ organizationId: string; role: MemberRole }>(`${base}/invitations/${id}/accept`).then((r) => r.data),

  declineInvitation: (id: string) => apiClient.post(`${base}/invitations/${id}/decline`),

  branches: (orgId: string) =>
    apiClient
      .get<{ branches: OrgBranch[]; pendingBranches: { requestId: string; status: RequestStatus; name: string; city: string }[]; canAdd: boolean }>(`${base}/workspace/${orgId}/branches`)
      .then((r) => r.data),

  updateBranch: (orgId: string, branchId: string, body: Record<string, unknown>) =>
    apiClient.put<{ branch: OrgBranch }>(`${base}/workspace/${orgId}/branches/${branchId}`, body).then((r) => r.data.branch),

  closeBranch: (orgId: string, branchId: string, reason: string) =>
    apiClient.post<{ reservationsClosed: number }>(`${base}/workspace/${orgId}/branches/${branchId}/close`, { reason }).then((r) => r.data),

  inventory: (orgId: string, branchId?: string | null) =>
    apiClient.get<InventorySummary>(`${base}/workspace/${orgId}/inventory`, { params: branchId ? { branchId } : {} }).then((r) => r.data),

  lots: (orgId: string, params: { branchId?: string; bloodGroup?: string; component?: string; status?: string; page?: number }) =>
    apiClient.get<{ items: InventoryLot[]; total: number; page: number; limit: number }>(`${base}/workspace/${orgId}/inventory/lots`, { params }).then((r) => r.data),

  movements: (orgId: string, params: { branchId?: string; before?: string; limit?: number }) =>
    apiClient.get<{ items: InventoryMovement[]; hasMore: boolean }>(`${base}/workspace/${orgId}/inventory/movements`, { params }).then((r) => r.data),

  receiveLot: (orgId: string, body: Record<string, unknown>) =>
    apiClient.post<{ lot: InventoryLot }>(`${base}/workspace/${orgId}/inventory/lots`, body).then((r) => r.data.lot),

  lotAction: (orgId: string, lotId: string, action: "issue" | "discard" | "count" | "transfer", body: Record<string, unknown>) =>
    apiClient.post(`${base}/workspace/${orgId}/inventory/lots/${lotId}/${action}`, body).then((r) => r.data),

  setLevels: (orgId: string, branchId: string, stock: { bloodGroup: string; level: string }[]) =>
    apiClient.put(`${base}/workspace/${orgId}/inventory/levels`, { branchId, stock }).then((r) => r.data),

  reservations: (orgId: string, params: { branchId?: string | null; status?: string; before?: string; limit?: number }) =>
    apiClient
      .get<StaffReservationList>(`${base}/workspace/${orgId}/reservations`, {
        params: { ...(params.branchId ? { branchId: params.branchId } : {}), status: params.status ?? "open", ...(params.before ? { before: params.before } : {}), limit: params.limit ?? 30 },
      })
      .then((r) => r.data),

  reservation: (orgId: string, id: string) =>
    apiClient.get<{ reservation: StaffReservation; canManage: boolean; available: number | null }>(`${base}/workspace/${orgId}/reservations/${id}`).then((r) => r.data),

  reservationAction: (orgId: string, id: string, action: "confirm" | "decline" | "fulfil" | "no-show", body: Record<string, unknown> = {}) =>
    apiClient.post<{ reservation: StaffReservation; available?: number | null }>(`${base}/workspace/${orgId}/reservations/${id}/${action}`, body).then((r) => r.data),

  startNewBranch: (orgId: string, body: Record<string, unknown> = {}) =>
    apiClient.post<{ request: OrganizationRequest }>(`${base}/workspace/${orgId}/requests/new-branch`, body).then((r) => r.data.request),

  requests: (orgId: string) =>
    apiClient
      .get<{ requests: OrganizationRequest[] }>(`${base}/workspace/${orgId}/requests`)
      .then((r) => r.data.requests ?? []),

  startRenewal: (orgId: string, branchId?: string | null) =>
    apiClient
      .post<{ request: OrganizationRequest }>(`${base}/workspace/${orgId}/requests/licence-renewal`, branchId ? { branchId } : {})
      .then((r) => r.data.request),

  startTransfer: (orgId: string, body: { contact: string; note: string; formerOwnerStays: boolean }) =>
    apiClient
      .post<{ request: OrganizationRequest }>(`${base}/workspace/${orgId}/requests/ownership-transfer`, body)
      .then((r) => r.data.request),

  incoming: () =>
    apiClient
      .get<{ requests: OrganizationRequest[] }>(`${base}/requests/incoming`)
      .then((r) => r.data.requests ?? []),

  get: (id: string) =>
    apiClient.get<{ request: OrganizationRequest }>(`${base}/requests/${id}`).then((r) => r.data.request),

  update: (id: string, data: Record<string, unknown>, revision?: number) =>
    apiClient
      .put<{ request: OrganizationRequest }>(`${base}/requests/${id}`, { ...data, revision })
      .then((r) => r.data.request),

  uploadFile: (id: string, kind: RequestFileKind, file: PickedFile) => {
    const form = new FormData();
    form.append("file", { uri: file.uri, name: file.name, type: file.mimeType } as any);
    return apiClient
      .put<{ request: OrganizationRequest }>(`${base}/requests/${id}/files/${kind}`, form, {
        headers: { "Content-Type": "multipart/form-data" },
        transformRequest: (body) => body,
        timeout: 60000,
      })
      .then((r) => r.data.request);
  },

  fileLink: (id: string, fileId: string) =>
    apiClient
      .get<{ link: { url: string; expiresInSeconds: number } }>(`${base}/requests/${id}/files/${fileId}/link`)
      .then((r) => r.data.link),

  submit: (id: string, revision: number) =>
    apiClient.post<{ request: OrganizationRequest }>(`${base}/requests/${id}/submit`, { revision }).then((r) => r.data.request),

  cancel: (id: string) =>
    apiClient.post<{ request: OrganizationRequest }>(`${base}/requests/${id}/cancel`).then((r) => r.data.request),

  accept: (id: string, body: { fullName: string; designation: string; cnic: string; declarationAccepted: boolean; revision: number }) =>
    apiClient.post<{ request: OrganizationRequest }>(`${base}/requests/${id}/accept`, body).then((r) => r.data.request),

  decline: (id: string) =>
    apiClient.post<{ request: OrganizationRequest }>(`${base}/requests/${id}/decline`).then((r) => r.data.request),
};
