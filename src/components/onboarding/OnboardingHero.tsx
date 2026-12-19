// Fixed green hero behind the onboarding slides: gradient, fading dot texture, soft rings (which
// drift slightly as the user swipes) and three small floating drops. Static except for the cheap
// parallax / float transforms, which run on the UI thread.
import React, { memo, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient as SvgLinearGradient, Mask, Pattern, Rect, Stop } from "react-native-svg";

type Props = { width: number; height: number; scrollX: SharedValue<number> };

const DROPS: { left: number; top: number; size: number; color: string; right?: boolean }[] = [
  { left: 36, top: 150, size: 12, color: "rgba(255,255,255,0.28)" },
  { left: 40, top: 300, size: 9, color: "rgba(255,255,255,0.28)", right: true },
  { left: 60, top: 340, size: 8, color: "rgba(255,120,130,0.6)" },
];

function Hero({ width, height, scrollX }: Props) {
  const reduce = useReducedMotion();
  const float = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    float.value = withRepeat(withTiming(1, { duration: 2500, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(float);
  }, [reduce, float]);

  const sx = width / 360;
  const drift = useAnimatedStyle(() => ({ transform: [{ translateX: -(scrollX.value / width) * 18 }] }));
  const bob = useAnimatedStyle(() => ({ transform: [{ translateY: -5 * float.value }, { rotate: "-45deg" }] }));

  return (
    <View pointerEvents="none" style={[styles.hero, { width, height }]}>
      <LinearGradient
        colors={["#17b59c", "#0b816b", "#05473c"]}
        locations={[0, 0.48, 1]}
        start={{ x: 0.3, y: 0 }}
        end={{ x: 0.7, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <Pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse">
            <Circle cx="1" cy="1" r="0.8" fill="#fff" fillOpacity={0.16} />
          </Pattern>
          <SvgLinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.2" stopColor="#fff" />
            <Stop offset="0.85" stopColor="#000" />
          </SvgLinearGradient>
          <Mask id="dotMask" x="0" y="0" width={width} height={height}>
            <Rect x="0" y="0" width={width} height={height} fill="url(#fade)" />
          </Mask>
        </Defs>
        <Rect x="0" y="0" width={width} height={height} fill="url(#dots)" mask="url(#dotMask)" />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, drift]}>
        <Svg width={width} height={height} viewBox="0 0 360 430" preserveAspectRatio="xMidYMin slice">
          <Circle cx="170" cy="180" r="256" fill="none" stroke="#fff" strokeOpacity={0.03} strokeWidth={92} />
          <Circle cx="170" cy="180" r="233" fill="none" stroke="#fff" strokeOpacity={0.045} strokeWidth={46} />
          <Circle cx="170" cy="180" r="210" fill="none" stroke="#fff" strokeOpacity={0.15} strokeWidth={1.5} />
          <Circle cx="342" cy="168" r="48" fill="#fff" fillOpacity={0.07} stroke="#fff" strokeOpacity={0.15} strokeWidth={1.5} />
        </Svg>
      </Animated.View>
      {DROPS.map((d, i) => (
        <Animated.View
          key={i}
          style={[
            {
              position: "absolute",
              left: d.right ? width - (d.left + d.size) * sx : d.left * sx,
              top: d.top,
              width: d.size,
              height: d.size,
              backgroundColor: d.color,
              borderTopLeftRadius: 0,
              borderTopRightRadius: d.size / 2,
              borderBottomLeftRadius: d.size / 2,
              borderBottomRightRadius: d.size / 2,
            },
            bob,
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ hero: { position: "absolute", left: 0, top: 0, overflow: "hidden" } });

export default memo(Hero);
