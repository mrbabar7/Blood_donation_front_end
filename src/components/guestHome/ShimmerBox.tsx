import React from "react";
import { StyleProp, ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedStyle } from "react-native-reanimated";
import { useLoop } from "./motion";

const SIN = Easing.inOut(Easing.sin);

// Loading placeholder (a soft pulse). Only animates while the screen is focused.
export default function ShimmerBox({ width, height, radius = 8, color, style }: { width: number | string; height: number; radius?: number; color: string; style?: StyleProp<ViewStyle> }) {
  const v = useLoop(1100, { easing: SIN, pingPong: true });
  const anim = useAnimatedStyle(() => ({ opacity: 0.55 + 0.45 * v.value }));
  return <Animated.View style={[{ width: width as any, height, borderRadius: radius, backgroundColor: color }, anim, style]} />;
}
