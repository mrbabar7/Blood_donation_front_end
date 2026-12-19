import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../theme/ThemeContext";
import { radii, typography } from "../theme/tokens";
import Icon from "./Icon";

export default function StatTile({
  label,
  value,
  color,
  icon,
}: {
  label: string;
  value: string | number;
  color?: string;
  // Optional — existing callers that don't pass this render exactly as before.
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const { theme } = useAppTheme();
  const tint = color ?? theme.textPrimary;
  return (
    <View style={[styles.tile, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      {icon ? (
        <View style={[styles.iconWrap, { backgroundColor: tint + "16" }]}>
          <Icon name={icon} size={15} color={tint} />
        </View>
      ) : null}
      <Text style={[styles.value, { color: tint }]}>{value}</Text>
      <Text style={[styles.label, { color: theme.textSecondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingVertical: 16,
    alignItems: "center",
    marginHorizontal: 4,
  },
  iconWrap: {
    width: 28, height: 28, borderRadius: radii.sm,
    alignItems: "center", justifyContent: "center", marginBottom: 6,
  },
  value: { ...typography.h3, marginBottom: 2 },
  label: { ...typography.caption },
});
