import { apiClient } from "./client";

// Hospitals (server: services/organizations/hospitalCare.js and careRequests.js).
// Staff calls live under the organization workspace; patients' calls under
// /organizations/hospital-requests; the public care page and catalogue need no sign-in.
// The server checks every role and branch.

const base = "/organizations";

export type ServiceMode = "appointment" | "bed" | "enquiry" | "emergency";
export type Availability = "available" | "limited" | "unavailable";
export type BedKind = "general" | "emergency" | "icu" | "ccu" | "nicu" | "isolation" | "ventilator";
export type PreferredWindow = "morning" | "afternoon" | "evening" | "any";

export type CareService = {
  id: string;
  key: string;
  name: string;
  mode: ServiceMode;
  bed: BedKind | "";
  description: string;
  feeMin: number | null;
  feeMax: number | null;
  needsReferral: boolean;
  accepting: boolean;
  availability: Availability;
  availabilityNote: string;
  availabilityAt: string | null;
  customName?: string;
};

export type Department = {
  id: string;
  branchId: string;
  key: string;
  name: string;
  phone: string;
  headName: string;
  hours: string;
  services: CareService[];
  customName?: string;
  revision?: number;
  updatedAt?: string;
};

export type Beds = {
  beds: { kind: BedKind; label: string; total: number; free: number }[];
  note: string;
  reportedAt: string | null;
  stale: boolean;
  revision?: number;
  updatedByName?: string;
};

export type CareOverview = {
  canManage: boolean;
  canUpdateAvailability: boolean;
  staleHours: number;
  branches: { id: string; name: string; isMain: boolean; status: string; departments: Department[]; beds: Beds }[];
};

export type Catalogue = {
  departments: { key: string; label: string }[];
  services: { key: string; label: string; mode: ServiceMode; bed: BedKind | "" }[];
  beds: { key: BedKind; label: string }[];
  availability: Availability[];
  windows: PreferredWindow[];
};

export type PublicCare = { hospital: { name: string; phone: string }; bookable: boolean; departments: Department[]; beds: Beds | null; staleHours: number };

export type CareStatus = "pending" | "accepted" | "answered" | "completed" | "no_show" | "declined" | "cancelled" | "expired";
export type Patient = { name: string; age: number | null; sex: "female" | "male" | "other" | ""; relation: "self" | "family" | "other" };
type CareBase = {
  id: string;
  departmentName: string;
  serviceKey: string;
  serviceName: string;
  mode: Exclude<ServiceMode, "emergency">;
  bedKind: BedKind | "";
  status: CareStatus;
  patient: Patient;
  contactPhone: string;
  note: string;
  preferredDate: string;
  preferredWindow: PreferredWindow | "";
  hasReferral: boolean;
  scheduledAt: string | null;
  holdUntil: string | null;
  instructions: string;
  answer: string;
  declineReason: string;
  cancelReason: string;
  cancelledBy: "" | "requester" | "staff" | "system";
  staffNote: string;
  expiresAt: string | null;
  history: { status: CareStatus; at: string; by: string; byName: string; note: string }[];
  createdAt: string;
  respondedAt: string | null;
  endedAt: string | null;
  revision: number;
};

export type MyCareRequest = CareBase & {
  listingId: string;
  hospitalName: string;
  branch: { name: string; phone: string; address: string; location: { latitude: number; longitude: number } | null } | null;
  canCancel: boolean;
};

export type StaffCareRequest = CareBase & {
  branchId: string;
  branchName: string;
  departmentId: string;
  serviceId: string;
  requesterName: string;
  respondedByName: string;
  canManage: boolean;
  actions: ("accept" | "decline" | "complete" | "no_show" | "cancel")[];
};

export type CareRequestList = {
  items: StaffCareRequest[];
  hasMore: boolean;
  counts: Partial<Record<CareStatus, number>>;
  declineReasons: string[];
  holdHoursMax: number;
};

const ws = (orgId: string, rest: string) => `${base}/workspace/${orgId}${rest}`;

export const careApi = {
  overview: (orgId: string, branchId?: string | null) =>
    apiClient.get<CareOverview>(ws(orgId, "/care"), { params: branchId ? { branchId } : {} }).then((r) => r.data),
  addDepartment: (orgId: string, body: Record<string, unknown>) =>
    apiClient.post<{ department: Department }>(ws(orgId, "/care/departments"), body).then((r) => r.data.department),
  updateDepartment: (orgId: string, id: string, body: Record<string, unknown>) =>
    apiClient.put<{ department: Department }>(ws(orgId, `/care/departments/${id}`), body).then((r) => r.data.department),
  removeDepartment: (orgId: string, id: string, revision?: number) =>
    apiClient.post<{ removed: boolean; closedRequests: number }>(ws(orgId, `/care/departments/${id}/remove`), { revision }).then((r) => r.data),
  addService: (orgId: string, deptId: string, body: Record<string, unknown>) =>
    apiClient.post<{ department: Department }>(ws(orgId, `/care/departments/${deptId}/services`), body).then((r) => r.data.department),
  updateService: (orgId: string, deptId: string, id: string, body: Record<string, unknown>) =>
    apiClient.put<{ department: Department }>(ws(orgId, `/care/departments/${deptId}/services/${id}`), body).then((r) => r.data.department),
  removeService: (orgId: string, deptId: string, id: string, revision?: number) =>
    apiClient.post<{ department: Department }>(ws(orgId, `/care/departments/${deptId}/services/${id}/remove`), { revision }).then((r) => r.data.department),
  setAvailability: (orgId: string, deptId: string, id: string, availability: Availability, note = "") =>
    apiClient.post<{ department: Department }>(ws(orgId, `/care/departments/${deptId}/services/${id}/availability`), { availability, note }).then((r) => r.data.department),
  setBeds: (orgId: string, branchId: string, body: { beds: { kind: BedKind; total: number; free: number }[]; note?: string; revision?: number }) =>
    apiClient.put<{ beds: Beds }>(ws(orgId, `/care/beds/${branchId}`), body).then((r) => r.data.beds),
  requests: (orgId: string, params: { branchId?: string | null; status?: string; before?: string } = {}) =>
    apiClient
      .get<CareRequestList>(ws(orgId, "/care-requests"), {
        params: { ...(params.branchId ? { branchId: params.branchId } : {}), status: params.status ?? "open", ...(params.before ? { before: params.before } : {}) },
      })
      .then((r) => r.data),
  request: (orgId: string, id: string) => apiClient.get<{ request: StaffCareRequest }>(ws(orgId, `/care-requests/${id}`)).then((r) => r.data.request),
  accept: (orgId: string, id: string, body: { scheduledAt?: string; holdHours?: number; answer?: string; instructions?: string; revision?: number }) =>
    apiClient.post<{ request: StaffCareRequest }>(ws(orgId, `/care-requests/${id}/accept`), body).then((r) => r.data.request),
  decline: (orgId: string, id: string, body: { reason: string; note?: string; revision?: number }) =>
    apiClient.post<{ request: StaffCareRequest }>(ws(orgId, `/care-requests/${id}/decline`), body).then((r) => r.data.request),
  complete: (orgId: string, id: string, revision?: number) =>
    apiClient.post<{ request: StaffCareRequest }>(ws(orgId, `/care-requests/${id}/complete`), { revision }).then((r) => r.data.request),
  noShow: (orgId: string, id: string, revision?: number) =>
    apiClient.post<{ request: StaffCareRequest }>(ws(orgId, `/care-requests/${id}/no-show`), { revision }).then((r) => r.data.request),
  cancel: (orgId: string, id: string, note: string, revision?: number) =>
    apiClient.post<{ request: StaffCareRequest }>(ws(orgId, `/care-requests/${id}/cancel`), { note, revision }).then((r) => r.data.request),
};

export const hospitalPublicApi = {
  care: (listingId: string) => apiClient.get<PublicCare>(`${base}/hospitals/${listingId}/care`).then((r) => r.data),
  catalogue: () => apiClient.get<{ catalogue: Catalogue }>(`${base}/hospitals/catalogue`).then((r) => r.data.catalogue),
};

export const careRequestsApi = {
  create: (body: {
    listingId: string;
    departmentId: string;
    serviceId: string;
    patient: { name: string; age?: number | null; sex?: string; relation?: string };
    contactPhone: string;
    note?: string;
    preferredDate?: string;
    preferredWindow?: PreferredWindow;
    hasReferral?: boolean;
  }) => apiClient.post<{ request: MyCareRequest }>(`${base}/hospital-requests`, body).then((r) => r.data.request),
  mine: () => apiClient.get<{ requests: MyCareRequest[] }>(`${base}/hospital-requests`).then((r) => r.data.requests ?? []),
  get: (id: string) => apiClient.get<{ request: MyCareRequest }>(`${base}/hospital-requests/${id}`).then((r) => r.data.request),
  cancel: (id: string, reason: string) => apiClient.post<{ request: MyCareRequest }>(`${base}/hospital-requests/${id}/cancel`, { reason }).then((r) => r.data.request),
};
