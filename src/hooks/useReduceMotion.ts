import { useSyncExternalStore } from "react";
import { AccessibilityInfo } from "react-native";

// Kept for the whole app, so a sheet knows it on its very first frame.
let on = false;
let started = false;
const listeners = new Set<() => void>();
const set = (value: boolean) => {
  if (value === on) return;
  on = value;
  listeners.forEach((f) => f());
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    AccessibilityInfo.isReduceMotionEnabled().then(set).catch(() => {});
    AccessibilityInfo.addEventListener("reduceMotionChanged", set);
  }
  return () => void listeners.delete(listener);
}

/** True when the phone's "reduce motion" setting is on: sheets then open without sliding (UI/UX M). */
export function useReduceMotion(): boolean {
  return useSyncExternalStore(subscribe, () => on, () => on);
}
