// A blood bank's stock, bag by bag (server routes/bloodStockRouter.js). Every change carries
// a key, so sending it again after a lost connection never counts bags twice.
import { apiClient } from "./client";

export type BagState = "testing" | "free" | "held" | "issued" | "expired" | "discarded" | "transferred";
export type StockLine = { bloodGroup: string; component: string; free: number; held: number; testing: number; expiringSoon: number };
export type StockTotals = { free: number; held: number; testing: number; expiringSoon: number };
export type StockBranch = {
  id: string;
  name: string;
  isMain: boolean;
  stock: StockLine[];
  canUpdate: boolean;
  totals: StockTotals;
  lastChangeAt: string | null;
  lastCheck: { at: string; problems: number } | null;
};
export type StockOverview = {
  bloodGroups: string[];
  components: string[];
  sources: string[];
  discardReasons: string[];
  usualShelfLifeDays: Record<string, number>;
  expiringDays: number;
  maxUnits: number;
  canUpdate: boolean;
  branches: StockBranch[];
};
export type Batch = {
  id: string;
  branchId: string;
  bloodGroup: string;
  component: string;
  unitsReceived: number;
  collectedOn: string;
  expiresOn: string;
  expiresTime: string;
  expiresAt: string;
  reference: string;
  source: string;
  sourceName: string;
  note: string;
  receivedAt: string;
  counts: Record<BagState, number>;
};
export type Bag = { id: string; number: number; bagNumber: string; state: BagState; stateAt: string; reason: string; expiresAt: string };
export type StockOperation = {
  id: string;
  type: string;
  units: number;
  bloodGroup: string;
  component: string;
  batchId: string | null;
  otherBranchId: string | null;
  reason: string;
  note: string;
  by: string;
  byStaff: boolean;
  at: string;
};
export type BagStep = { from: BagState | null; to: BagState; branchId: string; reason: string; note: string; by: string; byStaff: boolean; at: string };
export type BatchAction = "clear" | "back-to-testing" | "discard" | "transfer";

const base = (orgId: string) => `/organizations/workspace/${orgId}/blood-stock`;
const keyed = (key: string) => ({ headers: { "Idempotency-Key": key } });

export const bloodStockApi = {
  overview: (orgId: string) => apiClient.get<StockOverview>(base(orgId)).then((r) => r.data),

  batches: (orgId: string, params: { branchId: string; bloodGroup?: string; component?: string; show?: "current" | "expiring" | "all"; q?: string; page?: number }) =>
    apiClient.get<{ items: Batch[]; page: number; hasMore: boolean }>(`${base(orgId)}/batches`, { params }).then((r) => r.data),

  batch: (orgId: string, batchId: string) => apiClient.get<{ batch: Batch; units: Bag[] }>(`${base(orgId)}/batches/${batchId}`).then((r) => r.data),

  bagHistory: (orgId: string, unitId: string) => apiClient.get<{ history: BagStep[] }>(`${base(orgId)}/units/${unitId}`).then((r) => r.data.history),

  history: (orgId: string, params: { branchId: string; before?: string }) =>
    apiClient.get<{ items: StockOperation[]; hasMore: boolean }>(`${base(orgId)}/history`, { params }).then((r) => r.data),

  receive: (orgId: string, body: Record<string, unknown>, key: string) =>
    apiClient.post<{ batch: Batch }>(`${base(orgId)}/batches`, body, keyed(key)).then((r) => r.data.batch),

  act: (orgId: string, batchId: string, action: BatchAction, body: Record<string, unknown>, key: string) =>
    apiClient.post<{ batch: Batch; changed: number }>(`${base(orgId)}/batches/${batchId}/${action}`, body, keyed(key)).then((r) => r.data),
};
