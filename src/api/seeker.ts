import { apiClient } from "./client";

// Maps to routes/seekerRouter.js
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
};
