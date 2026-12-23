import { apiClient } from "./client";

// Ambulance Services (server: services/organizations/fleet.js and trips.js).
// Staff calls live under the organization workspace; the requester's calls under
// /organizations/ambulance-trips. The server checks every role and station.

const base = "/organizations";

export type VehicleKind = "bls" | "als" | "patient_transport";
export type VehicleStatus = "available" | "on_trip" | "off_duty" | "maintenance";
export type VehicleBlock = "" | "RETIRED" | "NOT_CHECKED" | "REGISTRATION_REJECTED" | "REGISTRATION_EXPIRED" | "ON_TRIP" | "NOT_AVAILABLE";
export type DriverBlock = "" | "NO_LICENCE" | "LICENCE_EXPIRED" | "OFF_DUTY" | "ON_TRIP";

export type Vehicle = {
  id: string;
  branchId: string;
  branchName: string;
  plate: string;
  kind: VehicleKind;
  make: string;
  model: string;
  year: number | null;
  equipment: string[];
  registration: { number: string; expiryDate: string; daysLeft: number };
  verification: { status: "unverified" | "verified" | "rejected"; note: string; at: string | null };
  status: VehicleStatus;
  currentTripId: string | null;
  dispatchBlock: VehicleBlock;
  revision: number;
  updatedAt: string;
};

export type FleetList = {
  vehicles: Vehicle[];
  counts: Partial<Record<VehicleStatus, number>>;
  canManage: boolean;
  canSetStatus: boolean;
  stations: { id: string; name: string; isMain: boolean }[];
  options: { kinds: VehicleKind[]; equipment: string[] };
};

export type Driver = {
  userId: string;
  membershipId: string;
  name: string;
  phone: string;
  branchIds: string[];
  licence: { number: string; expiryDate: string; daysLeft: number; checkedAt: string | null } | null;
  onDuty: boolean;
  onDutySince: string | null;
  currentTripId: string | null;
  dispatchBlock: DriverBlock;
};

export type DriverList = { drivers: Driver[]; canManage: boolean; canSetDuty: boolean; you: string | null };

export type TripStatus = "requested" | "assigned" | "en_route" | "at_pickup" | "transporting" | "completed" | "declined" | "cancelled" | "expired";
export type TripCondition = "accident" | "breathing" | "cardiac" | "stroke" | "pregnancy" | "unconscious" | "bleeding" | "transfer" | "other";
export type TripNeed = "any" | VehicleKind;
export type Point = { lat: number; lng: number };
export type TripHistory = { status: TripStatus; at: string; by: "requester" | "staff" | "driver" | "system"; byName: string; note: string };

export type StaffTrip = {
  id: string;
  branchId: string;
  branchName: string;
  status: TripStatus;
  requesterName: string;
  contactPhone: string;
  patientName: string;
  condition: TripCondition;
  need: TripNeed;
  note: string;
  pickup: Partial<Point> & { address: string };
  destination: (Partial<Point> & { address: string }) | null;
  vehicle: { id: string; plate: string; kind: VehicleKind } | null;
  driver: { userId: string; name: string } | null;
  etaMinutes: number | null;
  track: (Point & { at: string }) | null;
  declineReason: string;
  cancelReason: string;
  cancelledBy: string;
  staffNote: string;
  expiresAt: string | null;
  canManage: boolean;
  next: TripStatus[];
  canCancel: boolean;
  history: TripHistory[];
  createdAt: string;
  answeredAt: string | null;
  endedAt: string | null;
  revision: number;
};

export type TripList = {
  items: StaffTrip[];
  hasMore: boolean;
  canManage: boolean;
  counts: Partial<Record<TripStatus, number>>;
  declineReasons: string[];
  limits: { answerMinutes: number; etaMax: number };
};

export type DispatchOptions = {
  vehicles: { id: string; plate: string; kind: VehicleKind; branchId: string; branchName: string; sameStation: boolean; fitsNeed: boolean; block: VehicleBlock }[];
  drivers: { userId: string; name: string; block: DriverBlock; worksHere: boolean }[];
};

export type MyTrip = {
  id: string;
  serviceName: string;
  listingId: string;
  status: TripStatus;
  condition: TripCondition;
  need: TripNeed;
  patientName: string;
  note: string;
  contactPhone: string;
  pickup: Partial<Point> & { address: string };
  destination: (Partial<Point> & { address: string }) | null;
  station: { name: string; phone: string; location: Point | null } | null;
  vehicle: { plate: string; kind: VehicleKind } | null;
  driverName: string;
  etaMinutes: number | null;
  track: (Point & { at: string }) | null;
  declineReason: string;
  cancelReason: string;
  cancelledBy: string;
  staffNote: string;
  expiresAt: string | null;
  canCancel: boolean;
  history: TripHistory[];
  createdAt: string;
  answeredAt: string | null;
  endedAt: string | null;
  revision: number;
};

export type DriverTrips = {
  current: StaffTrip | null;
  recent: StaffTrip[];
  you: { onDuty: boolean; licence: { expiryDate: string; valid: boolean } | null; block: DriverBlock };
};

const ws = (orgId: string, rest: string) => `${base}/workspace/${orgId}${rest}`;

export const fleetApi = {
  vehicles: (orgId: string, branchId?: string | null) =>
    apiClient.get<FleetList>(ws(orgId, "/fleet/vehicles"), { params: branchId ? { branchId } : {} }).then((r) => r.data),
  addVehicle: (orgId: string, body: Record<string, unknown>) =>
    apiClient.post<{ vehicle: Vehicle }>(ws(orgId, "/fleet/vehicles"), body).then((r) => r.data.vehicle),
  updateVehicle: (orgId: string, id: string, body: Record<string, unknown>) =>
    apiClient.put<{ vehicle: Vehicle }>(ws(orgId, `/fleet/vehicles/${id}`), body).then((r) => r.data.vehicle),
  setStatus: (orgId: string, id: string, status: VehicleStatus) =>
    apiClient.post<{ vehicle: Vehicle }>(ws(orgId, `/fleet/vehicles/${id}/status`), { status }).then((r) => r.data.vehicle),
  remove: (orgId: string, id: string, reason: string) => apiClient.post(ws(orgId, `/fleet/vehicles/${id}/remove`), { reason }),
  drivers: (orgId: string) => apiClient.get<DriverList>(ws(orgId, "/fleet/drivers")).then((r) => r.data),
  setLicence: (orgId: string, userId: string, body: { licenceNumber: string; licenceExpiry: string; seenOriginal: boolean }) =>
    apiClient.put<{ driver: Driver }>(ws(orgId, `/fleet/drivers/${userId}/licence`), body).then((r) => r.data.driver),
  setDuty: (orgId: string, userId: string, onDuty: boolean) =>
    apiClient.post<{ driver: Driver }>(ws(orgId, `/fleet/drivers/${userId}/duty`), { onDuty }).then((r) => r.data.driver),
};

export const dispatchApi = {
  list: (orgId: string, params: { branchId?: string | null; status?: string; before?: string } = {}) =>
    apiClient
      .get<TripList>(ws(orgId, "/trips"), {
        params: { ...(params.branchId ? { branchId: params.branchId } : {}), status: params.status ?? "open", ...(params.before ? { before: params.before } : {}) },
      })
      .then((r) => r.data),
  get: (orgId: string, id: string) =>
    apiClient.get<{ trip: StaffTrip; options: DispatchOptions | null }>(ws(orgId, `/trips/${id}`)).then((r) => r.data),
  assign: (orgId: string, id: string, body: { vehicleId: string; driverUserId: string; etaMinutes: number; note?: string; revision?: number }) =>
    apiClient.post<{ trip: StaffTrip }>(ws(orgId, `/trips/${id}/assign`), body).then((r) => r.data.trip),
  decline: (orgId: string, id: string, body: { reason: string; note?: string; revision?: number }) =>
    apiClient.post<{ trip: StaffTrip }>(ws(orgId, `/trips/${id}/decline`), body).then((r) => r.data.trip),
  cancel: (orgId: string, id: string, body: { note: string; revision?: number }) =>
    apiClient.post<{ trip: StaffTrip }>(ws(orgId, `/trips/${id}/cancel`), body).then((r) => r.data.trip),
  advance: (orgId: string, id: string, body: { status: TripStatus; note?: string; revision?: number }) =>
    apiClient.post<{ trip: StaffTrip }>(ws(orgId, `/trips/${id}/advance`), body).then((r) => r.data.trip),
  location: (orgId: string, id: string, p: Point) => apiClient.post(ws(orgId, `/trips/${id}/location`), p),
  driver: (orgId: string) => apiClient.get<DriverTrips>(ws(orgId, "/trips/driver")).then((r) => r.data),
};

export const ambulanceTripsApi = {
  request: (body: {
    listingId: string;
    condition: TripCondition;
    need?: TripNeed;
    contactPhone: string;
    patientName?: string;
    note?: string;
    pickup: Partial<Point> & { address: string };
    destination?: Partial<Point> & { address: string };
  }) => apiClient.post<{ trip: MyTrip }>(`${base}/ambulance-trips`, body).then((r) => r.data.trip),
  mine: () => apiClient.get<{ trips: MyTrip[] }>(`${base}/ambulance-trips`).then((r) => r.data.trips ?? []),
  get: (id: string) => apiClient.get<{ trip: MyTrip }>(`${base}/ambulance-trips/${id}`).then((r) => r.data.trip),
  cancel: (id: string, reason: string) => apiClient.post<{ trip: MyTrip }>(`${base}/ambulance-trips/${id}/cancel`, { reason }).then((r) => r.data.trip),
};
