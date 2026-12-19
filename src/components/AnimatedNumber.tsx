import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Text, TextProps } from "react-native";

// Counts up from 0 to the number the first time it appears (and whenever it changes), so the stat
// tiles feel alive. Anything that is not "<digits><suffix>" (for example "—" or "Ready") is shown as is.
export default function AnimatedNumber({ value, ...rest }: { value: string | number } & TextProps) {
  const text = String(value);
  const m = /^(\d+)(\D*)$/.exec(text);
  const target = m ? parseInt(m[1], 10) : 0;
  const suffix = m ? m[2] : "";
  const anim = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(m ? 0 : target);

  useEffect(() => {
    if (!m) return;
    anim.setValue(0);
    const id = anim.addListener(({ value: v }) => setShown(Math.round(v)));
    Animated.timing(anim, { toValue: target, duration: 750, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => anim.removeListener(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return <Text {...rest}>{m ? `${shown}${suffix}` : text}</Text>;
}
