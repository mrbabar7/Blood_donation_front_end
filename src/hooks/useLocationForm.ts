import { useCallback, useEffect, useReducer, useRef } from "react";
import { useLanguage } from "../context/LanguageContext";
import { useRegions } from "./useRegions";
import { describePoint, detectPlace, type PlaceResult } from "../location/device";
import { BLANK, locationReducer, newLocationForm, type LocateStage, type PlaceValue } from "../location/form";
import type { LatLng } from "../location/resolve";

/**
 * The state of an address form: the place itself, how it was entered, and what the phone is
 * doing. `withLine`: the form has an address line, so a position without one is not enough.
 */
export function useLocationForm({ withLine = true, only, initial }: { withLine?: boolean; only?: string[]; initial?: () => PlaceValue } = {}) {
  const { isRTL } = useLanguage();
  const names = useRegions();
  const [state, dispatch] = useReducer(locationReducer, undefined, () => newLocationForm(initial?.()));
  // Only the newest attempt may change the form: one that was cancelled, or finishes after the
  // person went on by hand, is dropped.
  const run = useRef(0);
  useEffect(() => () => { run.current += 1; }, []);
  const latest = useRef({ regions: names.regions, urdu: isRTL, only });
  latest.current = { regions: names.regions, urdu: isRTL, only };

  const attempt = useCallback(async (work: (onStage: (s: LocateStage) => void) => Promise<PlaceResult>) => {
    const mine = ++run.current;
    const current = () => mine === run.current;
    const res = await work((stage) => current() && dispatch({ type: "stage", stage })).catch((): PlaceResult => ({ ok: false, problem: "no_position" }));
    if (!current()) return;
    if (!res.ok) dispatch({ type: "failed", problem: res.problem });
    else if (latest.current.only && !latest.current.only.includes(res.place.province)) dispatch({ type: "failed", problem: "not_covered" });
    else dispatch({ type: "found", place: res.place });
  }, []);

  const useCurrent = useCallback(
    () => attempt((onStage) => detectPlace(latest.current.regions, { needAddress: withLine, urdu: latest.current.urdu, onStage })),
    [attempt, withLine],
  );
  /** A point tapped on the map is resolved exactly like the current position. */
  const usePoint = useCallback(
    (at: LatLng) =>
      attempt(async (onStage) => {
        onStage("address");
        const res = await describePoint(at, latest.current.regions, { needAddress: withLine, urdu: latest.current.urdu });
        return res.ok ? { ok: true, place: { ...res.place, pinned: true } } : res;
      }),
    [attempt, withLine],
  );
  /** Anything the person does by hand ends a running attempt. */
  const byHand = useCallback((action: Parameters<typeof dispatch>[0]) => {
    run.current += 1;
    dispatch(action);
  }, []);

  return {
    ...names,
    state,
    value: state.value,
    busy: state.stage !== null,
    withLine,
    only,
    useCurrent,
    usePoint,
    cancel: useCallback(() => byHand({ type: "cancelled" }), [byHand]),
    useManual: useCallback(() => byHand({ type: "manual" }), [byHand]),
    undo: useCallback(() => byHand({ type: "undo" }), [byHand]),
    reset: useCallback((value: PlaceValue = BLANK) => byHand({ type: "reset", value }), [byHand]),
    setProvince: useCallback((province: string) => byHand({ type: "province", province }), [byHand]),
    setCity: useCallback((city: string) => byHand({ type: "city", city, regions: latest.current.regions }), [byHand]),
    setAddressLine: useCallback((text: string) => byHand({ type: "addressLine", text }), [byHand]),
  };
}

export type LocationFormApi = ReturnType<typeof useLocationForm>;
