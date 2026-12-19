import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Text, TextProps } from "react-native";

// Counts up to `value` (and again whenever it changes). Formats with thousands separators, or
// through `format` (for strings like "{n} min" or "LIVE · {n} ACTIVE DONORS"). Shows the final
// number straight away when the OS "reduce motion" setting is on.
export default function CountUp({
  value,
  format,
  duration = 1400,
  ...rest
}: { value: number; format?: (n: number) => string; duration?: number } & TextProps) {
  const [shown, setShown] = useState(0);
  const current = useRef(0);

  useEffect(() => {
    let raf = 0;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled) return;
        const from = current.current;
        if (reduce || from === value) {
          current.current = value;
          setShown(value);
          return;
        }
        const start = Date.now();
        const step = () => {
          const p = Math.min(1, (Date.now() - start) / duration);
          const n = Math.round(from + (value - from) * (1 - Math.pow(1 - p, 3)));
          current.current = n;
          setShown(n);
          if (p < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [value, duration]);

  return <Text {...rest}>{format ? format(shown) : shown.toLocaleString()}</Text>;
}
