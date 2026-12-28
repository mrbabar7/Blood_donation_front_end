import { apiClient } from "./client";

export type CallHistoryItem = {
  _id: string;
  requestId: string;
  otherUserId: string;
  otherName: string;
  otherProfilePicture?: string;
  /** The other person has no account any more: nobody to call back. */
  otherDeleted?: boolean;
  direction: "incoming" | "outgoing";
  status: "ringing" | "accepted" | "rejected" | "missed" | "busy" | "completed";
  missed: boolean;
  durationSeconds: number;
  createdAt: string;
  // Set by the backend on every row (history fetch and live push alike) so the
  // Calls tab can keep whichever copy of a row is newest. Optional so an older
  // backend that doesn't send it yet still type-checks and works.
  updatedAt?: string;
};

// Payload of the "call:history:update" socket event (services/socketService.js's
// publishCallUpdate): one already-shaped row, from this user's point of view,
// pushed after every create/accept/reject/busy/end/missed of a call.
export type CallHistoryUpdate = { call: CallHistoryItem };

// Backend-authoritative state of ONE call (GET /calls/:id/state). Push payloads
// are only signals; the app asks this before showing / accepting anything.
export type CallStateInfo = {
  callId: string;
  requestId: string;
  callerId: string;
  calleeId: string;
  callerName: string;
  status: CallHistoryItem["status"];
  ringing: boolean;
  expiresAt: string | null;
  remainingMs: number;
};

// Maps to routes/callRouter.js
export const callApi = {
  // Short timeout: used from a headless background handler that must finish fast.
  getState: (id: string, timeout = 3000) =>
    apiClient.get<{ success: boolean; call: CallStateInfo }>(`/calls/${id}/state`, { timeout }),
  // 200 = accepted (or already accepted by this user); 409 {code: CALL_EXPIRED | CALL_NOT_RINGING} = too late.
  accept: (id: string) => apiClient.post<{ success: boolean; changed: boolean; call: CallStateInfo }>(`/calls/${id}/accept`),
  // Tells the server this device has drawn the incoming-call ring, so it skips the visible fallback
  // notification. Fire-and-forget; short timeout because it runs from the headless handler.
  // stage "woke" = the background handler started (diagnostics only); "displayed" = ring is on screen.
  ringAck: (id: string, timeout = 4000, stage: "woke" | "displayed" | "error" = "displayed") =>
    apiClient.post<{ success: boolean }>(`/calls/${id}/ring-ack`, { stage }, { timeout }),
  // Idempotent: declining a call that already ended is a successful no-op.
  decline: (id: string, timeout = 8000) => apiClient.post<{ success: boolean; changed: boolean; status: string }>(`/calls/${id}/decline`, undefined, { timeout }),
  // Per-user, time-limited STUN/TURN servers (see services/iceConfigService.js on the backend).
  iceConfig: () => apiClient.get<{ success: boolean; iceServers: unknown; ttlSec: number }>(`/calls/ice-config`, { timeout: 3000 }),
  getHistory: () => apiClient.get<{ success: boolean; calls: CallHistoryItem[] }>(`/calls/history`),
  // One page, newest first. No cursor = the newest `limit` calls; pass the previous page's
  // `pagination.nextCursor` for the next older page. (An older backend ignores `limit` and returns
  // its whole list without `pagination`, which the client treats as "no more pages".)
  getHistoryPage: (opts: { limit: number; cursor?: string | null }) =>
    apiClient.get<{ success: boolean; calls: CallHistoryItem[]; pagination?: { hasMore: boolean; nextCursor: string | null } }>(
      `/calls/history`,
      { params: opts.cursor ? { limit: opts.limit, cursor: opts.cursor } : { limit: opts.limit } },
    ),
  // Per-user hide: removes the call from THIS user's history only.
  deleteCall: (id: string) => apiClient.delete<{ success: boolean }>(`/calls/${id}`),
  // "Clear all": hides every finished call from this user's history.
  clearHistory: () => apiClient.delete<{ success: boolean }>(`/calls`),
};
