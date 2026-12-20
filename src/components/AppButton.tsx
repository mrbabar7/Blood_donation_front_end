import React, { useCallback, useEffect, useMemo } from "react";
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { BUTTON_RADIUS } from "../theme/tokens";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { MaterialSymbolName } from "../theme/materialSymbolPaths";
import Icon from "./Icon";
import AppText from "./AppText";
import { createPressLock } from "../utils/pressLock";

// Full-width action button with a real, inline loading state.
//
//   <AppButton
//     label={t("signInTab")}
//     isLoading={loading}
//     loadingLabel={t("loggingIn")}
//     onPress={submit}              // async handlers are fine
//   />
//
// Behaviour
//   * While `isLoading` the button is non-interactive, keeps FULL opacity (no
//     blur/fade) and shows a contrasting <ActivityIndicator> inline, in the same
//     slot an icon would use, followed by `loadingLabel` (or the normal label).
//   * Height is fixed, so the button never changes size while loading.
//   * Duplicate taps are blocked synchronously (a ref lock, not just state), so
//     two taps in the same frame cannot start two requests. If `onPress` returns
//     a promise the lock is released when it settles; otherwise after a short
//     debounce. `isLoading` must still be driven by the caller's real async work
//     and reset in `finally`.
//   * Accessibility: role=button, busy + disabled state, and the announced label
//     follows the visible label (loadingLabel while loading).
//   * RTL: content order and icon spacing follow the app's language direction.
//
// Colours come from useDesign() (same teal/red/ink tokens the screens already
// use); the label uses the shared `buttonText` typography role.

type Props = {
  label: string;
  onPress: () => void | Promise<unknown>;
  /** "redOutline": outlined with red text, for actions that end something. */
  variant?: "primary" | "outline" | "red" | "redOutline";
  isLoading?: boolean;
  /** Shown instead of `label` while loading, e.g. "Logging in…". */
  loadingLabel?: string;
  disabled?: boolean;
  icon?: MaterialSymbolName;
  ionIcon?: keyof typeof Ionicons.glyphMap;
  /** Custom leading element (e.g. the multicolour Google mark); replaces `icon`. */
  adornment?: React.ReactNode;
  height?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
  testID?: string;
};

const SLOT = 22;

export default function AppButton({
  label,
  onPress,
  variant = "primary",
  isLoading = false,
  loadingLabel,
  disabled = false,
  icon,
  ionIcon,
  adornment,
  height = 56,
  style,
  accessibilityHint,
  testID,
}: Props) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const lock = useMemo(() => createPressLock(), []);
  useEffect(() => () => lock.dispose(), [lock]);

  const inactive = disabled || isLoading;

  const handlePress = useCallback(() => {
    if (inactive) return;
    lock.run(onPress);
  }, [inactive, onPress, lock]);

  const filled = variant !== "outline" && variant !== "redOutline";
  // Primary = teal gradient face; red = rose gradient (no bottom edge/border);
  // outline = white (surface) block with a soft border.
  const faceTop = variant === "primary" ? d.buttonTop : variant === "red" ? "#EA5D72" : "transparent";
  const faceBottom = variant === "primary" ? d.buttonBottom : variant === "red" ? d.red : "transparent";
  const fg = filled ? d.onTeal : variant === "redOutline" ? d.red : d.ink;
  const shownLabel = isLoading && loadingLabel ? loadingLabel : label;
  const gap = isRTL ? "marginLeft" : "marginRight";

  return (
    <Pressable
      testID={testID}
      onPress={handlePress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={shownLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: isLoading }}
      accessibilityLiveRegion="polite"
      style={({ pressed }) => [
        styles.base,
        { height, backgroundColor: filled ? faceBottom : d.surface, flexDirection: isRTL ? "row-reverse" : "row" },
        // Clean face: no black/dark bottom border. Outline keeps only its light 1px outline
        // (otherwise a transparent button on a light surface would be invisible).
        filled
          ? (pressed && !inactive ? { transform: [{ scale: 0.98 }] } : null)
          : { borderColor: d.border, borderWidth: 1 },
        // Loading keeps full opacity on purpose (spinner + label carry the state);
        // only a genuinely disabled button is dimmed.
        { opacity: disabled && !isLoading ? 0.5 : pressed && !inactive ? 0.9 : 1 },
        style,
      ]}
    >
      {filled && (
        <LinearGradient
          pointerEvents="none"
          colors={[faceTop, faceBottom]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: BUTTON_RADIUS }]}
        />
      )}
      {isLoading ? (
        <View style={[styles.slot, { [gap]: 10 }]}>
          <ActivityIndicator size="small" color={fg} />
        </View>
      ) : adornment ? (
        <View style={{ [gap]: 10 }}>{adornment}</View>
      ) : icon ? (
        <View style={{ [gap]: 10 }}>
          <Icon symbol={icon} size="medium" tone={filled ? undefined : "secondary"} color={filled ? fg : undefined} />
        </View>
      ) : ionIcon ? (
        <View style={{ [gap]: 10 }}>
          <Ionicons name={ionIcon} size={SLOT} color={filled ? fg : d.teal} />
        </View>
      ) : null}
      <AppText variant="buttonText" numberOfLines={1} style={{ color: fg, flexShrink: 1 }}>
        {shownLabel}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: BUTTON_RADIUS,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  slot: { width: SLOT, height: SLOT, alignItems: "center", justifyContent: "center" },
});
