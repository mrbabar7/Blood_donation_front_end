// New Request Lifecycle API (engine "v2"). Grows step by step in Phase 1.
// The app follows the server's answer to decide which engine to use (blocker TB-5):
// while the REQUEST_LIFECYCLE_V2 switch is off the server answers "legacy" and every
// other /v2 endpoint answers 404, so nothing changes for users.
import { apiClient } from "./client";
import type { LcCardView } from "../utils/lifecycleCardModel";

export type RequestEngine = "legacy" | "v2";

export type CreateSimpleRequestBody = {
  method: "simple";
  donorId: string;
  bloodGroup: string;
  validity: { hours: number | null; unlimited: boolean };
  notes?: string;
  addressId?: string;
  seekerName?: string;
  seekerPhone?: string;
  location?: { province: string; city: string; addressLine: string };
};

type CardAnswer = { success: boolean; card: LcCardView; next?: string[] };

/**
 * One key per user intent (one tap). A retry of the same intent reuses the key, so
 * the server never creates a second request or applies an action twice (Q-SYS-2).
 */
export const newIdempotencyKey = () =>
  `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

const keyed = (key: string) => ({ headers: { "Idempotency-Key": key } });

// Step 8: Requests Active / History and the Home dock (server-decided, D-55 B).
export type LcListItem = LcCardView & { needsYou: boolean; historyGroup: string | null };
export type LcListPage = {
  success: boolean;
  tab: "active" | "history";
  chip: string;
  sort: string;
  tabs: { active: number; history: number };
  chips: { chip: string; count: number }[];
  total: number;
  items: LcListItem[];
  nextCursor: string | null;
  eligibility?: LcEligibility | null;
};
export type LcListQuery = {
  role: "seeker" | "donor";
  tab: "active" | "history";
  chip?: string | null;
  sort?: string | null;
  method?: string;
  days?: number | null;
  /** Pick dates (G.4): YYYY-MM-DD, inclusive. */
  from?: string | null;
  to?: string | null;
  /** Search box (G.1): name, city or blood group. */
  q?: string | null;
  cursor?: string | null;
  limit?: number;
};
export type LcHomeSummary = {
  success: boolean;
  role: "seeker" | "donor";
  activeCount: number;
  needsYouCount: number;
  top: LcListItem | null;
  needsYou: string[];
  commitment: LcListItem | null;
  groups: { needs_you: LcListItem[]; in_progress: LcListItem[]; on_hold: LcListItem[] };
  tiles: { needs_reply: number; waiting_on_seeker: number; on_hold: number; completed: number } | null;
  /** Completed cards of this role (Seeker Home "Fulfilled"). */
  completedCount?: number;
  /** Donor eligibility strip (G.1, E); null for seekers. */
  eligibility?: LcEligibility | null;
};

export type LcEligibility = {
  eligible: boolean;
  restingUntil: string | null;
  lastDonationDate: string | null;
  available: boolean;
  committed: boolean;
  restrictedUntil: string | null;
};

const listParams = (q: LcListQuery) => {
  const p: Record<string, string> = { role: q.role, tab: q.tab };
  if (q.chip) p.chip = q.chip;
  if (q.sort) p.sort = q.sort;
  if (q.method) p.method = q.method;
  if (q.days) p.days = String(q.days);
  if (q.from) p.from = `${q.from}T00:00:00+05:00`;
  if (q.to) p.to = `${q.to}T23:59:59+05:00`;
  if (q.q) p.q = q.q;
  if (q.cursor) p.cursor = q.cursor;
  if (q.limit) p.limit = String(q.limit);
  return p;
};

// ------------------------------------------------------------------ Streak Parent Campaign (FD 11; H)
export type LcCampaignUnit = {
  id: string;
  number: number;
  state: "filled" | "in_progress" | "open";
  offerUntil: string | null;
  current: LcCardView | null;
  attempts: { number: number; cardId: string; donorId: string; createdAt: string | null; stage: string | null; final: { status: string; at: string | null } | null }[];
  removable: boolean;
};
export type LcCampaign = {
  id: string;
  method: "streak";
  bloodGroup: string;
  status: "active" | "awaiting_decision" | "closing" | "fulfilled" | "partially_fulfilled" | "not_fulfilled";
  unitsTotal: number;
  counts: { completed: number; in_progress: number; open: number };
  cd: string | null;
  unlimited: boolean;
  decisionDueAt: string | null;
  checkIn: { nextAt: string | null; promptedAt: string | null; prompts: number } | null;
  endedAt: string | null;
  finalAt: string | null;
  location: { city: string; province: string } | null;
  notes: string;
  createdAt: string | null;
  units: LcCampaignUnit[];
  version: number;
  allowed: {
    extend: boolean;
    makeUnlimited: boolean;
    end: boolean;
    adjust: boolean;
    increase: boolean;
    increaseReason: string | null;
    decrease: boolean;
    findAnother: boolean;
    findAnotherReason: string | null;
    checkIn: boolean;
  };
};
export type LcSuggestedDonor = {
  _id: string;
  fullName: string;
  bloodType: string;
  district: string;
  province: string;
  lifecycle: { openCardId: null; rejectionBlockUntil: null; pending: number; accepted: number; open: number; seekability: number | null };
};
export type CreateStreakBody = { method: "streak"; bloodGroup: string; units: number; date?: string | null; donorIds: string[]; notes?: string; addressId?: string };
type CampaignAnswer = { success: boolean; campaign: LcCampaign; renewed?: number; addedUnitIds?: string[]; removedUnitIds?: string[] };

// ------------------------------------------------------------------ Appointment (FD 10; I)
export type LcAppointmentUnit = {
  id: string;
  number: number;
  state: "filled" | "in_progress" | "open";
  cards: LcCardView[];
  attempts: LcCampaignUnit["attempts"];
};
export type LcAppointment = {
  id: string;
  method: "appointment";
  bloodGroup: string;
  date: string;
  cutoff: string;
  chooseOpensAt: string;
  dateEnd: string;
  multiUnit: boolean;
  unitsTotal: number;
  counts: { completed: number; in_progress: number; open: number };
  location: { city: string; province: string } | null;
  notes: string;
  createdAt: string | null;
  units: LcAppointmentUnit[];
  version: number;
  allowed: { changeDate: boolean; changeDateReason: string | null; findAnother: boolean; findAnotherReason: string | null };
};
export type CreateAppointmentBody = { method: "appointment"; bloodGroup: string; date: string; units: number; donorIds: string[]; notes?: string; addressId?: string };

export const requestsV2Api = {
  createAppointment: (body: CreateAppointmentBody, key: string) =>
    apiClient.post<{ success: boolean; request: { id: string }; card: LcCardView; sent: string[]; skipped: { donorId: string; code: string }[]; appointment: LcAppointment }>("/v2/requests", body, keyed(key)),
  getAppointment: (requestId: string) => apiClient.get<{ success: boolean; appointment: LcAppointment }>(`/v2/appointments/${requestId}`),
  changeAppointmentDate: (requestId: string, date: string, version: number, key: string) =>
    apiClient.post<{ success: boolean; appointment: LcAppointment }>(`/v2/appointments/${requestId}/date`, { date, version }, keyed(key)),
  findAppointmentDonor: (requestId: string, unitId: string, donorId: string, key: string) =>
    apiClient.post<CardAnswer>(`/v2/appointments/${requestId}/units/${unitId}/donor`, { donorId }, keyed(key)),
  createStreak: (body: CreateStreakBody, key: string) =>
    apiClient.post<{ success: boolean; request: { id: string }; sent: string[]; skipped: { donorId: string; code: string }[]; campaign: LcCampaign }>("/v2/requests", body, keyed(key)),
  getCampaign: (requestId: string) => apiClient.get<CampaignAnswer>(`/v2/campaigns/${requestId}`),
  campaignAction: (requestId: string, action: string, body: Record<string, unknown>, key: string) =>
    apiClient.post<CampaignAnswer>(`/v2/campaigns/${requestId}/actions/${action}`, body, keyed(key)),
  findAnotherDonor: (requestId: string, unitId: string, donorId: string, key: string) =>
    apiClient.post<CardAnswer>(`/v2/campaigns/${requestId}/units/${unitId}/donor`, { donorId }, keyed(key)),
  suggestions: (q: { requestId?: string; bloodGroup?: string; city?: string; count: number; skip?: number; exclude?: string[] }) =>
    apiClient.get<{ success: boolean; donors: LcSuggestedDonor[]; total: number; nextSkip: number | null }>("/v2/suggestions", {
      params: { ...q, exclude: q.exclude && q.exclude.length ? q.exclude.join(",") : undefined },
    }),
  listCards: (q: LcListQuery) => apiClient.get<LcListPage>("/v2/cards", { params: listParams(q) }),
  reportProblem: (cardId: string, text: string, key: string) =>
    apiClient.post<{ success: boolean; ticketId: string }>(`/v2/cards/${cardId}/problem-report`, { text }, keyed(key)),
  home: (role: "seeker" | "donor") => apiClient.get<LcHomeSummary>("/v2/home", { params: { role } }),
  engine: () => apiClient.get<{ success: boolean; engine: RequestEngine }>("/v2/engine"),
  createRequest: (body: CreateSimpleRequestBody, key: string) =>
    apiClient.post<CardAnswer & { request: { id: string; unitId: string } }>("/v2/requests", body, keyed(key)),
  editRequest: (requestId: string, body: { notes?: string; addressId?: string; version?: number }) =>
    apiClient.patch(`/v2/requests/${requestId}`, body),
  addDonor: (requestId: string, donorId: string, key: string) =>
    apiClient.post<CardAnswer>(`/v2/requests/${requestId}/donors`, { donorId }, keyed(key)),
  releaseAll: (key: string) => apiClient.post<{ success: boolean; released: string[] }>("/v2/donor/release-all", {}, keyed(key)),
  getCard: (cardId: string) => apiClient.get<CardAnswer>(`/v2/cards/${cardId}`),
  // Needs Attention evidence, Admin outcome appeals and restrictions (G.7, G.8)
  addEvidence: (cardId: string, file: { uri: string; name: string; type: string }, key: string) => {
    const form = new FormData();
    form.append("file", file as any);
    return apiClient.post<{ success: boolean; evidenceId: string }>(`/v2/cards/${cardId}/evidence`, form, {
      ...keyed(key),
      headers: { ...keyed(key).headers, "Content-Type": "multipart/form-data" },
      timeout: 60000,
    });
  },
  appeal: (cardId: string, reason: string, key: string) => apiClient.post<{ success: boolean }>(`/v2/cards/${cardId}/appeal`, { reason }, keyed(key)),
  restrictions: () => apiClient.get<{ success: boolean; restrictions: { id: string; role: string; until: string; appeal: { status: string } | null }[] }>("/v2/restrictions"),
  appealRestriction: (restrictionId: string, reason: string, key: string) =>
    apiClient.post<{ success: boolean }>(`/v2/restrictions/${restrictionId}/appeal`, { reason }, keyed(key)),
  act: (cardId: string, action: string, body: { version: number; reason?: string; details?: string }, key: string) =>
    apiClient.post<CardAnswer>(`/v2/cards/${cardId}/actions/${action}`, body, keyed(key)),
};

/** Any failure (offline, old server, 404) means the legacy engine. */
export async function fetchRequestEngine(): Promise<RequestEngine> {
  try {
    const res = await requestsV2Api.engine();
    return res.data?.engine === "v2" ? "v2" : "legacy";
  } catch {
    return "legacy";
  }
}

/** The server's refusal: its code and, for "This request has changed", the live card. */
export function lifecycleRefusal(err: any): { code: string | null; card: LcCardView | null } {
  const data = err?.response?.data;
  return { code: data?.code ?? null, card: data?.card ?? null };
}
