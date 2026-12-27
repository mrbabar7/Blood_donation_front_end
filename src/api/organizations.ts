import type { Workplace } from "../organizations/workplaces";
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
export type BloodBankOptions = { form?: number; components: Option[]; facilities: Option[]; licenceKinds: Option[] };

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
  /** Blood banks, while under review: how many of the document checks are done. */
  progress?: { passed: number; total: number };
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
export type BranchRole = { branchId: string; role: MemberRole };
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
  /** A role for each branch, when they differ. */
  branchRoles?: (BranchRole & { permissions: string[] })[];
  permissions: string[];
  mainBranch: { id: string; name: string; licence: { number: string; expiryDate: string } } | null;
  /** The branches this person works at. */
  branches: Workplace[];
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
  organizationType?: OrganizationType | "";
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

/** How much of a file has left the phone, 0 to 1. Not called when the phone can't tell. */
export type OnProgress = (part: number) => void;
const progressOf = (tell?: OnProgress) => ({
  onUploadProgress: (e: { loaded: number; total?: number }) => {
    if (tell && e.total) tell(Math.min(1, e.loaded / e.total));
  },
});

// Set when one of the person's applications changed, so a list drawn before that isn't shown again.
let changed = false;
const change = <T,>(result: T): T => {
  changed = true;
  return result;
};
/** Whether an application has changed since this was last asked. */
export function applicationsChanged(): boolean {
  const was = changed;
  changed = false;
  return was;
}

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
      .then((r) => change(r.data.application)),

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
      .then((r) => change(r.data.application)),

  uploadDocument: (id: string, kind: DocumentKind, file: PickedFile, onProgress?: OnProgress) => {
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
          ...progressOf(onProgress),
        },
      )
      .then((r) => change(r.data.application));
  },

  removeDocument: (id: string, documentId: string) =>
    apiClient
      .delete<{ application: OrganizationApplication }>(
        `${base}/applications/${id}/documents/${documentId}`,
      )
      .then((r) => change(r.data.application)),

  /** `preview` is for showing the picture in the page; the server doesn't log it as opened. */
  documentLink: (id: string, documentId: string, preview = false) =>
    apiClient
      .get<{ link: { url: string; expiresInSeconds: number; mimeType: string } }>(
        `${base}/applications/${id}/documents/${documentId}/link${preview ? "?preview=1" : ""}`,
      )
      .then((r) => r.data.link),

  submit: (id: string, revision: number) =>
    apiClient
      .post<{ application: OrganizationApplication }>(
        `${base}/applications/${id}/submit`,
        { declarationAccepted: true, revision },
      )
      .then((r) => change(r.data.application)),

  withdraw: (id: string) =>
    apiClient
      .post<{ application: OrganizationApplication }>(`${base}/applications/${id}/withdraw`)
      .then((r) => change(r.data.application)),

  discard: (id: string) => apiClient.delete(`${base}/applications/${id}`).then(change),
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
  you: { role: MemberRole; permissions: string[]; branchIds: string[]; branchRoles?: BranchRole[] };
  branchId: string | null;
  branches: DashboardBranch[];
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
  branchRoles?: BranchRole[];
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
  branchRoles?: BranchRole[];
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
  /** A person may have a different role at each branch. */
  perBranchRoles?: boolean;
};
/** One role, everywhere or at some branches; or a role for each branch. */
export type TeamAccess = { role: string; branchIds: string[] } | { branchRoles: { branchId: string; role: string }[] };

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
  /** Blood banks only: closed for now, by the owner, by our team or by both. */
  paused?: boolean;
  pausedByOwner?: BranchPause | null;
  pausedByPlatform?: (BranchPause & { stopCollections?: boolean }) | null;
  canPause?: boolean;
  canResume?: boolean;
};
export type BranchPause = { at: string; reason: string };
/** What a blood bank branch offers. The licence kind and the doctor change with a renewal. */
export type BloodProfile = Required<BloodServices> & {
  branchId: string;
  licenceKind: string;
  doctor: Required<ResponsibleDoctor>;
  updatedAt: string | null;
  canEdit: boolean;
};
export type RequestTime = { key: string; label: string; value: number; own: number | null; min: number; max: number };
export type RequestTimes = { branchId: string | null; canEdit: boolean; settings: RequestTime[] };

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

  invite: (orgId: string, body: { contact: string } & TeamAccess) =>
    apiClient.post<{ invitation: TeamInvitation }>(`${base}/workspace/${orgId}/team/invitations`, body).then((r) => r.data.invitation),

  cancelInvitation: (orgId: string, id: string) =>
    apiClient.post<{ invitation: TeamInvitation }>(`${base}/workspace/${orgId}/team/invitations/${id}/cancel`).then((r) => r.data.invitation),

  updateMember: (orgId: string, membershipId: string, body: TeamAccess) =>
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
    apiClient.post<{ requestsClosed: number }>(`${base}/workspace/${orgId}/branches/${branchId}/close`, { reason }).then((r) => r.data),

  pauseBranch: (orgId: string, branchId: string, reason: string) =>
    apiClient.post<{ requestsClosed: number }>(`${base}/workspace/${orgId}/branches/${branchId}/pause`, { reason }).then((r) => r.data),

  resumeBranch: (orgId: string, branchId: string) => apiClient.post(`${base}/workspace/${orgId}/branches/${branchId}/resume`),

  bloodProfile: (orgId: string, branchId: string) =>
    apiClient.get<{ profile: BloodProfile; options: BloodBankOptions }>(`${base}/workspace/${orgId}/branches/${branchId}/blood-profile`).then((r) => r.data),

  updateBloodProfile: (orgId: string, branchId: string, body: Record<string, unknown>) =>
    apiClient.put<{ profile: BloodProfile }>(`${base}/workspace/${orgId}/branches/${branchId}/blood-profile`, body).then((r) => r.data.profile),

  /** Without a branch: the times of the whole blood bank. */
  requestTimes: (orgId: string, branchId?: string) =>
    apiClient.get<RequestTimes>(`${base}/workspace/${orgId}/blood-requests/settings`, { params: branchId ? { branchId } : {} }).then((r) => r.data),

  /** `null` goes back to the usual time. */
  updateRequestTimes: (orgId: string, values: Record<string, number | null>, branchId?: string) =>
    apiClient.put<RequestTimes>(`${base}/workspace/${orgId}/blood-requests/settings`, { values }, { params: branchId ? { branchId } : {} }).then((r) => r.data),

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

  uploadFile: (id: string, kind: RequestFileKind, file: PickedFile, onProgress?: OnProgress) => {
    const form = new FormData();
    form.append("file", { uri: file.uri, name: file.name, type: file.mimeType } as any);
    return apiClient
      .put<{ request: OrganizationRequest }>(`${base}/requests/${id}/files/${kind}`, form, {
        headers: { "Content-Type": "multipart/form-data" },
        transformRequest: (body) => body,
        timeout: 60000,
        ...progressOf(onProgress),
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
