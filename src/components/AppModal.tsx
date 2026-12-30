import React from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useReduceMotion } from "../hooks/useReduceMotion";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import AppText from "./AppText";
import Button from "./Button";
import Icon from "./Icon";
import KeyboardSafeView from "./KeyboardSafeView";

export type AppModalTone = "primary" | "success" | "danger" | "warning";

export type AppModalButton = {
  label: string;
  onPress?: () => void;
  variant?: "primary" | "outline" | "danger";
  loading?: boolean;
};

const TONE_ICON: Record<AppModalTone, keyof typeof Ionicons.glyphMap> = {
  primary: "information-circle-outline",
  success: "checkmark-circle-outline",
  danger: "alert-circle-outline",
  warning: "warning-outline",
};

// App-wide replacement for React Native's Alert.alert — a themed, centered
// pop-up card instead of the bare OS dialog. Used for both simple
// notices (single OK button) and confirmations (two+ buttons), and can host
// custom content via `children` (see RatingModal, which builds the
// star-rating picker on top of this).
export default function AppModal({
  visible,
  onClose,
  title,
  message,
  tone = "primary",
  icon,
  buttons,
  busy = false,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  message?: string;
  tone?: AppModalTone;
  icon?: keyof typeof Ionicons.glyphMap;
  buttons?: AppModalButton[];
  /** Something is under way: a spinner, no buttons, and it can't be closed. */
  busy?: boolean;
  children?: React.ReactNode;
}) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const still = useReduceMotion();
  const look = {
    primary: { tint: d.tealTint, ink: d.teal },
    success: { tint: d.okBg, ink: d.okIcon },
    danger: { tint: d.redTint, ink: d.red },
    warning: { tint: d.warnBg, ink: d.warnIcon },
  }[tone];

  const shown: AppModalButton[] = buttons && buttons.length > 0 ? buttons : [{ label: t("okLabel") }];
  // Two short labels fit side by side. Otherwise they stand under each other, the main one first.
  const stacked = shown.length > 2 || shown.some((b) => b.label.length > 14);
  const kind = (b: AppModalButton) => b.variant ?? (b === shown[shown.length - 1] ? "primary" : "outline");
  const ordered = stacked ? [...shown].sort((a, b) => Number(kind(a) === "outline") - Number(kind(b) === "outline")) : shown;

  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent animationType={still ? "none" : "fade"} onRequestClose={busy ? () => {} : onClose}>
      <KeyboardSafeView style={[styles.overlay, { backgroundColor: d.scrim }]}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={busy ? undefined : onClose} />
        <View accessibilityViewIsModal style={[styles.card, { backgroundColor: d.surface }, d.dark && { borderWidth: 1, borderColor: d.border }]}>
          <ScrollView bounces={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.body, busy && styles.bodyAlone]}>
            <View style={[styles.tile, { backgroundColor: look.tint }]}>
              {busy ? <ActivityIndicator size="large" color={look.ink} /> : <Icon name={icon ?? TONE_ICON[tone]} size={28} color={look.ink} />}
            </View>
            <AppText variant="h3" weight="bold" accessibilityRole="header" accessibilityLiveRegion={busy ? "polite" : "none"} style={[styles.title, { color: d.ink }, isRTL && { lineHeight: 34 }]}>
              {title}
            </AppText>
            {message ? <AppText variant="button" weight="medium" style={{ color: d.text2, textAlign: "center", marginTop: 6 }}>{message}</AppText> : null}
            {children ? <View style={{ marginTop: 16, width: "100%" }}>{children}</View> : null}
          </ScrollView>
          {busy ? null : (
            <View style={[styles.buttons, { flexDirection: stacked ? "column" : isRTL ? "row-reverse" : "row" }]}>
              {ordered.map((b, i) => (
                <Button key={i} label={b.label} variant={kind(b)} loading={b.loading} onPress={() => (b.onPress ?? onClose)()} style={stacked ? undefined : { flex: 1 }} />
              ))}
            </View>
          )}
        </View>
      </KeyboardSafeView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { alignItems: "center", justifyContent: "center", padding: 24 },
  card: { width: "100%", maxWidth: 420, maxHeight: "100%", borderRadius: 24, overflow: "hidden" },
  body: { alignItems: "center", paddingHorizontal: 24, paddingTop: 24 },
  // Without the buttons the text ends the card, so it needs their space below it
  bodyAlone: { paddingBottom: 28 },
  tile: { width: 56, height: 56, borderRadius: 16, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  title: { fontSize: 20, lineHeight: 26, textAlign: "center" },
  buttons: { gap: 10, padding: 24, paddingTop: 20 },
});
