// Pure helpers for Ambulance Services: text keys for vehicles, drivers and trips, which
// step comes next, and how long a request has been waiting. The server decides what is
// allowed; these only choose what to show.
import type { DriverBlock, TripCondition, TripNeed, TripStatus, VehicleBlock, VehicleKind, VehicleStatus } from "../api/ambulance";
import type { PillIcon, PillKind } from "./workspace";

export const VEHICLE_KINDS: VehicleKind[] = ["bls", "als", "patient_transport"];
export const EQUIPMENT = ["oxygen", "stretcher", "first_aid", "defibrillator", "ventilator", "suction", "monitor", "wheelchair", "incubator"] as const;
export const CONDITIONS: TripCondition[] = ["accident", "breathing", "cardiac", "stroke", "pregnancy", "unconscious", "bleeding", "transfer", "other"];
export const NEEDS: TripNeed[] = ["any", "bls", "als", "patient_transport"];
export const SETTABLE_STATUSES: VehicleStatus[] = ["available", "off_duty", "maintenance"];
export const DECLINE_REASONS = ["no_vehicle", "out_of_area", "not_reachable", "duplicate", "other"] as const;
export const CANCEL_REASONS = ["not_needed", "found_other", "took_too_long", "other"] as const;
export const ETA_OPTIONS = [5, 10, 15, 20, 30, 45, 60];
/** Statuses in which the requester sees the ambulance's position. */
export const TRACKED: TripStatus[] = ["en_route", "at_pickup", "transporting"];
export const OPEN_TRIP: TripStatus[] = ["requested", "assigned", "en_route", "at_pickup", "transporting"];

export const KIND_KEY = { bls: "kindBls", als: "kindAls", patient_transport: "kindTransport" } as const;
export const NEED_KEY = { any: "needAny", bls: "kindBls", als: "kindAls", patient_transport: "kindTransport" } as const;
export const VEHICLE_STATUS_KEY = { available: "vehAvailable", on_trip: "vehOnTrip", off_duty: "vehOffDuty", maintenance: "vehMaintenance" } as const;
export const EQUIPMENT_KEY = {
  oxygen: "eqOxygen",
  stretcher: "eqStretcher",
  first_aid: "eqFirstAid",
  defibrillator: "eqDefibrillator",
  ventilator: "eqVentilator",
  suction: "eqSuction",
  monitor: "eqMonitor",
  wheelchair: "eqWheelchair",
  incubator: "eqIncubator",
} as const;
export const VEHICLE_BLOCK_KEY = {
  RETIRED: "blockRetired",
  NOT_CHECKED: "blockNotChecked",
  REGISTRATION_REJECTED: "blockRejected",
  REGISTRATION_EXPIRED: "blockRegExpired",
  ON_TRIP: "vehOnTrip",
  NOT_AVAILABLE: "blockNotAvailable",
} as const;
export const DRIVER_BLOCK_KEY = {
  NO_LICENCE: "blockNoLicence",
  LICENCE_EXPIRED: "blockLicenceExpired",
  OFF_DUTY: "blockOffDuty",
  ON_TRIP: "vehOnTrip",
} as const;
export const CONDITION_KEY = {
  accident: "condAccident",
  breathing: "condBreathing",
  cardiac: "condCardiac",
  stroke: "condStroke",
  pregnancy: "condPregnancy",
  unconscious: "condUnconscious",
  bleeding: "condBleeding",
  transfer: "condTransfer",
  other: "condOther",
} as const;
export const TRIP_STATUS_KEY = {
  requested: "tripRequested",
  assigned: "tripAssigned",
  en_route: "tripEnRoute",
  at_pickup: "tripAtPickup",
  transporting: "tripTransporting",
  completed: "tripCompleted",
  declined: "tripDeclined",
  cancelled: "tripCancelled",
  expired: "tripExpired",
} as const;
/** Button text for moving a trip to this status. */
export const NEXT_ACTION_KEY = {
  en_route: "actLeaveNow",
  at_pickup: "actArrived",
  transporting: "actPatientOnBoard",
  completed: "actComplete",
} as const;
export const TRIP_DECLINE_KEY = {
  no_vehicle: "tdNoVehicle",
  out_of_area: "tdOutOfArea",
  not_reachable: "tdNotReachable",
  duplicate: "tdDuplicate",
  other: "declineOther",
} as const;
export const CANCEL_REASON_KEY = {
  not_needed: "tcNotNeeded",
  found_other: "tcFoundOther",
  took_too_long: "tcTookTooLong",
  other: "declineOther",
} as const;

const pick = <T extends Record<string, string>>(map: T, key: string, fallback: T[keyof T]): T[keyof T] =>
  (map as unknown as Record<string, T[keyof T]>)[key] ?? fallback;

export const kindKey = (k: string) => pick(KIND_KEY, k, "kindBls");
export const needKey = (k: string) => pick(NEED_KEY, k, "needAny");
export const vehicleStatusKey = (k: string) => pick(VEHICLE_STATUS_KEY, k, "vehOffDuty");
export const equipmentKey = (k: string) => pick(EQUIPMENT_KEY, k, "eqFirstAid");
export const conditionKey = (k: string) => pick(CONDITION_KEY, k, "condOther");
export const tripStatusKey = (k: string) => pick(TRIP_STATUS_KEY, k, "tripRequested");
export const nextActionKey = (k: string) => pick(NEXT_ACTION_KEY, k, "actComplete");
export const tripDeclineKey = (k: string) => pick(TRIP_DECLINE_KEY, k, "declineOther");
export const cancelReasonKey = (k: string) => pick(CANCEL_REASON_KEY, k, "declineOther");
export const vehicleBlockKey = (k: VehicleBlock | string) => (k ? pick(VEHICLE_BLOCK_KEY, k, "blockNotAvailable") : null);
export const driverBlockKey = (k: DriverBlock | string) => (k ? pick(DRIVER_BLOCK_KEY, k, "blockOffDuty") : null);

/** How a trip status looks as a pill. */
export function tripMeta(status: TripStatus): { kind: PillKind; icon: PillIcon } {
  if (status === "requested") return { kind: "warn", icon: "hourglass" };
  if (status === "completed") return { kind: "ok", icon: "checkCircle" };
  if (status === "declined" || status === "expired") return { kind: "warn", icon: "block" };
  if (status === "cancelled") return { kind: "neutral", icon: "cancel" };
  return { kind: "ok", icon: "verified" };
}

/** How a vehicle looks as a pill: ready, on a trip, or why it can't go. */
export function vehicleMeta(v: { status: VehicleStatus; dispatchBlock: VehicleBlock }): { kind: PillKind; icon: PillIcon; key: string } {
  if (v.status === "on_trip") return { kind: "neutral", icon: "hourglass", key: "vehOnTrip" };
  if (!v.dispatchBlock) return { kind: "ok", icon: "checkCircle", key: "vehReady" };
  return { kind: "warn", icon: "warning", key: vehicleBlockKey(v.dispatchBlock) ?? "blockNotAvailable" };
}

/** Whole minutes from `from` to `to` (never negative). */
export function minutesBetween(from: string | number | Date, to: number = Date.now()): number {
  const t = new Date(from).getTime();
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.floor((to - t) / 60000));
}

/** Seconds left until `until`, or 0 once it passed. */
export function secondsLeft(until: string | null | undefined, now: number = Date.now()): number {
  if (!until) return 0;
  const t = new Date(until).getTime();
  return Number.isFinite(t) ? Math.max(0, Math.round((t - now) / 1000)) : 0;
}

/** "m:ss" for a countdown. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Straight-line distance in km between two points (haversine). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** History line key for a trip step. */
export function tripHistoryKey(h: { status: TripStatus; by: string }): string {
  if (h.status === "requested") return "thRequested";
  if (h.status === "assigned") return "thAssigned";
  if (h.status === "cancelled") return h.by === "requester" ? "thCancelledRequester" : h.by === "system" ? "thCancelledSystem" : "thCancelledStaff";
  return pick(TRIP_STATUS_KEY, h.status, "tripRequested");
}

/** Plate as the person types it, shown uppercase. */
export function plateInput(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9 -]/g, "").slice(0, 20);
}

/** Should the driver app be sharing its position for this trip? */
export function shouldTrack(status: TripStatus | null | undefined): boolean {
  return !!status && TRACKED.includes(status);
}
