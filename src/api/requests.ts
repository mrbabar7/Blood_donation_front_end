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

export const requestsV2Api = {
  engine: () => apiClient.get<{ success: boolean; engine: RequestEngine }>("/v2/engine"),
  createRequest: (body: CreateSimpleRequestBody, key: string) =>
    apiClient.post<CardAnswer & { request: { id: string; unitId: string } }>("/v2/requests", body, keyed(key)),
  editRequest: (requestId: string, body: { notes?: string; addressId?: string; version?: number }) =>
    apiClient.patch(`/v2/requests/${requestId}`, body),
  addDonor: (requestId: string, donorId: string, key: string) =>
    apiClient.post<CardAnswer>(`/v2/requests/${requestId}/donors`, { donorId }, keyed(key)),
  releaseAll: (key: string) => apiClient.post<{ success: boolean; released: string[] }>("/v2/donor/release-all", {}, keyed(key)),
  getCard: (cardId: string) => apiClient.get<CardAnswer>(`/v2/cards/${cardId}`),
  act: (cardId: string, action: string, body: { version: number; reason?: string }, key: string) =>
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
