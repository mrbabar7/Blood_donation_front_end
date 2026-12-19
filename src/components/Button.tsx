import React, { useCallback, useEffect, useMemo } from "react";
import { Pressable, StyleSheet, ActivityIndicator, View, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../theme/ThemeContext";
import { shadow, BUTTON_RADIUS } from "../theme/tokens";
import Icon from "./Icon";
import { LinearGradient } from "expo-linear-gradient";
import AppText from "./AppText";
import { useLanguage } from "../context/LanguageContext";
import { createPressLock } from "../utils/pressLock";

type Props = {
  label: string;
  onPress: () => void | Promise<unknown>;
  variant?: "primary" | "secondary" | "outline" | "danger";
  /** Inline spinner + non-clickable. `isLoading` is the preferred name; `loading` is kept for existing call sites. */
  loading?: boolean;
  isLoading?: boolean;
  /** Shown instead of `label` while loading (e.g. "Please wait…"). */
  loadingLabel?: string;
  disabled?: boolean;
  style?: ViewStyle;
  // Optional — existing call sites that don't pass this render exactly as
  // before. Several PDF-spec buttons (Log Out, Post Emergency Request,
  // Search Donors) pair an icon with the label; this makes that possible
  // without every screen hand-rolling its own button.
  icon?: keyof typeof Ionicons.glyphMap;
};

export default function Button({
  label,
  onPress,
  variant = "primary",
  loading,
  isLoading,
  loadingLabel,
  disabled,
  style,
  icon,
}: Props) {
  const { theme } = useAppTheme();
  const { isRTL } = useLanguage();
  const busy = !!(isLoading ?? loading);
  const inactive = !!disabled || busy;
  const bg =
    variant === "primary" ? theme.buttonBottom :
    variant === "secondary" ? theme.secondary :
    variant === "danger" ? "#DE344E" :
    "transparent";
  const border = variant === "outline" ? theme.border : "transparent";
  const textColor = variant === "outline" ? theme.textPrimary : variant === "secondary" ? theme.textInverse : "#FFFFFF";
  const filled = variant !== "outline";
  // Filled buttons are a clean gradient face (no dark bottom edge / border).
  const faceTop = variant === "primary" ? theme.buttonTop : variant === "danger" ? "#EA5D72" : bg;
  const shownLabel = busy && loadingLabel ? loadingLabel : label;
  const gap = isRTL ? "marginLeft" : "marginRight";

  // Synchronous duplicate-tap guard (state alone is one render too late).
  const lock = useMemo(() => createPressLock(), []);
  useEffect(() => () => lock.dispose(), [lock]);
  const handlePress = useCallback(() => {
    if (inactive) return;
    lock.run(onPress);
  }, [inactive, onPress, lock]);

  return (
    <Pressable
      onPress={handlePress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={shownLabel}
      accessibilityState={{ disabled: inactive, busy }}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: bg, borderColor: border, borderWidth: variant === "outline" ? 1 : 0, flexDirection: isRTL ? "row-reverse" : "row", overflow: "hidden" },
        // Loading keeps full opacity (spinner + label show the state); only a
        // genuinely disabled button is dimmed.
        disabled && !busy && { opacity: 0.5 },
        pressed && !inactive && { opacity: 0.88, transform: [{ scale: 0.985 }] },
        style,
      ]}
    >
      {filled && (
        <LinearGradient pointerEvents="none" colors={[faceTop, bg]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
      )}
      {busy ? (
        <View style={[styles.slot, { [gap]: 8 }]}>
          <ActivityIndicator size="small" color={textColor} />
        </View>
      ) : (
        icon && <Icon name={icon} size="small" color={textColor} style={{ [gap]: 8 }} />
      )}
      {/* numberOfLines + flexShrink stop a long label (e.g. "Delete for
          everyone" squeezed into a narrow modal button) from clipping
          outside the button or breaking out of the card — it truncates
          with an ellipsis instead. */}
      <AppText variant="buttonText" style={{ color: textColor, flexShrink: 1 }} numberOfLines={1}>
        {shownLabel}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    height: 56,
    borderRadius: BUTTON_RADIUS,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    paddingHorizontal: 20,
    flexShrink: 1,
  },
  elevated: { ...shadow.button },
  slot: { width: 20, height: 20, alignItems: "center", justifyContent: "center" },
});
