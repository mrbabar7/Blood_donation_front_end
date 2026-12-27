// Finding a blood bank, without any screen: the words for what the server says about a
// bank's stock and hours.
export type Availability = "high" | "medium" | "low" | "none" | "ask";
export type BankLevel = { component: string; bloodGroup: string; level: "high" | "medium" | "low" };
export type BankHours = { open24h?: boolean; openMinutes?: number | null; closeMinutes?: number | null; operatingDays?: string[]; openNow?: boolean | null };
type Words = { key: string; vars?: Record<string, string> };

export const FINDER_COMPONENT = "red_cells"; // what most people are asked for

/** `kind` picks the colours: good news, a warning, or neither. */
export const AVAILABILITY: Record<Availability, { key: string; short: string; kind: "ok" | "warn" | "off" }> = {
  high: { key: "bfInStock", short: "bfGood", kind: "ok" },
  medium: { key: "bfSomeStock", short: "bfSome", kind: "ok" },
  low: { key: "bfLowStock", short: "bfLow", kind: "warn" },
  none: { key: "bfNoStock", short: "bfNone", kind: "off" },
  ask: { key: "bfAskBank", short: "bfAsk", kind: "off" },
};
export const availabilityOf = (a?: string | null) => AVAILABILITY[(a ?? "ask") as Availability] ?? AVAILABILITY.ask;

/** What a bank's page shows for one blood group. Old numbers are never shown as current. */
export const levelAt = (bank: { levels?: BankLevel[]; stockFresh?: boolean }, component: string, bloodGroup: string): Availability =>
  !bank.stockFresh ? "ask" : (bank.levels ?? []).find((l) => l.component === component && l.bloodGroup === bloodGroup)?.level ?? "none";

/** 1200 -> "8:00 PM". */
export function clockText(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** The hours as they are, such as "9:00 AM to 5:00 PM". */
export function hoursText(b: BankHours): Words {
  if (b.open24h) return { key: "bfOpen24" };
  if (b.openMinutes == null || b.closeMinutes == null) return { key: "bfAskHours" };
  return { key: "bfHours", vars: { from: clockText(b.openMinutes), to: clockText(b.closeMinutes) } };
}

/** Whether it is open now, as the server worked it out in Pakistan time. */
export function openText(b: BankHours): Words & { open: boolean | null } {
  if (b.openNow == null) return { key: "bfAskHours", open: null };
  if (!b.openNow) return { key: "bfClosed", open: false };
  if (b.open24h || b.closeMinutes == null) return { key: "bfOpen24", open: true };
  return { key: "bfOpenUntil", vars: { time: clockText(b.closeMinutes) }, open: true };
}
