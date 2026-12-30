import React, { useCallback, useEffect, useMemo } from "react";
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { BUTTON_RADIUS } from "../theme/tokens";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { MaterialSymbolName } from "../theme/materialSymbolPaths";
import Icon from "./Icon";
import AppText from "./AppText";
import { createPressLock } from "../utils/pressLock";

// The app's main action button. LargeButton, Button and the sign-in PrimaryButton are this one
// with the names their screens already use, so every main button looks and behaves the same.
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
//   * `height` is the least height: the button grows only when a long or enlarged label needs a
//     second line, and doesn't change size while loading.
//   * Duplicate taps are blocked synchronously (a ref lock, not just state), so
//     two taps in the same frame cannot start two requests. If `onPress` returns
//     a promise the lock is released when it settles; otherwise after a short
//     debounce. `isLoading` must still be driven by the caller's real async work
//     and reset in `finally`.
//   * Accessibility: role=button, busy + disabled state, and the announced label
//     follows the visible label (loadingLabel while loading).
//   * RTL: content order and icon spacing follow the app's language direction.
//
// Not ready is shown with its own grey face, not by fading, so the label stays readable.

type Props = {
  label: string;
  onPress?: () => unknown;
  /** "redOutline": outlined with red text, for actions that end something. */
  variant?: "primary" | "outline" | "red" | "redOutline";
  /** An outlined button whose text has the colour of ordinary text, for choices of equal weight. */
  plain?: boolean;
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

export default function AppButton({
  label,
  onPress,
  variant = "primary",
  plain = false,
  isLoading = false,
  loadingLabel,
  disabled = false,
  icon,
  ionIcon,
  adornment,
  height = 54,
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
    if (inactive || !onPress) return;
    lock.run(onPress as () => void | Promise<unknown>);
  }, [inactive, onPress, lock]);

  // Loading keeps its own colours on purpose: the spinner and the label carry the state
  const off = disabled && !isLoading;
  const look = {
    primary: { face: d.btn, pressed: d.btnPressed, ink: d.btnInk, line: d.btn },
    red: { face: d.red, pressed: d.redPressed, ink: d.dark ? "#2B070E" : "#FFFFFF", line: d.red },
    outline: { face: d.surface, pressed: d.tealTint, ink: d.teal, line: d.border },
    redOutline: { face: d.surface, pressed: d.redTint, ink: d.red, line: d.border },
  }[variant];
  const outlined = variant === "outline" || variant === "redOutline";
  const ink = off ? d.btnOffInk : look.ink;
  const textInk = plain && !off ? d.ink : ink;
  const shownLabel = isLoading && loadingLabel ? loadingLabel : label;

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
        { minHeight: height, flexDirection: isRTL ? "row-reverse" : "row", backgroundColor: off ? (outlined ? d.surface : d.btnOff) : pressed ? look.pressed : look.face },
        outlined && { borderWidth: 1, borderColor: look.line },
        pressed && !inactive && { transform: [{ scale: 0.98 }] },
        style,
      ]}
    >
      {isLoading ? (
        <ActivityIndicator size="small" color={ink} />
      ) : adornment ? (
        <View>{adornment}</View>
      ) : icon ? (
        <Icon symbol={icon} size={20} color={ink} />
      ) : ionIcon ? (
        <Icon name={ionIcon} size={20} color={ink} />
      ) : null}
      <AppText variant="buttonText" weight="bold" numberOfLines={2} style={[{ color: textInk, flexShrink: 1, textAlign: "center" }, height >= 50 && !isRTL && styles.large]}>
        {shownLabel}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: BUTTON_RADIUS, alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 18, paddingVertical: 4 },
  large: { fontSize: 16, lineHeight: 22 },
});
