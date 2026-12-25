import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/** True when the phone's "reduce motion" setting is on: sheets then open without sliding (UI/UX M). */
export function useReduceMotion(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => live && setOn(value))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return on;
}
