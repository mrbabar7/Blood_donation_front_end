// Asking a blood bank for blood, and answering it (server routes/bloodRequestRouter.js and
// routes/bloodRequestStaffRouter.js). Every change carries a key, like the blood stock.
import { apiClient } from "./client";

export type BloodRequestStatus =
  | "sent" | "checking" | "needs_info" | "held" | "ready"
  | "collected" | "cancelled" | "not_provided" | "not_answered" | "not_collected";
export type BloodRequestStage = "request" | "reservation" | "closed";
export type Urgency = "urgent" | "planned";
export type BloodQuestion = { text: string; askedAt: string; answer: string; answeredAt: string | null };
export type BloodRequestStep = { type: string; status: BloodRequestStatus; at: string; by: "requester" | "staff" | "system"; byName?: string; reason?: string; note?: string; units?: number };

type Common = {
  id: string;
  number: string;
  branchId: string;
  bloodGroup: string;
  component: string;
  units: number;
  urgency: Urgency;
  neededOn: string;
  status: BloodRequestStatus;
  open: boolean;
  stage: BloodRequestStage;
  sentAt: string;
  openedAt: string | null;
  heldUnits: number;
  heldComponent: string;
  holdUntil: string | null;
  collectedUnits: number;
  closedAt: string | null;
  closedReason: string;
};
export type MyBloodRequest = Common & {
  organizationId: string;
  bankName: string;
  branchName: string;
  contactName: string;
  contactPhone: string;
  hospital: string;
  questions: BloodQuestion[];
  /** The 4 digits to show at the counter, while blood is held. */
  code: string;
  closedNote: string;
  history: BloodRequestStep[];
  canCancel: boolean;
  canEditContact: boolean;
  canAnswer: boolean;
  place: { name: string; phone: string; city: string; address: string; location: { latitude: number | null; longitude: number | null } | null; open24h: boolean; openMinutes: number | null; closeMinutes: number | null; operatingDays: string[] } | null;
};
export type StaffAction = "open" | "ask" | "hold" | "ready" | "change" | "extend" | "handover" | "decline";
/** The contact fields are missing for staff who may only see what blood is needed. */
export type StaffBloodRequest = Common & {
  dueAt: string | null;
  heldAt: string | null;
  actions: StaffAction[];
  contactName?: string;
  contactPhone?: string;
  hospital?: string;
  questions?: BloodQuestion[];
  closedNote?: string;
  collectedBy?: "" | "code" | "other";
  history?: BloodRequestStep[];
};
export type RequestTab = "waiting" | "needs_info" | "held" | "ready" | "closed";
export type StaffRequestList = {
  items: StaffBloodRequest[];
  page: number;
  hasMore: boolean;
  canManage: boolean;
  counts: Record<Exclude<RequestTab, "closed">, number>;
  /** Requests that ended today. */
  today: { collected: number; declined: number };
};
export type RequestBag = { id: string; number: number; bagNumber: string; component: string; expiresAt: string; batchId: string; reference: string };
export type StaffRequestDetail = { request: StaffBloodRequest; bags: RequestBag[]; holdMinutes: number; maxHoldMinutes: number; declineReasons: string[] };

export type ReportLine = { key: string; n: number };
export type BankReport = {
  days: number;
  since: string;
  requests: {
    received: number; open: number; collected: number; notProvided: number; notAnswered: number; notCollected: number; cancelled: number;
    medianAnswerMinutes: number | null;
    groups: ReportLine[];
    notProvidedReasons: ReportLine[];
  };
  bags: { received: number; issued: number; discarded: number; expired: number };
};

const keyed = (key: string) => ({ headers: { "Idempotency-Key": key } });
const own = "/blood-requests";
type Mine = { request: MyBloodRequest };

/** For the person who asks. */
export const bloodRequestApi = {
  create: (body: Record<string, unknown>, key: string) => apiClient.post<Mine>(own, body, keyed(key)).then((r) => r.data.request),
  mine: (show: "open" | "closed", page = 1) =>
    apiClient.get<{ items: MyBloodRequest[]; hasMore: boolean }>(own, { params: { show, page } }).then((r) => r.data),
  get: (id: string) => apiClient.get<Mine>(`${own}/${id}`).then((r) => r.data.request),
  cancel: (id: string, key: string) => apiClient.post<Mine>(`${own}/${id}/cancel`, {}, keyed(key)).then((r) => r.data.request),
  answer: (id: string, answer: string, key: string) => apiClient.post<Mine>(`${own}/${id}/answer`, { answer }, keyed(key)).then((r) => r.data.request),
  editContact: (id: string, body: Record<string, unknown>, key: string) => apiClient.put<Mine>(`${own}/${id}/contact`, body, keyed(key)).then((r) => r.data.request),
};

const base = (orgId: string) => `/organizations/workspace/${orgId}/blood-requests`;
const PATH: Record<StaffAction, string> = { open: "open", ask: "ask", hold: "hold", ready: "ready", change: "bags", extend: "extend", handover: "handover", decline: "decline" };

/** For the blood bank's staff. */
export const staffBloodRequestApi = {
  list: (orgId: string, { branchId, tab = "waiting", page = 1 }: { branchId?: string | null; tab?: RequestTab; page?: number } = {}) =>
    apiClient.get<StaffRequestList>(base(orgId), { params: { tab, page, ...(branchId ? { branchId } : {}) } }).then((r) => r.data),
  get: (orgId: string, id: string) => apiClient.get<StaffRequestDetail>(`${base(orgId)}/${id}`).then((r) => r.data),
  report: (orgId: string, { branchId, days }: { branchId?: string; days: number }) =>
    apiClient.get<{ report: BankReport }>(`${base(orgId)}/report`, { params: { days, ...(branchId ? { branchId } : {}) } }).then((r) => r.data.report),
  bagsFor: (orgId: string, id: string, params: { component?: string; minutes?: number } = {}) =>
    apiClient.get<{ bags: RequestBag[]; more: boolean }>(`${base(orgId)}/${id}/bags`, { params }).then((r) => r.data),
  act: (orgId: string, id: string, action: StaffAction, body: Record<string, unknown>, key: string) =>
    apiClient.post<{ request: StaffBloodRequest }>(`${base(orgId)}/${id}/${PATH[action]}`, body, keyed(key)).then((r) => r.data.request),
};
