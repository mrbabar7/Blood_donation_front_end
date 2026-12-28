// What the "Call alerts" checklist shows on this phone. Kept free of React so that it can be tested.
import type { PhoneStatus } from "../../modules/incoming-calls";

export type AlertItem = "notifications" | "callChannel" | "microphone" | "fullScreen" | "battery" | "autoStart" | "popups" | "bluetooth";
export type AlertRow = { item: AlertItem; state: "on" | "off" | "unknown" };

/** `phone` is null on iOS, where Apple's own call screen needs nothing but these two. */
export function alertRows(p: { notifications: boolean; microphone: boolean; bluetooth: boolean | null; androidApi: number; phone: PhoneStatus | null }): { needed: AlertRow[]; optional: AlertRow[] } {
  const row = (item: AlertItem, on: boolean): AlertRow => ({ item, state: on ? "on" : "off" });
  const needed = [row("notifications", p.notifications), row("microphone", p.microphone)];
  const optional: AlertRow[] = [];
  if (p.phone) {
    // Only worth a row once notifications are on and this one category is still not
    if (p.notifications && !p.phone.callChannel) needed.splice(1, 0, row("callChannel", false));
    if (p.androidApi >= 34) needed.push(row("fullScreen", p.phone.fullScreen));
    optional.push(row("battery", p.phone.battery));
    if (p.phone.autoStart) optional.push({ item: "autoStart", state: "unknown" });
    if (p.phone.popups) optional.push({ item: "popups", state: "unknown" });
    if (p.bluetooth !== null) optional.push(row("bluetooth", p.bluetooth));
  }
  return { needed, optional };
}

/** The hint above the calls: something needed for ringing is off, or this maker is known to stop apps. */
export const alertsNeedLook = (notifications: boolean, phone: PhoneStatus | null) =>
  !notifications || (!!phone && (!phone.callChannel || !phone.fullScreen || phone.autoStart));
