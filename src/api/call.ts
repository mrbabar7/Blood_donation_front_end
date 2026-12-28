import { apiClient } from "./client";
import type { CallView } from "../calls/types";

/** How a call went, from this person's side. */
export type CallOutcome = "answered" | "missed" | "declined" | "busy" | "no_answer" | "cancelled" | "failed" | "ringing" | "ongoing";

export type CallHistoryItem = {
  _id: string;
  kind: "personal" | "support";
  requestId?: string;
  otherUserId?: string;
  otherName?: string;
  otherProfilePicture?: string;
  /** The other person has no account any more: nobody to call back. */
  otherDeleted?: boolean;
  /** Support calls: who answered. */
  agentName?: string;
  direction: "incoming" | "outgoing";
  outcome: CallOutcome;
  durationSeconds: number;
  createdAt: string;
  updatedAt: string;
};
type Page = { success: boolean; calls: CallHistoryItem[]; pagination: { hasMore: boolean; nextCursor: string | null } };
type CallAnswer = { success: boolean; answered?: boolean; call?: CallView };

// Maps to routes/callRouter.js
export const callApi = {
  /** `key` belongs to one press of the call button, so repeating the request never calls twice. */
  start: (body: { requestId: string; toUserId: string; key: string }) => apiClient.post<CallAnswer>("/calls", body, { timeout: 10_000 }),
  state: (id: string) => apiClient.get<CallAnswer>(`/calls/${id}/state`, { timeout: 6000 }),
  accept: (id: string) => apiClient.post<CallAnswer>(`/calls/${id}/accept`, undefined, { timeout: 8000 }),
  end: (id: string) => apiClient.post<CallAnswer>(`/calls/${id}/end`, undefined, { timeout: 8000 }),
  /** Both hear each other now: the length of the call counts from here. */
  connected: (id: string) => apiClient.post<CallAnswer>(`/calls/${id}/connected`, undefined, { timeout: 8000 }),
  /** Lets this phone ring while the app is closed. `key` is null when the phone has one already. */
  registerDevice: (body: { fcmToken?: string; voipToken?: string; platform: string; hasKey: boolean }) =>
    apiClient.post<{ success: boolean; sessionId: string; key: string | null }>("/calls/device", body),
  // Per-user, time-limited STUN/TURN servers (see services/iceConfigService.js on the backend).
  iceConfig: () => apiClient.get<{ success: boolean; iceServers: unknown }>("/calls/ice-config", { timeout: 3000 }),
  missed: () => apiClient.get<{ success: boolean; digest: { total: number; at: number } }>("/calls/missed"),
  missedSeen: (before: number) => apiClient.post("/calls/missed/seen", { before }),
  /** One page, newest first. Pass the previous page's `nextCursor` for older ones. */
  getHistoryPage: (opts: { limit: number; cursor?: string | null; missed?: boolean }) =>
    apiClient.get<Page>("/calls/history", { params: { limit: opts.limit, ...(opts.cursor ? { cursor: opts.cursor } : {}), ...(opts.missed ? { missed: 1 } : {}) } }),
  // Per-user hide: removes the call from THIS user's history only.
  deleteCall: (id: string) => apiClient.delete<{ success: boolean }>(`/calls/${id}`),
  // "Clear all": hides every finished call from this user's history.
  clearHistory: () => apiClient.delete<{ success: boolean }>("/calls"),
};
