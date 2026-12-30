// The rules of the Digital Donor Card and Edit donor profile, as pure functions
// (tests/donorStage3.test.mjs).
import type { TranslationKey } from "../i18n/translations";
import type { PlaceValue } from "../location/form";
import { isPhone } from "../utils/phone";

/** The donor profile as GET /donors/status sends it. */
export type MyDonor = {
  _id: string;
  fullName?: string;
  mobileNumber?: string;
  bloodType?: string;
  province?: string;
  district?: string;
  location?: { latitude: number | null; longitude: number | null } | null;
  donorType?: "VOLUNTARY" | "COMPENSATION";
  compensationRange?: string | null;
  livesSaved?: number;
  isAvailable?: boolean;
  /** The donor's own choice; null when they never used the switch. */
  availabilitySwitch?: boolean | null;
  nextAvailableDate?: string | null;
  donorCode?: string;
  cardIssuedAt?: string | null;
  createdAt?: string;
};

/**
 * Whether the donor can give blood now. Only the rest after a donation makes a donor not
 * eligible; one who switched their availability off is still eligible, only not reachable.
 */
export function donorStanding(d: Pick<MyDonor, "nextAvailableDate" | "availabilitySwitch" | "isAvailable">, now = Date.now()): "resting" | "off" | "ready" {
  const until = d.nextAvailableDate ? Date.parse(d.nextAvailableDate) : NaN;
  if (until > now) return "resting";
  // A finished rest that the server has not closed yet leaves isAvailable false
  const on = d.availabilitySwitch ?? (d.isAvailable !== false || !Number.isNaN(until));
  return on ? "ready" : "off";
}

export type DonorEdit = {
  fullName: string;
  mobileNumber: string;
  bloodType: string;
  donorType: "VOLUNTARY" | "COMPENSATION";
  compensationRange: string | null;
};

export const editOf = (d: MyDonor): DonorEdit => ({
  fullName: d.fullName ?? "",
  mobileNumber: d.mobileNumber ?? "",
  bloodType: d.bloodType ?? "",
  donorType: d.donorType === "COMPENSATION" ? "COMPENSATION" : "VOLUNTARY",
  compensationRange: d.compensationRange ?? null,
});

/** A donor only has a position when it was taken from their phone. */
export function placeOfDonor(d: MyDonor): PlaceValue {
  const { latitude, longitude } = d.location ?? {};
  const coords = typeof latitude === "number" && typeof longitude === "number" ? { latitude, longitude } : null;
  return { province: d.province ?? "", city: d.district ?? "", addressLine: "", coords, source: coords ? "live" : null };
}

/** "+92 0300 1234567" is the same number as "+92 300 1234567", and only the second can be called. */
const mobileToSave = (typed: string) => typed.trim().replace(/^\+92\s*0+/, "+92 ");

/** What has to be corrected before saving. A number saved earlier may stay as it is. */
export function editProblems(d: MyDonor, edit: DonorEdit): { fullName?: TranslationKey; mobileNumber?: TranslationKey } {
  const mobile = mobileToSave(edit.mobileNumber);
  const digits = mobile.replace(/^\+92/, "").replace(/\D/g, "").length;
  const wrong = mobile.startsWith("+92") ? digits < 9 || digits > 10 || !isPhone(mobile) : !isPhone(mobile);
  return {
    ...(edit.fullName.trim() ? {} : { fullName: "fillFullName" as const }),
    ...(edit.mobileNumber !== (d.mobileNumber ?? "") && wrong ? { mobileNumber: "phoneNotValid" as const } : {}),
  };
}

/** Only what the donor changed, so nothing saved elsewhere in the meantime is written over; null when nothing is. */
export function donorChanges(d: MyDonor, edit: DonorEdit, place: PlaceValue): Record<string, unknown> | null {
  const was = editOf(d);
  const from = placeOfDonor(d);
  const out: Record<string, unknown> = {};
  if (edit.fullName.trim() !== was.fullName.trim()) out.fullName = edit.fullName.trim();
  if (edit.mobileNumber !== was.mobileNumber) out.mobileNumber = mobileToSave(edit.mobileNumber);
  if (edit.bloodType !== was.bloodType) out.bloodType = edit.bloodType;
  const range = edit.donorType === "COMPENSATION" ? edit.compensationRange : null;
  if (edit.donorType !== was.donorType || range !== was.compensationRange) Object.assign(out, { donorType: edit.donorType, compensationRange: range });
  const moved = place.coords?.latitude !== from.coords?.latitude || place.coords?.longitude !== from.coords?.longitude;
  if (place.province !== from.province || place.city !== from.city || moved) {
    // Without a position the old one is cleared: it belongs to the place before
    Object.assign(out, { province: place.province, district: place.city, location: place.coords ?? { latitude: null, longitude: null } });
  }
  return Object.keys(out).length ? out : null;
}

const DAY = 86400000;
/**
 * What is left of the rest after a donation, and the share that is over; null when the end is not
 * known. `percent` is the server's own share, used when the start is not known.
 */
export function recoveryClock(from: number, until: number, now: number, percent?: number | null): { days: number; hours: number; minutes: number; percent: number | null } | null {
  if (!Number.isFinite(until)) return null;
  const left = Math.max(0, until - now);
  const share = Number.isFinite(from) && until > from ? ((now - from) / (until - from)) * 100 : percent;
  return {
    days: Math.floor(left / DAY),
    hours: Math.floor((left % DAY) / 3600000),
    minutes: Math.floor((left % 3600000) / 60000),
    percent: share == null ? null : Math.min(100, Math.max(0, Math.round(share))),
  };
}
