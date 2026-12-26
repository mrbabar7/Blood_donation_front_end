import { useCallback, useRef, useState } from "react";
import { selectAll, selectionCap, selectionStatus, tapDonor, type PickedDonor } from "../utils/donorSelection";

/**
 * Choosing donors from a paged list, the same on every screen: tap to choose or take off,
 * replace, Select All, Clear All. The rules are in src/utils/donorSelection.ts; the screen
 * keeps the chosen donors, so pages that load or change never touch them.
 */
export function useDonorPicking({ units, limitLeft, value, onChange, known, eligible, fill }: {
  /** One donor per Unit; null when several donors are asked for one Unit. */
  units: number | null;
  /** Donors the seeker can still contact this hour; null until known. */
  limitLeft: number | null;
  value: PickedDonor[];
  onChange: (list: PickedDonor[]) => void;
  /** Donors not chosen yet, when the server counted them all; else null. */
  known: number | null;
  /** The donors of the pages read so far who can be asked. */
  eligible: PickedDonor[];
  /** Reads more pages until `count` donors can be asked; returns all of them. */
  fill: (count: number) => Promise<PickedDonor[]>;
}) {
  const cap = selectionCap(units, limitLeft);
  const latest = useRef({ value, cap });
  latest.current = { value, cap };
  /** The chosen donor whose place the next tap takes. */
  const [replacing, setReplacing] = useState<string | null>(null);
  const [fullNote, setFullNote] = useState(false);
  const [filling, setFilling] = useState(false);
  const target = value.find((x) => x.id === replacing) ?? null;
  const status = selectionStatus({ chosen: value.length, units: units ?? value.length, known, limitLeft });

  const change = (list: PickedDonor[]) => {
    setFullNote(false);
    setReplacing(null);
    onChange(list);
  };
  const tap = (donor: PickedDonor) => {
    // One Unit has one place, so another donor takes it at once
    const place = target?.id ?? (units === 1 ? value[0]?.id : null) ?? null;
    const r = tapDonor(value, donor, cap, place);
    if (r.full) return setFullNote(true);
    change(r.list);
  };
  const act = useRef(tap);
  act.current = tap;
  const chooseAll = async () => {
    setFilling(true);
    const pool = await fill(cap).catch(() => eligible);
    setFilling(false);
    // The seeker may have tapped a donor while pages were read
    change(selectAll(latest.current.value, pool, latest.current.cap));
  };

  return {
    cap,
    status,
    target,
    fullNote,
    filling,
    /** Never changes, so a row is not drawn again when another one is chosen. */
    tap: useCallback((donor: PickedDonor) => act.current(donor), []),
    chooseAll,
    clear: () => change([]),
    remove: (id: string) => change(value.filter((x) => x.id !== id)),
    replace: (id: string | null) => {
      setFullNote(false);
      setReplacing((cur) => (cur === id ? null : id));
    },
  };
}
export type DonorPicking = ReturnType<typeof useDonorPicking>;
