import { apiClient } from "./client";

export type Reservation = {
  _id: string;
  bankId: string;
  bankName: string;
  bloodGroup: string;
  units: number;
  status: "pending" | "confirmed" | "declined" | "cancelled" | "fulfilled" | "no_show" | "expired";
  requesterName?: string;
  requesterPhone?: string;
  createdAt: string;
  // F8: hold time, the blood bank's answer and, once confirmed, how to reach it.
  neededBy?: string;
  note?: string;
  holdUntil?: string | null;
  declineReason?: string;
  staffNote?: string;
  closedReason?: string;
  bank?: { phone: string; address: string; location: { latitude?: number | null; longitude?: number | null } | null } | null;
  canCancel?: boolean;
  /** Placed with a verified blood bank branch, so it has a conversation. */
  organizationBacked?: boolean;
};

// Maps to routes/reservationRouter.js: a seeker reserves blood at a verified blood bank.
// Staff answer in the organization workspace (workspaceApi.reservations).
export const reservationApi = {
  create: (payload: { bankId: string; bloodGroup: string; units: number; neededBy?: string; note?: string }) =>
    apiClient.post<{ success: boolean; reservation: Reservation }>("/reservations", payload),
  mine: () => apiClient.get<{ success: boolean; reservations: Reservation[] }>("/reservations/mine"),
  cancel: (id: string) => apiClient.put(`/reservations/${id}/cancel`),
};
