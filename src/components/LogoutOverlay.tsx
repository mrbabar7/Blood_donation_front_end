import React from "react";
import { Modal, View, Text, ActivityIndicator, StyleSheet } from "react-native";
import { useAppTheme } from "../theme/ThemeContext";
import { radii, typography } from "../theme/tokens";
import { useLanguage } from "../context/LanguageContext";

// Shown while the sign-out sequence (server logout call + local session/role
// clearing) is in flight. Previously "Log out" just fired signOut() and
// navigated with no feedback at all, so the screen stayed fully interactive
// for the duration of that async work — a tap on a tab, the drawer, or any
// other button in that window could navigate the user elsewhere mid-logout,
// leaving auth state half-cleared. A plain RN <Modal> (even a small,
// transparent one) is rendered in its own native layer above everything —
// tab bar included — and swallows all touches to the screen behind it,
// so simply keeping this open for the duration of the logout call is enough
// to make the action atomic from the user's point of view. There is no
// close affordance and onRequestClose is a no-op — this is intentionally
// not dismissible; it disappears on its own once logout finishes and the
// screen navigates away.
export default function LogoutOverlay({ visible }: { visible: boolean }) {
  const { theme } = useAppTheme();
  const { t } = useLanguage();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => {}}>
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: theme.surface }, theme.mode === "dark" && { borderWidth: 1, borderColor: theme.border }]}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={[typography.h3, { color: theme.textPrimary, textAlign: "center", marginTop: 16, marginBottom: 6 }]}>
            {t("loggingOutTitle")}
          </Text>
          <Text style={{ color: theme.textSecondary, textAlign: "center", lineHeight: 20 }}>
            {t("loggingOutBody")}
          </Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center", padding: 24 },
  card: { width: "100%", maxWidth: 320, borderRadius: radii.xl, padding: 28, alignItems: "center" },
});
