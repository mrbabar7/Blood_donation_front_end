import React, { useEffect, useRef } from "react";
import { Animated, StyleProp, View, ViewStyle, DimensionValue } from "react-native";
import { useLanguage } from "../context/LanguageContext";
import { useReduceMotion } from "../hooks/useReduceMotion";
import { useDesign } from "../theme/redesign";
import { radii } from "../theme/tokens";

// Lightweight shimmering placeholder — plain Animated (no extra native deps)
// so it's safe to drop in anywhere a card/row is still loading.
export default function Skeleton({
  width = "100%",
  height = 16,
  radius = radii.sm,
  style,
}: {
  width?: DimensionValue;
  height?: number;
  radius?: number;
  style?: ViewStyle;
}) {
  const d = useDesign();
  const still = useReduceMotion();
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (still) return opacity.setValue(1);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.45, duration: 750, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 750, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, still]);

  return (
    <Animated.View
      style={[
        { width, height, borderRadius: radius, backgroundColor: d.track, opacity },
        style,
      ]}
    />
  );
}

/** The placeholders of one page or card, read by a screen reader as a single "Loading". */
export function SkeletonGroup({ children, style, testID }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  const { t } = useLanguage();
  return (
    <View testID={testID} accessible accessibilityLabel={t("loading")} accessibilityState={{ busy: true }} style={style}>
      {children}
    </View>
  );
}
