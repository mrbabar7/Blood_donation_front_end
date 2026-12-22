import { apiClient } from "./client";

export type OrgType = "bloodbanks" | "hospitals" | "ambulances";

const registerPath: Record<OrgType, string> = {
  bloodbanks: "/forms/bloodbank-register",
  hospitals: "/forms/emergency-register",
  ambulances: "/forms/ambulance-register",
};

// "Get my own listings" and update/delete each use a different :id param name
// per resource on the backend (routes/formRouter.js) — kept explicit here
// rather than guessing a shared convention.
const minePath: Record<OrgType, string> = {
  bloodbanks: "/forms/get-bloodbank-data",
  hospitals: "/forms/get-hospital-data",
  ambulances: "/forms/get-ambulance-data",
};
const updatePath: Record<OrgType, (id: string) => string> = {
  bloodbanks: (id) => `/forms/update-bloodbank/${id}`,
  hospitals: (id) => `/forms/update-hospital/${id}`,
  ambulances: (id) => `/forms/update-ambulance/${id}`,
};
const deletePath: Record<OrgType, (id: string) => string> = {
  bloodbanks: (id) => `/forms/delete-bloodbank/${id}`,
  hospitals: (id) => `/forms/delete-hospital/${id}`,
  ambulances: (id) => `/forms/delete-ambulance/${id}`,
};

// Normalized address (Province + City + Full Address). Coordinates are not part of
// this object: they travel in `location` below, which already powers distance,
// maps and directions. `source` records whether the person typed the address
// or filled it from their device location.
export type AddressDetails = {
  province: string;
  city: string;
  fullAddress: string;
  source: "manual" | "gps" | "legacy";
};

export type DirectoryPayload = {
  name: string;
  email?: string;
  orgType: string;
  timing: string;
  operatingDays: string[];
  phone: string;
  category: string[];
  website?: string;
  addressDetails: AddressDetails;
  startTime?: string;
  endTime?: string;
  image?: string; // base64 data URI
  // Structured hours + facility coordinates (exact "Open now" and distance).
  open24h?: boolean;
  openMinutes?: number | null;
  closeMinutes?: number | null;
  // `null` on update = forget previously stored coordinates.
  location?: { latitude: number; longitude: number } | null;
};

// Maps 1:1 to routes/formRouter.js — public discovery GETs + authenticated
// registration/ownership POSTs+PUTs+DELETEs.
export const directoryApi = {
  // Pass the device position to get `distanceKm` on every listing that has
  // coordinates, and `sort: "nearest"` to order by it.
  //
  // Without `limit` this returns the whole verified list (legacy; used by Manage Stock).
  // With `limit` it is cursor-paginated: pass the previous page's `nextCursor` as
  // `cursor`. The first page (no cursor) also returns `total`, the number of listings
  // matching the query. `search` / `hasOPlus` filter on the server.
  list: (
    type: OrgType,
    params?: {
      lat?: number;
      lng?: number;
      sort?: "nearest";
      limit?: number;
      cursor?: string | null;
      search?: string;
      hasOPlus?: boolean;
      // Blood banks only: that group's stock is not "none" (minLevel asks for more).
      bloodGroup?: string | null;
      minLevel?: "low" | "medium" | "high";
    }
  ) => {
    const { cursor, search, hasOPlus, bloodGroup, ...rest } = params ?? {};
    return apiClient.get(`/forms/${type}`, {
      params: {
        ...rest,
        ...(cursor ? { cursor } : {}),
        ...(search ? { search } : {}),
        ...(hasOPlus ? { hasOPlus: 1 } : {}),
        ...(bloodGroup ? { bloodGroup } : {}),
      },
    });
  },

  // One public blood bank and its organization's other public branches (404 when hidden).
  bloodBank: (id: string, coords?: { lat: number; lng: number } | null) =>
    apiClient
      .get<{ success: boolean; data: any; otherBranches: any[] }>(`/forms/bloodbanks/${id}`, { params: coords ?? {} })
      .then((r) => r.data),

  // Tiny payload: how many verified listings each category has (non-blocking, for the
  // "N listed" text on the Directories main screen).
  counts: () =>
    apiClient.get<{ success: boolean; data: Record<OrgType, number> }>("/forms/directory-counts"),

  register: (type: OrgType, payload: DirectoryPayload) => apiClient.post(registerPath[type], payload),

  // Every listing this logged-in user has registered, for this org type.
  mine: (type: OrgType) => apiClient.get(minePath[type]),

  update: (type: OrgType, id: string, payload: Partial<DirectoryPayload>) =>
    apiClient.put(updatePath[type](id), payload),

  remove: (type: OrgType, id: string) => apiClient.delete(deletePath[type](id)),

  updateStock: (bankId: string, stock: { bloodGroup: string; level: "high" | "medium" | "low" | "none" }[]) =>
    apiClient.put(`/forms/update-bloodbank/${bankId}`, { stock }),
};

export const orgTypeLabels: Record<OrgType, string> = {
  bloodbanks: "Blood Banks",
  hospitals: "Hospitals",
  ambulances: "Ambulances",
};

export const orgTypeIcons: Record<OrgType, string> = {
  bloodbanks: "🩸",
  hospitals: "🏥",
  ambulances: "🚑",
};
