import { apiClient } from "./client";

export type Reservation = {
  _id: string;
  bankId: string;
  bankName: string;
  bloodGroup: string;
  units: number;
  status: "pending" | "confirmed" | "declined" | "cancelled";
  requesterName?: string;
  requesterPhone?: string;
  createdAt: string;
};

// Maps to routes/reservationRouter.js — reserve blood at a listed blood bank.
export const reservationApi = {
  create: (payload: { bankId: string; bloodGroup: string; units: number }) =>
    apiClient.post<{ success: boolean; reservation: Reservation }>("/reservations", payload),
  mine: () => apiClient.get<{ success: boolean; reservations: Reservation[] }>("/reservations/mine"),
  cancel: (id: string) => apiClient.put(`/reservations/${id}/cancel`),
  incoming: () => apiClient.get<{ success: boolean; reservations: Reservation[] }>("/reservations/incoming"),
  respond: (id: string, action: "confirm" | "decline") => apiClient.put(`/reservations/${id}/respond`, { action }),
};
