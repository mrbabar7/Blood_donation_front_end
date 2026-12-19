import { apiClient } from "./client";
import { shareRequest } from "./requestSharing";
import type { RequestStatus } from "../utils/requestLifecycle";

// Maps to routes/donorRoutes.js
export const donorApi = {
  checkStatus: (opts?: { fresh?: boolean }) =>
    shareRequest("donor:status", () => apiClient.get("/donors/status"), { fresh: opts?.fresh }),
  register: (payload: {
    fullName: string;
    age: number;
    gender: string;
    bloodType: string;
    mobileNumber: string;
    province: string;
    district: string;
    location?: { latitude: number; longitude: number };
    // VOLUNTARY (فی سبیل اللہ) or COMPENSATION (معاوضہ / سفری خرچ). Range: 500|1000|1500|2000.
    donorType?: "VOLUNTARY" | "COMPENSATION";
    compensationRange?: string | null;
  }) => apiClient.post("/donors/register", payload),

  // Real, existing backend endpoint (routes/donorRoutes.js: PUT /donors/update-profile)
  // — accepts any subset of donor fields. Powers Edit Profile, Notification
  // Preferences, and Privacy & Data all through this one call.
  updateProfile: (payload: Record<string, any>) => apiClient.put("/donors/update-profile", payload),

  // Removes only the Donor document (routes/donorRoutes.js: DELETE
  // /donors/delete-profile) — the user's account/login stays intact, unlike
  // deleteAccount below which removes both. Powers "Delete donor profile" on
  // Edit Profile.
  deleteProfile: () => apiClient.delete("/donors/delete-profile"),
  deleteAccount: () => apiClient.delete("/donors/delete-account"),

  // `limit` (optional, server caps it at 300) asks for only the newest N - Donor Home shows 2
  // completed cards and does not need the whole history.
  myIncomingRequests: (status: "ALL" | RequestStatus = "ALL", opts?: { fresh?: boolean; limit?: number }) =>
    shareRequest(
      `donor:my-requests:${status}:${opts?.limit ?? "all"}`,
      () => apiClient.get(`/donors/my-requests`, { params: opts?.limit ? { status, limit: opts.limit } : { status } }),
      { fresh: opts?.fresh },
    ),

  // One server-side page of ONE donor Requests tab (10 per page, newest first). No cursor = the
  // first page, which also returns the three tab totals (`counts`); later pages pass the previous
  // response's `pagination.nextCursor`.
  myIncomingRequestsPage: (opts: { tab: "waiting" | "accepted" | "history"; limit: number; cursor?: string | null; fresh?: boolean }) =>
    opts.cursor
      ? apiClient.get(`/donors/my-requests`, { params: { tab: opts.tab, limit: opts.limit, cursor: opts.cursor } })
      : shareRequest(
          `donor:my-requests:page:${opts.tab}:${opts.limit}`,
          () => apiClient.get(`/donors/my-requests`, { params: { tab: opts.tab, limit: opts.limit } }),
          { fresh: opts.fresh },
        ),

  acceptRequest: (requestId: string) => apiClient.put(`/donors/accept/${requestId}`),
  rejectRequest: (requestId: string) => apiClient.put(`/donors/reject/${requestId}`),
  // Donor confirms they physically gave the blood — starts the seeker's
  // 3-day confirmation window before the chat is auto-deleted. Maps to
  // donorController/markDonated.js.
  markDonated: (requestId: string) => apiClient.put(`/donors/mark-donated/${requestId}`),
  // Donation lifecycle (donor side). "Donation Started" needs the seeker's lock; the
  // server lets only ONE start per donor at a time (409 DONOR_BUSY otherwise).
  startDonation: (requestId: string) => apiClient.put(`/donors/start-donation/${requestId}`),
  // "Send Reminder to Seeker" while the seeker's answer is Not Yet. The SERVER enforces the
  // 10-minute cooldown (HTTP 429 NUDGE_COOLDOWN with retryAfterSec / nextNudgeAt).
  nudgeSeeker: (requestId: string) => apiClient.post(`/donors/requests/${requestId}/nudge-seeker`),
  // Hide an expired card from THIS donor's list only (the request itself is never deleted).
  dismissRequest: (requestId: string) => apiClient.post(`/donors/requests/${requestId}/dismiss`),
  // "I can't donate at this time" + a friendly message. Not an allegation.
  cannotDonate: (requestId: string, message: string) =>
    apiClient.put(`/donors/cannot-donate/${requestId}`, { message }),

  notifications: () => apiClient.get("/donors/notifications/get-all"),
  // One page of the inbox, newest first. The first page (no cursor) also carries `unreadCount`, the
  // user's TOTAL unread, so the badge is right even when unread items are on pages not loaded yet.
  notificationsPage: (opts: { limit: number; cursor?: string | null }) =>
    apiClient.get("/donors/notifications/get-all", {
      params: opts.cursor ? { limit: opts.limit, cursor: opts.cursor } : { limit: opts.limit },
    }),
  // Marks every unread notification as read on the server (not just the loaded ones).
  markAllNotificationsRead: () => apiClient.post("/donors/notifications/read-all"),
  markNotificationRead: (id: string) => apiClient.post(`/donors/notifications/${id}/read`),
  // Opening / acting on a request: clear every unread notification about it (idempotent).
  markNotificationsReadForRequest: (requestId: string) =>
    apiClient.post(`/donors/notifications/by-request/${requestId}/read`),
  // Authoritative, access-checked lookup used by notification deep links (404 = missing or not yours).
  requestContext: (requestId: string, role?: "donor" | "seeker") =>
    apiClient.get(`/donors/requests/${requestId}/context`, role ? { params: { role } } : undefined),
  deleteNotification: (id: string) => apiClient.delete(`/donors/notifications/${id}/delete`),
  // Selection-mode bulk delete (backend: POST /donors/notifications/delete-many).
  deleteNotifications: (ids: string[]) => apiClient.post("/donors/notifications/delete-many", { ids }),
  // Clears every notification of the signed-in user (backend treats id "all" specially).
  deleteAllNotifications: () => apiClient.delete("/donors/notifications/all/delete"),

  verifyCard: (donorId: string) => apiClient.get(`/donors/verify/${donorId}`),
};
