import { useEffect, useSyncExternalStore } from "react";
import { popupTurns, type PopupNeed } from "../utils/popupTurn";

/** Asks for the screen for one overlay. True while it may be shown. */
export function usePopupTurn(name: string, need: PopupNeed): boolean {
  useEffect(() => {
    popupTurns.set(name, need);
  }, [name, need]);
  useEffect(() => () => popupTurns.set(name, "none"), [name]);
  const current = useSyncExternalStore(popupTurns.subscribe, popupTurns.current, popupTurns.current);
  return current === name;
}
