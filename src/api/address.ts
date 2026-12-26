import { apiClient } from "./client";

export type Address = {
  _id: string;
  fullName: string;
  phone: string;
  province: string;
  city: string;
  addressLine: string;
  isPrimary: boolean;
  coords?: { latitude: number | null; longitude: number | null };
  /** Filled in from the person's position or by hand; missing on older addresses. */
  source?: "live" | "manual" | null;
  createdAt?: string;
  updatedAt?: string;
};

export type AddressInput = {
  fullName: string;
  phone: string;
  province: string;
  city: string;
  addressLine: string;
  /** The map pin, or the place found for the typed address; null when unknown. */
  coords?: { latitude: number; longitude: number } | null;
  source?: "live" | "manual" | null;
};

// Maps 1:1 to routes/addressRouter.js / controllers/authController/addressController.js.
// Every route requires auth (addressRouter.use(protect)) — apiClient already
// attaches the bearer token via its request interceptor.
export const addressApi = {
  list: () =>
    apiClient.get<{ success: boolean; count: number; data: Address[] }>(
      "/addresses"
    ),

  // Cursor-paginated list (primary first, then newest first). `count` (the total)
  // is only present on the first page (no cursor).
  listPage: (params: { limit: number; cursor?: string | null }) =>
    apiClient.get<{
      success: boolean;
      count?: number;
      data: Address[];
      hasMore: boolean;
      nextCursor: string | null;
    }>("/addresses", {
      params: { limit: params.limit, ...(params.cursor ? { cursor: params.cursor } : {}) },
    }),

  // 404s when the seeker has no addresses saved yet — callers should treat
  // that as "no primary address" (see addressController.js getPrimaryAddress),
  // not as an unexpected failure.
  getPrimary: () =>
    apiClient.get<{ success: boolean; hasAddress: boolean; data?: Address }>(
      "/addresses/primary"
    ),

  // The backend always marks a newly-added address as primary and demotes
  // every other one — there is no separate "set as primary on create" flag.
  add: (payload: AddressInput) =>
    apiClient.post<{ success: boolean; message: string; data: Address }>(
      "/addresses",
      payload
    ),

  update: (id: string, payload: AddressInput) =>
    apiClient.put<{ success: boolean; message: string; data: Address }>(
      `/addresses/${id}`,
      payload
    ),

  setPrimary: (id: string) =>
    apiClient.put<{ success: boolean; message: string; data: Address }>(
      `/addresses/${id}/primary`
    ),

  remove: (id: string) =>
    apiClient.delete<{ success: boolean; message: string }>(
      `/addresses/${id}`
    ),
};
