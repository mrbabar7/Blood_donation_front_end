import React from "react";
import { StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useDesign } from "../theme/redesign";

// Soft mint glow at the top-right of a screen (new design: same glow in light and dark, for
// donor and seeker alike) so the page background has depth instead of a flat colour.
// Purely decorative: absolute, no touches. The `color` prop is kept for existing callers.
export default function GlowBackground(_props: { color?: string; dark?: boolean }) {
  const d = useDesign();
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[d.glow, d.canvas]}
      start={{ x: 1, y: 0 }}
      end={{ x: 0.2, y: 1 }}
      style={styles.glow}
    />
  );
}
const styles = StyleSheet.create({ glow: { position: "absolute", top: 0, left: 0, right: 0, height: 360 } });
