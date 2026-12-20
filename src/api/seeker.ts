import { apiClient } from "./client";
import { shareRequest } from "./requestSharing";
import { isActiveStatus } from "../utils/requestLifecycle";

// Maps to routes/seekerRouter.js
export type LifecycleResult = {
  success: boolean;
  requestId: string;
  status: string;
  request: Record<string, any>;
};

let countsRouteMissing = false;

export const seekerApi = {
  searchDonors: (params: {
    bloodType?: string;
    district?: string;
    province?: string;
    availableOnly?: boolean;
    userLat?: number;
    userLng?: number;
    maxDistanceKm?: number;
    includeCompensation?: boolean;
    // Best-effort province/city reverse-geocoded from userLat/userLng on the
    // client (see src/utils/geo.ts) — lets donors with no saved GPS still be
    // found by a live-location search. Ignored by the backend whenever
    // `province`/`district` above were already explicitly chosen.
    geoProvince?: string;
    geoDistrict?: string;
    page?: number;
    limit?: number;
  }) => apiClient.get("/seeker/search", { params }),

  // Cursor-paginated nearby feed (routes/seekerRouter.js -> /seeker/nearby-donors).
  // `signal` lets the store cancel a superseded request.
  nearbyDonors: (
    params: {
      bloodType?: string;
      availableOnly?: boolean;
      province?: string;
      district?: string;
      userLat?: number;
      userLng?: number;
      maxDistanceKm?: number;
      includeCompensation?: boolean;
      geoProvince?: string;
      geoDistrict?: string;
      limit?: number;
      cursor?: string;
    },
    signal?: AbortSignal,
  ) => apiClient.get("/seeker/nearby-donors", { params, signal }),

  // Exact total for the same filter set as nearbyDonors. Unlike pagination.count,
  // this is the complete matching population, not the number in the current page.
  nearbyDonorCount: (params: {
    bloodType?: string;
    availableOnly?: boolean;
    province?: string;
    district?: string;
    userLat?: number;
    userLng?: number;
    maxDistanceKm?: number;
    includeCompensation?: boolean;
    geoProvince?: string;
    geoDistrict?: string;
  }, signal?: AbortSignal) =>
    apiClient.get<{ success: boolean; count: number }>("/seeker/nearby-donors/count", { params, signal }),

  heroSearch: (params: { bloodType?: string; district?: string; province?: string }) =>
    apiClient.get("/seeker/hero/search", { params }),

  // Shared between the tab badge, the dashboard strip and the Requests tab (see
  // requestSharing.ts); `fresh: true` (pull-to-refresh / Retry) always hits the network.
  // `historyLimit` (optional): all OPEN requests + only the newest N closed ones, with
  // `historyHasMore` / `historyNextBefore` in the response (older servers ignore it and
  // return everything, which the callers treat as "no more").
  myRequests: (opts?: { fresh?: boolean; historyLimit?: number }) =>
    shareRequest(
      `seeker:my-requests:${opts?.historyLimit ?? "all"}`,
      () => apiClient.get("/seeker/my-requests", opts?.historyLimit ? { params: { historyLimit: opts.historyLimit } } : undefined),
      { fresh: opts?.fresh },
    ),

  // One server-side page of ONE Requests tab (10 per page, newest first; the Active tab lists
  // in-progress requests before waiting ones). No cursor = the first page, which also returns the
  // tab totals (`counts`), the donors that already have an open request (`openDonorIds`) and the
  // lifecycle flags; later pages pass the previous response's `pagination.nextCursor`. Only the
  // first page is shared with concurrent callers; older pages are explicit user scrolls.
  myRequestsPage: (opts: { tab: "active" | "history"; limit: number; cursor?: string | null; fresh?: boolean }) =>
    opts.cursor
      ? apiClient.get("/seeker/my-requests", { params: { tab: opts.tab, limit: opts.limit, cursor: opts.cursor } })
      : shareRequest(
          `seeker:my-requests:page:${opts.tab}:${opts.limit}`,
          () => apiClient.get("/seeker/my-requests", { params: { tab: opts.tab, limit: opts.limit } }),
          { fresh: opts.fresh },
        ),

  // The next older page of closed requests ("Show more"); `before` is the previous
  // response's `historyNextBefore`. Never shared: it is an explicit user action.
  myRequestsHistoryPage: (before: string, limit: number) =>
    apiClient.get("/seeker/my-requests", { params: { historyLimit: limit, historyBefore: before } }),

  // Just the two numbers the tab badge and the Home stats strip show. They refresh on
  // every tab switch / socket event and used to download the seeker's whole populated
  // request history to count it. Falls back to counting the full list when the server
  // has no /counts route yet (older deployment), remembered so it is tried only once.
  myRequestCounts: async (opts?: { fresh?: boolean }): Promise<{ active: number; completed: number }> => {
    if (!countsRouteMissing) {
      try {
        const res = await shareRequest("seeker:my-requests:counts", () => apiClient.get("/seeker/my-requests/counts"), {
          fresh: opts?.fresh,
        });
        return { active: Number(res.data?.active) || 0, completed: Number(res.data?.completed) || 0 };
      } catch (err: any) {
        if (err?.response?.status !== 404) throw err;
        countsRouteMissing = true;
      }
    }
    const res = await seekerApi.myRequests(opts);
    const list: any[] = res.data?.requests ?? [];
    return {
      active: list.filter((r) => isActiveStatus(r.status)).length,
      completed: list.filter((r) => r.status === "completed").length,
    };
  },

  // Maps to routes/seekerRouter.js: GET /seeker/details/:donorId — returns
  // masked mobile number unless there's already an accepted request between
  // this seeker and donor.
  // Optional userLat/userLng let the backend return a distance (it honours the
  // donor's "show exact distance" privacy setting).
  getDonorDetails: (donorId: string, coords?: { userLat: number; userLng: number }) =>
    apiClient.get(`/seeker/details/${donorId}`, { params: coords }),

  // "Notify me when available" for a resting donor. Authenticated, idempotent
  // (double taps never create duplicates) and notifies once when the donor's
  // recovery period ends.
  notifyWhenAvailable: (donorId: string) => apiClient.post(`/seeker/donors/${donorId}/notify-available`),
  cancelAvailabilityNotify: (donorId: string) => apiClient.delete(`/seeker/donors/${donorId}/notify-available`),

  // The backend accepts EITHER `addressId` (an existing saved address the
  // seeker picked from their list) OR the plain seekerName/seekerPhone/
  // seekerLocation fields (a brand-new address typed on this screen, or
  // filled from live location, that the seeker chose not to save) — see
  // sendBloodRequest.js. Send exactly one of the two shapes, never both.
  sendRequest: (
    donorId: string,
    payload:
      | { requestedBloodType: string; addressId: string }
      | {
          requestedBloodType: string;
          seekerName: string;
          seekerPhone: string;
          seekerLocation: { province: string; city: string; addressLine: string };
        }
  ) => apiClient.post(`/seeker/send-request/${donorId}`, payload),

  // Maps to routes/seekerRouter.js: DELETE /cancel-request/:donorId — only
  // deletes a still-pending direct request to that donor.
  cancelRequest: (donorId: string) => apiClient.delete(`/seeker/cancel-request/${donorId}`),

  // Maps to routes/seekerRouter.js: POST /complete — marks the accepted
  // request done, locks the donor for 90 days, and applies the 1-5 rating
  // in one call.
  completeDonation: (requestId: string, rating: number) =>
    apiClient.post(`/seeker/complete`, { requestId, rating }),

  // ---- Donation lifecycle (server state machine; see services/donationLifecycle) -------
  // Each returns { success, requestId, status, request } or a localized error with a `code`.
  lockDonor: (requestId: string) => apiClient.post<LifecycleResult>(`/seeker/requests/${requestId}/lock`),
  releaseDonor: (requestId: string) => apiClient.post<LifecycleResult>(`/seeker/requests/${requestId}/release`),
  agreeToDonation: (requestId: string) => apiClient.post<LifecycleResult>(`/seeker/requests/${requestId}/agree`),
  // "Not yet": the donor's Donation Started goes back to Locked by Seeker.
  disagreeToDonation: (requestId: string) => apiClient.post<LifecycleResult>(`/seeker/requests/${requestId}/disagree`),
  // Allegation: the donor agreed but unreasonably delays (temporarily restricts the donor).
  reportDonor: (requestId: string, reason: string) =>
    apiClient.post<LifecycleResult>(`/seeker/requests/${requestId}/report`, { reason }),
  renotifyReleasedCount: () =>
    apiClient.get<{ success: boolean; count: number; visible: boolean }>("/seeker/renotify-released"),
  renotifyReleased: () =>
    apiClient.post<{ success: boolean; renotified: number; skipped: number; alreadyProcessed: boolean }>(
      "/seeker/renotify-released",
    ),
  // "Hide from My List" (owner decision D-3) for a finished request. Only the
  // caller's own list changes: the request, its history and the donor's copy are
  // kept. Active requests are refused (409 REQUEST_STILL_ACTIVE).
  hideFromMyList: (requestId: string) =>
    apiClient.post<{ success: boolean; hidden: boolean; alreadyHidden?: boolean; message?: string }>(
      `/history/requests/${requestId}/hide`,
      { as: "seeker" },
    ),
};
