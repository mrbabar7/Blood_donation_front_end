// Choosing donors for a request. Pure: the screens keep the list, these functions change
// it. A donor is never in the list twice, and the list never grows past the cap: the
// Units of the request and the donors the seeker can still contact this hour.
export type PickedDonor = { id: string; name: string };

/** How many donors can be chosen. `units`: null when several donors are asked for one Unit. */
export const selectionCap = (units: number | null, limitLeft: number | null): number =>
  Math.max(0, Math.min(units ?? Infinity, limitLeft ?? Infinity));

const has = (list: PickedDonor[], id: string) => list.some((x) => x.id === id);

/**
 * A tap on a donor. Chosen donors are taken off the list; with `replaceId` the tapped
 * donor takes that donor's place (the same Unit). `full`: nothing changed, no place left.
 */
export function tapDonor(list: PickedDonor[], donor: PickedDonor, cap: number, replaceId: string | null = null): { list: PickedDonor[]; full: boolean } {
  if (has(list, donor.id)) return { list: list.filter((x) => x.id !== donor.id), full: false };
  if (replaceId && has(list, replaceId)) return { list: list.map((x) => (x.id === replaceId ? donor : x)), full: false };
  if (list.length >= cap) return { list, full: true };
  return { list: [...list, donor], full: false };
}

/** Select All: keeps the donors already chosen and adds eligible ones, in order, up to the cap. */
export function selectAll(list: PickedDonor[], eligible: PickedDonor[], cap: number): PickedDonor[] {
  const out = [...list];
  for (const x of eligible) {
    if (out.length >= cap) break;
    if (!has(out, x.id)) out.push(x);
  }
  return out;
}

/** Donors handed over in a route, e.g. from Guided Search. Anything unreadable is ignored. */
export function parsePicked(raw: unknown): PickedDonor[] {
  if (typeof raw !== "string" || !raw) return [];
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    const out: PickedDonor[] = [];
    for (const x of list) if (x && typeof x.id === "string" && x.id && !has(out, x.id)) out.push({ id: x.id, name: String(x.name ?? "") });
    return out;
  } catch {
    return [];
  }
}

export type SelectionNote = { key: string; vars: Record<string, number> };

/**
 * Where the selection stands. `known`: eligible donors not chosen yet, as the server
 * counted them; null until it answered. `note` is the one thing worth saying.
 */
export function selectionStatus({ chosen, units, known, limitLeft }: { chosen: number; units: number; known: number | null; limitLeft: number | null }): {
  chosen: number;
  open: number;
  percent: number;
  full: boolean;
  note: SelectionNote | null;
} {
  const cap = selectionCap(units, limitLeft);
  const open = Math.max(0, units - chosen);
  let note: SelectionNote | null = null;
  if (open === 0) note = { key: "selAllUnits", vars: { units } };
  else if (limitLeft != null && limitLeft < units && chosen >= cap) note = { key: "selLimit", vars: { n: limitLeft } };
  else if (known != null && chosen + known < units) note = { key: chosen + known === 0 ? "selNone" : chosen + known === 1 ? "selShortOne" : "selShort", vars: { n: chosen + known, units, open: units - chosen - known } };
  return { chosen, open, percent: units ? Math.min(100, Math.round((chosen / units) * 100)) : 0, full: chosen >= cap, note };
}
