// What the blood stock pages know without asking the server: names, form checks, and the
// key that makes a repeated press harmless.
import type { BagState, StockLine } from "../api/bloodStock";
import { displayDateToIso } from "./wizard";

export const BLOOD_GROUPS = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"] as const;
export const SOURCE_KEY: Record<string, string> = { donation: "sourceDonation", other_bank: "sourceOtherBank", other: "sourceOther", transfer_in: "sourceTransfer" };
export const DISCARD_REASON_KEY: Record<string, string> = {
  damaged: "discardDamaged",
  failed_screening: "discardScreening",
  temperature: "discardTemperature",
  recalled: "discardRecalled",
  missing: "discardMissing",
  entry_mistake: "discardMistake",
  other: "discardOther",
};
export const BAG_STATE_KEY: Record<BagState, string> = {
  testing: "bagTesting",
  free: "bagFree",
  held: "bagHeld",
  issued: "bagIssued",
  expired: "bagExpired",
  discarded: "bagDiscarded",
  transferred: "bagTransferred",
};
export const OPERATION_KEY: Record<string, string> = {
  received: "stockReceived",
  cleared: "stockCleared",
  back_to_testing: "stockBackToTesting",
  discarded: "stockDiscarded",
  expired: "stockExpired",
  transfer_out: "stockTransferOut",
  transfer_in: "stockTransferIn",
  held: "stockHeld",
  hold_changed: "stockHoldChanged",
  hold_extended: "stockHoldExtended",
  hold_released: "stockHoldReleased",
  issued: "stockIssued",
};

/** The bags of one blood group, for one component or all of them. */
export function groupTotals(stock: StockLine[], bloodGroup: string, component: string | null) {
  const out = { free: 0, held: 0, testing: 0, expiringSoon: 0 };
  for (const s of stock) {
    if (s.bloodGroup !== bloodGroup || (component && s.component !== component)) continue;
    out.free += s.free;
    out.held += s.held;
    out.testing += s.testing;
    out.expiringSoon += s.expiringSoon;
  }
  return out;
}

/** Free and held bags of one component, for each blood group, over some branches. */
export const groupBars = (branches: { stock: StockLine[] }[], component: string) =>
  BLOOD_GROUPS.map((group) => {
    const { free, held } = groupTotals(branches.flatMap((b) => b.stock), group, component);
    return { group, free, held };
  });

/** What expires soon in some branches: one entry for each blood group and component. */
export function expiringLines(branches: { stock: StockLine[] }[]) {
  const all = branches.flatMap((b) => b.stock);
  const components = [...new Set(all.map((s) => s.component))];
  return components.flatMap((component) => BLOOD_GROUPS.map((group) => ({ component, group, n: groupTotals(all, group, component).expiringSoon }))).filter((x) => x.n > 0);
}

/** Free and held bags of what a patient can be given for a low blood group: whole blood and red cells. */
export function groupStock(branches: { stock: StockLine[] }[], group: string) {
  const all = branches.flatMap((b) => b.stock);
  const [a, b] = ["whole_blood", "red_cells"].map((x) => groupTotals(all, group, x));
  return { free: a.free + b.free, held: a.held + b.held };
}

const DAY = 86400000;
const pktDay = (ms: number) => Math.floor((ms + 5 * 3600000) / DAY);

/** How an expiry reads. With only a date on the label, bags stop being usable as it begins. */
export function expiryView(expiresAt: string, now: number = Date.now()): { key: "bagsExpired" | "bagsExpireToday" | "bagsExpireIn"; n: number; urgent: boolean } {
  const at = Date.parse(expiresAt);
  if (!(at > now)) return { key: "bagsExpired", n: 0, urgent: true };
  // The last moment they can be used: a second before the expiry begins.
  const n = pktDay(at - 1000) - pktDay(now);
  return n <= 0 ? { key: "bagsExpireToday", n: 0, urgent: true } : { key: "bagsExpireIn", n, urgent: n <= 3 };
}

export type StockForm = {
  bloodGroup: string;
  component: string;
  units: string;
  collectedOn: string;
  expiresOn: string;
  expiresTime: string;
  bagNumbers: string;
  source: string;
  sourceName: string;
  reference: string;
  note: string;
};
export const emptyStockForm = (): StockForm => ({
  bloodGroup: "", component: "", units: "", collectedOn: "", expiresOn: "", expiresTime: "", bagNumbers: "", source: "donation", sourceName: "", reference: "", note: "",
});

/** Bag numbers as typed or scanned: one per line, or separated by commas. */
export const splitBagNumbers = (text: string) => text.split(/[\n,;]+/).map((x) => x.replace(/\s+/g, "")).filter(Boolean);

/** Checks new bags before sending them. The errors are text keys; the server checks again. */
export function stockPayload(f: StockForm, { today, maxUnits = 200 }: { today: string; maxUnits?: number }) {
  const errors: Partial<Record<keyof StockForm, string>> = {};
  if (!(BLOOD_GROUPS as readonly string[]).includes(f.bloodGroup)) errors.bloodGroup = "chooseBloodGroup";
  if (!f.component) errors.component = "chooseComponent";
  const units = Number(f.units.trim());
  if (!/^\d+$/.test(f.units.trim()) || units < 1 || units > maxUnits) errors.units = "bagsRange";
  const collectedOn = displayDateToIso(f.collectedOn);
  const expiresOn = displayDateToIso(f.expiresOn);
  const time = f.expiresTime.trim();
  if (!collectedOn) errors.collectedOn = "invalidDate";
  else if (collectedOn > today) errors.collectedOn = "collectedFuture";
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) errors.expiresTime = "invalidExpiryTime";
  if (!expiresOn) errors.expiresOn = "invalidDate";
  else if (expiresOn < today || (expiresOn === today && !time)) errors.expiresOn = "alreadyExpired";
  else if (collectedOn && expiresOn < collectedOn) errors.expiresOn = "expiryBeforeCollection";
  const bagNumbers = splitBagNumbers(f.bagNumbers);
  if (bagNumbers.length && !errors.units && bagNumbers.length !== units) errors.bagNumbers = "bagNumbersCount";
  return {
    errors,
    payload: {
      bloodGroup: f.bloodGroup, component: f.component, units, collectedOn, expiresOn, expiresTime: time, bagNumbers,
      source: f.source, sourceName: f.sourceName.trim(), reference: f.reference.trim(), note: f.note.trim(),
    },
  };
}

/**
 * One key per action: pressing again after a lost connection sends the same key, and
 * changing anything makes a new one. Call `done` when it was saved.
 */
export function actionKeys(make: () => string) {
  let last: { what: string; key: string } | null = null;
  return {
    keyFor(...what: unknown[]) {
      const text = JSON.stringify(what);
      if (last?.what !== text) last = { what: text, key: make() };
      return last.key;
    },
    done() {
      last = null;
    },
  };
}
