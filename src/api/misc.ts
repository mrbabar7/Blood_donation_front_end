import { apiClient } from "./client";
import { ttlCached } from "./requestSharing";

// Maps to routes/authRouter.js (contact) and routes/reviewRouter.js
export const miscApi = {
  sendContactMessage: (payload: { name: string; email: string; subject: string; message: string }) =>
    apiClient.post("/auth/contact", payload),

  getReviews: () => apiClient.get("/reviews"),
  // Cursor-paginated, newest first. The first page (no cursor) also carries the
  // summary over all published reviews: avgRating, count and distribution.
  getReviewsPage: (params: { limit: number; cursor?: string | null }) =>
    apiClient.get("/reviews", { params: { limit: params.limit, ...(params.cursor ? { cursor: params.cursor } : {}) } }),
  submitReview: (payload: { role: "donor" | "seeker" | "hospital"; rating: number; comment: string; city?: string }) =>
    apiClient.post("/reviews", payload),
  // The signed-in account's own review (one per account). Edit/delete only ever
  // touch that review — the backend scopes them to the authenticated user.
  getMyReview: () => apiClient.get("/reviews/mine"),
  updateMyReview: (payload: { rating: number; comment: string }) => apiClient.put("/reviews/mine", payload),
  deleteMyReview: () => apiClient.delete("/reviews/mine"),

  // What Admin set under App control: support details, and which parts of the app are on.
  getAppConfig: () =>
    apiClient.get<{ config?: { supportEmail?: string; supportHours?: string; supportChatEnabled?: boolean; reviewsEnabled?: boolean } }>("/app-config"),

  getStats: () => apiClient.get("/stats"),

  // Public, rarely-changing list that 7 screens / sheets read: fetched once per 10 minutes
  // and shared (a failure is never cached, so the next caller retries).
  getRegions: () => ttlCached("regions", 10 * 60_000, () => apiClient.get("/regions")),

  // Real CMS content (admin dashboard's Content (CMS) screen writes these).
  // Falls back to bundled copy in each screen if nothing's been published yet.
  getPage: (slug: string) => apiClient.get<{ success: boolean; page: { title: string; contentEn: string; contentUr: string; updatedAt?: string } }>(`/pages/${slug}`),
};
