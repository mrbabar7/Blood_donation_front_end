import { apiClient } from "./client";
import type { Availability, BankHours, BankLevel } from "../organizations/finder";

export type OrgType = "bloodbanks" | "hospitals" | "ambulances";

/** One verified blood bank branch as the public sees it: levels, never numbers. */
export type PublicBloodBank = BankHours & {
  _id: string;
  organizationId: string;
  branchId: string;
  name: string;
  address: string;
  addressDetails?: { province?: string; city?: string; fullAddress?: string };
  phone: string;
  location: { latitude: number | null; longitude: number | null } | null;
  distanceKm?: number | null;
  levels: BankLevel[];
  /** False when staff haven't touched the stock for a day: people are told to ask. */
  stockFresh: boolean;
  stockUpdatedAt: string | null;
  /** For the blood group and component of the search. */
  availability?: Availability;
};
export type BloodBankDetails = PublicBloodBank & {
  services: { components: string[]; facilities: string[]; hospitalBased: boolean | null; parentHospital: string; email: string; website: string; secondPhone: string };
};
export type BloodBankSearch = {
  bloodGroup?: string;
  component?: string;
  openNow?: 1;
  search?: string;
  lat?: number;
  lng?: number;
  sort?: "nearest";
  limit: number;
  cursor?: string;
};

// Public directory of verified organizations (routes/formRouter.js). Organizations are
// registered and managed in Other Services (src/api/organizations.ts).
export const directoryApi = {
  // Pass the device position to get `distanceKm` on every listing that has
  // coordinates, and `sort: "nearest"` to order by it.
  //
  // Cursor-paginated: pass the previous page's `nextCursor` as
  // `cursor`. The first page (no cursor) also returns `total`, the number of listings
  // matching the query. `search` filters on the server.
  list: (
    type: OrgType,
    params?: {
      lat?: number;
      lng?: number;
      sort?: "nearest";
      limit?: number;
      cursor?: string | null;
      search?: string;
      // Hospitals only: offers this service, or has a bed of this type free.
      service?: string;
      bed?: string;
    }
  ) => {
    const { cursor, search, ...rest } = params ?? {};
    return apiClient.get(`/forms/${type}`, {
      params: {
        ...rest,
        ...(cursor ? { cursor } : {}),
        ...(search ? { search } : {}),
      },
    });
  },

  /** Blood banks to try. With a blood group, those that have none right now are left out. */
  bloodBanks: (search: BloodBankSearch) =>
    apiClient.get<{ data: PublicBloodBank[]; hasMore: boolean; nextCursor: string | null; total?: number }>("/forms/bloodbanks", { params: search }).then((r) => r.data),

  /** One blood bank and its organization's other public branches (404 when hidden). */
  bloodBank: (id: string, coords?: { lat: number; lng: number } | null) =>
    apiClient.get<{ data: BloodBankDetails; otherBranches: PublicBloodBank[] }>(`/forms/bloodbanks/${id}`, { params: coords ?? {} }).then((r) => r.data),

  // Tiny payload: how many verified listings each category has (non-blocking, for the
  // "N listed" text on the Directories main screen).
  counts: () =>
    apiClient.get<{ success: boolean; data: Record<OrgType, number> }>("/forms/directory-counts"),
};
