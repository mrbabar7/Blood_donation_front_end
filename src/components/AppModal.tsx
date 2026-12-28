import React from "react";
import { ActivityIndicator, Modal, View, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../theme/ThemeContext";
import { radii } from "../theme/tokens";
import { useLanguage } from "../context/LanguageContext";
import AppText from "./AppText";
import Button from "./Button";
import Icon from "./Icon";

export type AppModalTone = "primary" | "success" | "danger" | "warning";

export type AppModalButton = {
  label: string;
  onPress?: () => void;
  variant?: "primary" | "outline" | "danger";
  loading?: boolean;
};

const TONE_ICON: Record<AppModalTone, keyof typeof Ionicons.glyphMap> = {
  primary: "information-circle",
  success: "checkmark-circle",
  danger: "alert-circle",
  warning: "warning",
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
  const { theme } = useAppTheme();
  const { t, isRTL } = useLanguage();
  const toneColor =
    tone === "success" ? theme.success : tone === "danger" ? theme.accent : tone === "warning" ? theme.attention : theme.primary;

  const resolvedButtons: AppModalButton[] = buttons && buttons.length > 0 ? buttons : [{ label: t("okLabel") }];

  // Long or numerous labels (e.g. "Delete for everyone" alongside "Delete
  // for me" and "Cancel") don't fit three-across in a cramped row without
  // clipping or spilling past the card edge — stack them full-width instead
  // once there are more than two buttons, or any single label is long
  // enough that a row would have to squeeze it.
  const stackButtons =
    resolvedButtons.length > 2 || resolvedButtons.some((b) => b.label.length > 14);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={busy ? () => {} : onClose}>
      <View style={styles.overlay}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={busy ? undefined : onClose} />
        <View accessibilityViewIsModal style={[styles.card, { backgroundColor: theme.surface }, theme.mode === "dark" && { borderWidth: 1, borderColor: theme.border }]}>
          {!busy && (
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("closeLabel")} style={[styles.close, isRTL ? { left: 12 } : { right: 12 }, { backgroundColor: theme.surfaceAlt }]}>
              <Icon name="close" size={16} tone="secondary" />
            </Pressable>
          )}

          {busy ? (
            <View style={styles.iconWrap}>
              <ActivityIndicator size="large" color={theme.primary} />
            </View>
          ) : (
            <View style={[styles.iconWrap, { backgroundColor: toneColor + "1A" }]}>
              <Icon name={icon ?? TONE_ICON[tone]} size={30} color={toneColor} />
            </View>
          )}

          <AppText variant="h3" accessibilityRole="header" accessibilityLiveRegion={busy ? "polite" : "none"} style={{ color: theme.textPrimary, textAlign: "center", marginBottom: message ? 8 : 4 }}>
            {title}
          </AppText>
          {!!message && (
            <AppText style={{ color: theme.textSecondary, textAlign: "center", marginBottom: 4 }}>
              {message}
            </AppText>
          )}

          {children ? <View style={{ marginTop: 16, marginBottom: 4, width: "100%" }}>{children}</View> : null}

          {!busy && <View style={[styles.buttonRow, stackButtons && styles.buttonColumn, !stackButtons && isRTL && { flexDirection: "row-reverse" }, { marginTop: children ? 18 : 20 }]}>
            {resolvedButtons.map((b, i) => (
              <Button
                key={i}
                label={b.label}
                variant={b.variant ?? (i === resolvedButtons.length - 1 ? "primary" : "outline")}
                loading={b.loading}
                onPress={() => (b.onPress ?? onClose)()}
                style={
                  stackButtons
                    ? { width: "100%", height: 46, marginTop: i > 0 ? 10 : 0 }
                    : { flex: 1, height: 46, ...(isRTL ? { marginRight: i > 0 ? 10 : 0 } : { marginLeft: i > 0 ? 10 : 0 }) }
                }
              />
            ))}
          </View>}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center", padding: 20 },
  // maxWidth is a percentage of the overlay (not a fixed px cap) so the
  // card always leaves visible breathing room on any screen size, instead
  // of a fixed 360 that could still touch the edges on small phones.
  card: { width: "100%", maxWidth: "90%", borderRadius: radii.xl, padding: 20, alignItems: "center" },
  close: { position: "absolute", top: 12, width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  iconWrap: { width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  buttonRow: { flexDirection: "row", width: "100%" },
  // Long/multiple button labels (e.g. "Delete for everyone") stack full-width
  // instead of being squeezed side-by-side — see `stackButtons` above.
  buttonColumn: { flexDirection: "column" },
});
