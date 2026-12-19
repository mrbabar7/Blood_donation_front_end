import React from "react";
import { View, ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useAppTheme } from "../theme/ThemeContext";
import { radii } from "../theme/tokens";
import { cardDepth } from "../theme/depth";

// Bordered surface with a soft layered shadow (3D depth, see theme/depth.ts):
// the 1px border still defines the block in both light and dark mode.
export default function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const { theme } = useAppTheme();
  return (
    <View
      style={[
        cardDepth(theme.mode === "dark", 2),
        {
          backgroundColor: theme.surface,
          borderRadius: radii.lg,
          padding: 16,
          borderWidth: 1,
          borderColor: theme.border,
        },
        style,
      ]}
    >
      {theme.mode !== "dark" && <LinearGradient pointerEvents="none" colors={["rgba(255,255,255,0.75)", "rgba(255,255,255,0)"]} start={{ x: 0, y: 0 }} end={{ x: 0.55, y: 0.55 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: radii.lg - 1 }} />}
      {children}
    </View>
  );
}
