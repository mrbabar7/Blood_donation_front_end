import React, { useEffect, useRef } from "react";
import { Animated, AccessibilityInfo, Easing, StyleProp, ViewStyle } from "react-native";

// Entrance animation: fades in while rising 14px. Native-driver only (no JS-thread
// work after the first frame). Skipped entirely when the OS "reduce motion" setting is on.
export default function FadeUp({
  children,
  delay = 0,
  duration = 480,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled) return;
        if (reduce) return v.setValue(1);
        Animated.timing(v, { toValue: 1, duration, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      });
    return () => {
      cancelled = true;
    };
  }, [v, delay, duration]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}
