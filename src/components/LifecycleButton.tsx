// Pill button of the request cards (board 01 Buttons, board 02): filled for the main
// action, outlined, red outline for an action that ends something, grey when disabled.
// The label wraps, so long names stay readable two in a row and with large text.
import React, { useEffect, useMemo } from "react";
import { ActivityIndicator, Pressable, StyleProp, View, ViewStyle } from "react-native";
import AppText from "./AppText";
import LineIcon, { type LineIconName } from "./LineIcon";
import { useLanguage } from "../context/LanguageContext";
import { useDesign } from "../theme/redesign";
import { createPressLock } from "../utils/pressLock";

export type LcButtonKind = "primary" | "outline" | "soft" | "ending";

export default function LifecycleButton({
  label,
  onPress,
  kind = "outline",
  disabled = false,
  busy = false,
  style,
  testID,
  icon,
}: {
  label: string;
  onPress: () => void | Promise<unknown>;
  kind?: LcButtonKind;
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** Before the label. */
  icon?: LineIconName;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  // A second tap in the same moment does nothing (UI/UX K.4)
  const lock = useMemo(() => createPressLock(), []);
  useEffect(() => () => lock.dispose(), [lock]);
  const look = disabled
    ? { bg: d.segment, fg: d.muted, line: d.border }
    : { primary: { bg: d.teal, fg: d.onTeal, line: d.teal }, outline: { bg: d.surface, fg: d.teal, line: d.border }, soft: { bg: d.tealTint, fg: d.teal, line: d.tealTint }, ending: { bg: d.surface, fg: d.red, line: d.red + "55" } }[kind];
  const off = disabled || busy;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={() => lock.run(onPress)}
      style={({ pressed }) => [
        { minHeight: 44, borderRadius: 999, borderWidth: 1, borderColor: look.line, backgroundColor: look.bg, paddingHorizontal: 14, paddingVertical: 8, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={look.fg} />
      ) : (
        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8 }}>
          {icon && <LineIcon name={icon} size={18} color={look.fg} />}
          <AppText variant="label" weight="bold" style={{ color: look.fg, textAlign: "center", flexShrink: 1 }}>{label}</AppText>
        </View>
      )}
    </Pressable>
  );
}
