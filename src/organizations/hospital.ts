// Pure helpers for Hospitals: text keys for departments, services, beds and patient
// requests, fee wording, whether bed counts are out of date, and how long a request has
// left. The server decides what is allowed; these only choose what to show.
import type { Availability, BedKind, CareService, CareStatus, PreferredWindow, ServiceMode } from "../api/hospital";
import type { PillIcon, PillKind } from "./workspace";

export const DEPARTMENTS = [
  "emergency", "general_medicine", "general_surgery", "cardiology", "gynaecology", "paediatrics", "orthopaedics", "neurology", "nephrology", "oncology", "ent",
  "ophthalmology", "dermatology", "psychiatry", "dental", "radiology", "laboratory", "icu", "nicu", "physiotherapy", "blood_transfusion", "other",
] as const;
export const SERVICES = [
  "opd_consultation", "specialist_consultation", "follow_up", "admission", "icu_bed", "ccu_bed", "nicu_bed", "isolation_bed", "ventilator", "dialysis_session",
  "xray", "ultrasound", "ct_scan", "mri", "ecg", "echo", "lab_tests", "blood_transfusion", "antenatal_care", "delivery", "surgery_consult", "chemotherapy",
  "vaccination", "physiotherapy_session", "dental_treatment", "emergency_care", "other",
] as const;
export const BEDS: BedKind[] = ["general", "emergency", "icu", "ccu", "nicu", "isolation", "ventilator"];
export const AVAILABILITY: Availability[] = ["available", "limited", "unavailable"];
export const WINDOWS: PreferredWindow[] = ["morning", "afternoon", "evening", "any"];
export const DECLINE_REASONS = ["fully_booked", "not_available", "needs_referral", "outside_scope", "not_reachable", "duplicate", "other"] as const;
export const CANCEL_REASONS = ["not_needed", "went_elsewhere", "took_too_long", "other"] as const;
export const OPEN_CARE: CareStatus[] = ["pending", "accepted"];
/** Services that ask for a bed, and which bed. */
export const SERVICE_BED: Partial<Record<string, BedKind>> = { admission: "general", icu_bed: "icu", ccu_bed: "ccu", nicu_bed: "nicu", isolation_bed: "isolation", ventilator: "ventilator" };

const has = (list: readonly string[], k: string) => list.includes(k);

/** Text key of a department, or null when the server's name should be shown ("other"). */
export const departmentKey = (key: string) => (key !== "other" && has(DEPARTMENTS, key) ? `dept_${key}` : null);
/** Text key of a catalogue service, or null for "other" (its own name is shown). */
export const serviceKey = (key: string) => (key !== "other" && has(SERVICES, key) ? `svc_${key}` : null);
export const bedKey = (kind: string) => (BEDS.includes(kind as BedKind) ? `bed_${kind}` : "bed_general");
export const availabilityKey = (a: string) => (a === "limited" ? "availLimited" : a === "unavailable" ? "availUnavailable" : "availAvailable");
export const careStatusKey = (s: string) => `careStatus_${["pending", "accepted", "answered", "completed", "no_show", "declined", "cancelled", "expired"].includes(s) ? s : "pending"}`;
export const careDeclineKey = (r: string) => `careDecline_${has(DECLINE_REASONS, r) ? r : "other"}`;
export const careCancelKey = (r: string) => `careCancel_${has(CANCEL_REASONS, r) ? r : "other"}`;
export const windowKey = (w: string) => `window_${WINDOWS.includes(w as PreferredWindow) ? w : "any"}`;
export const modeKey = (m: ServiceMode | string) => (m === "bed" ? "modeBed" : m === "enquiry" ? "modeEnquiry" : m === "emergency" ? "modeEmergency" : "modeAppointment");

/** The mode a service from the catalogue has (for the add-service form). */
export function catalogueMode(key: string): ServiceMode {
  if (key === "emergency_care") return "emergency";
  if (key === "delivery") return "enquiry";
  if (SERVICE_BED[key]) return "bed";
  return "appointment";
}

/** How a request status looks as a pill. */
export function careMeta(status: CareStatus): { kind: PillKind; icon: PillIcon } {
  if (status === "pending") return { kind: "warn", icon: "hourglass" };
  if (status === "accepted" || status === "answered") return { kind: "ok", icon: "verified" };
  if (status === "completed") return { kind: "ok", icon: "checkCircle" };
  if (status === "declined" || status === "expired" || status === "no_show") return { kind: "warn", icon: "block" };
  return { kind: "neutral", icon: "cancel" };
}

/** How availability looks as a pill. */
export function availabilityMeta(a: Availability): { kind: PillKind; icon: PillIcon } {
  if (a === "available") return { kind: "ok", icon: "checkCircle" };
  if (a === "limited") return { kind: "warn", icon: "hourglass" };
  return { kind: "warn", icon: "block" };
}

/** Rupee amounts with thousands separators ("12,000"). */
export function rupees(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Which fee wording to use, with its values: a range, "from", "up to", one price, or none. */
export function feeText(s: Pick<CareService, "feeMin" | "feeMax">): { key: string; vars: Record<string, string> } | null {
  const { feeMin: lo, feeMax: hi } = s;
  if (lo == null && hi == null) return null;
  if (lo != null && hi != null) return lo === hi ? { key: "feeExact", vars: { min: rupees(lo) } } : { key: "feeRange", vars: { min: rupees(lo), max: rupees(hi) } };
  if (lo != null) return { key: "feeFrom", vars: { min: rupees(lo) } };
  return { key: "feeUpTo", vars: { max: rupees(hi as number) } };
}

/** Can a patient ask for this service in the app now? (The server checks again.) */
export function canAsk(s: Pick<CareService, "mode" | "accepting" | "availability">): boolean {
  return s.mode !== "emergency" && s.accepting && s.availability !== "unavailable";
}

/** True when bed counts are missing or older than `hours`. */
export function bedsStale(reportedAt: string | null | undefined, hours: number, now: number = Date.now()): boolean {
  if (!reportedAt) return true;
  const t = new Date(reportedAt).getTime();
  return !Number.isFinite(t) || now - t > hours * 3600 * 1000;
}

/** "YYYY-MM-DD" for a day `offset` days from today, in Pakistan time. */
export function pkDay(offset = 0, now: number = Date.now()): string {
  return new Date(now + 5 * 3600 * 1000 + offset * 86400 * 1000).toISOString().slice(0, 10);
}

/**
 * The instant for a date and a time typed in Pakistan time ("2026-12-24", "14:30"), or
 * null when either isn't valid.
 */
export function pkInstant(day: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{1,2}:\d{2}$/.test(time)) return null;
  const [h, m] = time.split(":").map(Number);
  if (h > 23 || m > 59) return null;
  const d = new Date(`${day}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00+05:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Bed rows for the edit form: every bed type, with saved numbers where there are any. */
export function bedRows(saved: { kind: BedKind; total: number; free: number }[]): { kind: BedKind; total: string; free: string }[] {
  return BEDS.map((kind) => {
    const s = saved.find((b) => b.kind === kind);
    return { kind, total: s ? String(s.total) : "", free: s ? String(s.free) : "" };
  });
}

/**
 * The bed rows to send (rows left blank are dropped), or the first problem as a text key
 * with the bed type it concerns.
 */
export function bedsToSend(rows: { kind: BedKind; total: string; free: string }[]): { beds: { kind: BedKind; total: number; free: number }[] } | { error: string; kind: BedKind } {
  const beds: { kind: BedKind; total: number; free: number }[] = [];
  for (const r of rows) {
    if (r.total.trim() === "" && r.free.trim() === "") continue;
    const total = Number(r.total.trim() || "0");
    const free = Number(r.free.trim() || "0");
    if (!Number.isInteger(total) || !Number.isInteger(free) || total < 0 || free < 0 || total > 5000) return { error: "enterWholeNumbers", kind: r.kind };
    if (free > total) return { error: "freeMoreThanTotal", kind: r.kind };
    beds.push({ kind: r.kind, total, free });
  }
  return { beds };
}

/** History line key for a request step. */
export function careHistoryKey(h: { status: CareStatus; by: string }): string {
  if (h.status === "pending") return "chRequested";
  if (h.status === "cancelled") return h.by === "requester" ? "chCancelledRequester" : h.by === "system" ? "chCancelledSystem" : "chCancelledStaff";
  return careStatusKey(h.status);
}
