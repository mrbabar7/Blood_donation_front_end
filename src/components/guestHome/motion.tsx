// Shared motion helpers for the Guest Home. Everything runs on the UI thread (Reanimated) and obeys
// two rules so the page stays light:
//   * loops only run while the screen is focused (ActiveCtx) and never with "reduce motion" on,
//   * "reveal on scroll" runs once per section, driven by the scroll position (no JS work per frame).
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { StyleProp, ViewStyle, LayoutChangeEvent } from "react-native";
import { useFocusEffect } from "expo-router";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";

export const ActiveCtx = createContext(true);
export const ScrollCtx = createContext<{ scrollY: SharedValue<number>; viewH: number } | null>(null);
export const RevealShownCtx = createContext<SharedValue<number> | null>(null);

export const EASE_SIN = Easing.inOut(Easing.sin);
export const EASE_OUT = Easing.out(Easing.cubic);

/** true while this screen is the focused one (pushed screens keep it mounted underneath). */
export function useScreenFocused(): boolean {
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );
  return focused;
}

/**
 * 0 -> 1 repeating forever. `pingPong` goes 0 -> 1 -> 0 (total time = `duration`).
 * Stays at 0 while the screen is not focused or "reduce motion" is on.
 */
export function useLoop(
  duration: number,
  opts: { easing?: (t: number) => number; delay?: number; pingPong?: boolean } = {}
): SharedValue<number> {
  const active = useContext(ActiveCtx);
  const reduce = useReducedMotion();
  const v = useSharedValue(0);
  const { easing = Easing.linear, delay = 0, pingPong = false } = opts;
  useEffect(() => {
    cancelAnimation(v);
    v.value = 0;
    if (!active || reduce) return;
    v.value = withDelay(delay, withRepeat(withTiming(1, { duration: pingPong ? duration / 2 : duration, easing }), -1, pingPong));
    return () => cancelAnimation(v);
    // `easing` is intentionally not a dependency (callers pass stable module-level easings)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, reduce, duration, delay, pingPong, v]);
  return v;
}

/** Section wrapper: fades + rises once when it scrolls into view. */
export function Reveal({ children, style, delay = 0 }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; delay?: number }) {
  const ctx = useContext(ScrollCtx);
  const reduce = useReducedMotion();
  const fallback = useSharedValue(0);
  const scrollY = ctx?.scrollY ?? fallback;
  const viewH = ctx?.viewH ?? 0;
  const enabled = !!ctx && !reduce;
  const y = useSharedValue(-1);
  const shown = useSharedValue(enabled ? 0 : 1);

  useAnimatedReaction(
    () => enabled && shown.value === 0 && y.value >= 0 && scrollY.value + viewH * 0.94 > y.value,
    (go, prev) => {
      if (go && !prev) shown.value = withDelay(delay, withTiming(1, { duration: 550, easing: EASE_OUT }));
    }
  );

  const anim = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateY: (1 - shown.value) * 20 }] }));
  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      y.value = e.nativeEvent.layout.y;
    },
    [y]
  );
  return (
    <RevealShownCtx.Provider value={shown}>
      <Animated.View style={[style, anim]} onLayout={onLayout}>
        {children}
      </Animated.View>
    </RevealShownCtx.Provider>
  );
}
