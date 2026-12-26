// The steps of a new request: details, donors, review. Pure.
import type { StartMethod } from "./lifecycleStartMethod";

export type RequestStep = "details" | "donors" | "review";

/**
 * Units that take one donor each: every Streak, and an Appointment of two or more Units.
 * Null when the request has one Unit, for which several donors may be asked (Q-APT-6).
 */
export const unitsOf = (method: StartMethod, streakUnits: number, apptUnits: number): number | null =>
  method === "streak" ? streakUnits : method === "appointment" && apptUnits > 1 ? apptUnits : null;

/** What is still missing in the details, as the text that says so; null when complete. */
export function detailsGap(x: { method: StartMethod; bloodGroup: string | null; addressId: string | null; apptDate: string | null }): string | null {
  if (!x.bloodGroup) return "newNeedGroup";
  if (!x.addressId) return "newNeedAddress";
  if (x.method === "appointment" && !x.apptDate) return "newNeedDate";
  return null;
}

/**
 * The step after the details. Donors chosen before this screen are not asked for again,
 * unless the request has Units that still need one.
 */
export const afterDetails = (x: { slots: number | null; chosen: number; carried: number }): RequestStep =>
  x.carried > 0 && x.chosen >= (x.slots ?? 1) ? "review" : "donors";
