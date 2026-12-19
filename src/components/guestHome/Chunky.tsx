import React from "react";
import { Platform, Pressable, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { BUTTON_RADIUS } from "../../theme/tokens";

// The design's key button: clean gradient face, fully curved (BUTTON_RADIUS), no dark bottom ledge.
// `edge` is now only used as the 1px outline colour of the white "outline" variant.
export const CHUNKY = {
  red: { colors: ["#EA5D72", "#D12B45"] as const, edge: "#8E1228", glow: "#D12B45" },
  teal: { colors: ["#0D8772", "#0B806B"] as const, edge: "#003B31", glow: "#0B806B" },
  white: { colors: ["#FFFFFF", "#FFFFFF"] as const, edge: "rgba(0,40,32,0.35)", glow: "#000000" },
  outline: { colors: ["#FFFFFF", "#FFFFFF"] as const, edge: "#D3DEDA", glow: "#000000" },
};

export default function Chunky({
  variant,
  height = 52,
  radius = BUTTON_RADIUS,
  // Kept so existing call sites (ledge={3}/{4}) keep compiling; the ledge itself is gone.
  ledge: _ledge,
  onPress,
  accessibilityLabel,
  style,
  children,
}: {
  variant: keyof typeof CHUNKY;
  height?: number;
  radius?: number;
  ledge?: number;
  onPress: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const c = CHUNKY[variant];
  const glow = variant === "red" || variant === "teal";
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={style}>
      {({ pressed }) => (
        <View
          style={[
            // Solid backing in the face colour so the soft shadow follows the pill shape.
            { borderRadius: radius, backgroundColor: c.colors[1] },
            glow && Platform.OS === "ios" ? { shadowColor: c.glow, shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 8 } } : null,
            glow && Platform.OS === "android" ? { elevation: 4 } : null,
            // Outline variant: only a light 1px outline so the white face stays visible.
            variant === "outline" ? { borderWidth: 1, borderColor: c.edge } : null,
          ]}
        >
          <View
            style={{
              height: variant === "outline" ? height - 2 : height,
              borderRadius: radius,
              overflow: "hidden",
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "row",
              transform: [{ scale: pressed ? 0.98 : 1 }],
            }}
          >
            <LinearGradient pointerEvents="none" colors={[c.colors[0], c.colors[1]]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
            {children}
          </View>
        </View>
      )}
    </Pressable>
  );
}
