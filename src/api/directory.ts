import { apiClient } from "./client";

export type OrgType = "bloodbanks" | "hospitals" | "ambulances";

// Public directory of verified organizations (routes/formRouter.js). Organizations are
// registered and managed in Other Services (src/api/organizations.ts).
export const directoryApi = {
  // Pass the device position to get `distanceKm` on every listing that has
  // coordinates, and `sort: "nearest"` to order by it.
  //
  // Cursor-paginated: pass the previous page's `nextCursor` as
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
      // Hospitals only: offers this service, or has a bed of this type free.
      service?: string;
      bed?: string;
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
