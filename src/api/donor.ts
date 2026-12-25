import { apiClient } from "./client";
import { shareRequest } from "./requestSharing";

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
  deleteNotification: (id: string) => apiClient.delete(`/donors/notifications/${id}/delete`),
  // Selection-mode bulk delete (backend: POST /donors/notifications/delete-many).
  deleteNotifications: (ids: string[]) => apiClient.post("/donors/notifications/delete-many", { ids }),
  // Clears every notification of the signed-in user (backend treats id "all" specially).
  deleteAllNotifications: () => apiClient.delete("/donors/notifications/all/delete"),

  verifyCard: (donorId: string) => apiClient.get(`/donors/verify/${donorId}`),
};
