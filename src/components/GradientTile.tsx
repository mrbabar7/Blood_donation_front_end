import React from "react";
import { View, StyleSheet, StyleProp, ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { cardDepth } from "../theme/depth";
import { useDesign } from "../theme/redesign";

// New-design icon tile: rounded square with a two-stop gradient face, soft depth and a white icon.
export const TILE_COLORS = {
  teal: ["#30BEAB", "#1EA891"],
  red: ["#EA5D72", "#DE344E"],
  amber: ["#F6A94F", "#E8912F"],
  indigo: ["#717DEB", "#5560D6"],
} as const;

/**
 * Gradient rounded square with a real shadow. The shadow lives on an OUTER view and the rounded
 * clipping on an INNER one: putting both on the same view makes iOS clip the shadow away and forces
 * a slow off-screen render pass for every tile.
 */
export function GradientBox({
  size,
  radius,
  colors,
  glow,
  depth = 1,
  edge,
  style,
  children,
}: {
  size: number;
  radius: number;
  colors: readonly [string, string];
  glow?: string; // colour of the soft glow under the box (iOS); Android keeps the neutral elevation shadow
  depth?: 0 | 1 | 2 | 3;
  edge?: string; // darker bottom edge
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  const d = useDesign();
  return (
    <View
      style={[
        { width: size, height: size, borderRadius: radius },
        cardDepth(d.dark, depth),
        glow ? { shadowColor: glow, shadowOpacity: d.dark ? 0.45 : 0.4, shadowRadius: 10, shadowOffset: { width: 0, height: 5 } } : null,
        style,
      ]}
    >
      <View
        style={{
          flex: 1,
          borderRadius: radius,
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
          borderBottomWidth: edge ? 3 : 0,
          borderBottomColor: edge,
        }}
      >
        <LinearGradient pointerEvents="none" colors={[colors[0], colors[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        {children}
      </View>
    </View>
  );
}

export default function GradientTile({
  kind = "teal",
  size = 44,
  children,
}: {
  kind?: keyof typeof TILE_COLORS;
  size?: number;
  children: React.ReactNode;
}) {
  const c = TILE_COLORS[kind];
  return (
    <GradientBox size={size} radius={Math.round(size * 0.32)} colors={c} glow={c[0]} edge={c[1]}>
      {children}
    </GradientBox>
  );
}
