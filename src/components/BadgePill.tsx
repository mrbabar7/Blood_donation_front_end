import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { useLanguage } from "../context/LanguageContext";
import { Ionicons } from "@expo/vector-icons";
import { radii, typography } from "../theme/tokens";
import { sansWeight } from "../theme/typography";
import Icon from "./Icon";

// `icon` is optional and additive — existing call sites (DonorDashboard,
// requests tab) that don't pass it render exactly as before. Passing one
// (e.g. "water" for a blood-type pill, a status glyph for a status pill)
// gives the badge a more finished, iconography-led look without touching
// any current usage.
export default function BadgePill({
  label,
  color,
  bg,
  icon,
}: {
  label: string;
  color: string;
  bg: string;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const { isRTL } = useLanguage();
  return (
    <View style={[styles.pill, { backgroundColor: bg }, isRTL && { flexDirection: "row-reverse" }]}>
      {icon && <Icon name={icon} size={12} color={color} style={isRTL ? { marginLeft: 4 } : { marginRight: 4 }} />}
      <Text style={[typography.caption, { color, fontFamily: sansWeight("bold") }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    alignSelf: "flex-start",
  },
});
