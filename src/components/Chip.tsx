import React from "react";
import { Pressable, Text, StyleSheet } from "react-native";
import { useAppTheme } from "../theme/ThemeContext";
import { radii, typography } from "../theme/tokens";

export default function Chip({
  label,
  selected,
  onPress,
  tone = "primary",
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  tone?: "primary" | "accent";
}) {
  const { theme } = useAppTheme();
  const activeColor = tone === "accent" ? theme.accent : theme.primary;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? activeColor + "22" : theme.surfaceAlt,
          borderColor: selected ? activeColor : "transparent",
        },
        pressed && { opacity: 0.75 },
      ]}
    >
      <Text style={[typography.label, { color: selected ? activeColor : theme.textSecondary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    marginRight: 8,
    marginBottom: 8,
  },
});
