import React, { useEffect, useState } from "react";
import { View, Text, Modal, Pressable, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAppTheme } from "../theme/ThemeContext";
import { radii, palette } from "../theme/tokens";
import Button from "./Button";
import { APP_NAME } from "../constants/brand";
import { useLanguage } from "../context/LanguageContext";
import { textStyle, textScale } from "../theme/typography";
import Icon from "./Icon";
import { usePopupTurn } from "../hooks/usePopupTurn";

// Bump this whenever there's a new batch of features worth announcing —
// the popup re-shows once per version, dismisses in one tap, never mid-task.
const CURRENT_VERSION = "phase-6";
const SEEN_KEY = "blood_donation_whats_new_seen_version";

export default function WhatsNewModal() {
  const { theme } = useAppTheme();
  const { t, isRTL } = useLanguage();
  const [visible, setVisible] = useState<boolean | null>(null); // null: not read yet
  const turn = usePopupTurn("whatsNew", visible ? "wants" : visible === null ? "checking" : "none");

  const features = [t("feature1"), t("feature2"), t("feature3")];

  useEffect(() => {
    AsyncStorage.getItem(SEEN_KEY)
      .then((seen) => setVisible(seen !== CURRENT_VERSION))
      .catch(() => setVisible(false));
  }, []);

  const dismiss = async () => {
    await AsyncStorage.setItem(SEEN_KEY, CURRENT_VERSION);
    setVisible(false);
  };

  return (
    <Modal visible={!!visible && turn} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: theme.surface }]}>
          <LinearGradient colors={[palette.indigo, palette.teal]} style={styles.banner}>
            <Pressable onPress={dismiss} style={styles.close}>
              <Icon name="close" size={16} tone="white" />
            </Pressable>
            <Icon name="megaphone-outline" size="large" tone="white" />
          </LinearGradient>
          <View style={{ padding: 20 }}>
            <Text style={{ color: theme.textPrimary, ...textStyle("h3"), marginBottom: 12, textAlign: isRTL ? "right" : "left" }}>
              {t("whatsNewInTemplate").replace("{app}", APP_NAME)}
            </Text>
            {features.map((f) => (
              <Text key={f} style={{ color: theme.textSecondary, marginBottom: 6, ...textScale("label"), textAlign: isRTL ? "right" : "left" }}>• {f}</Text>
            ))}
            <Button label={t("exploreNow")} onPress={dismiss} style={{ marginTop: 14 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center", padding: 24 },
  card: { width: "100%", maxWidth: 340, borderRadius: radii.xl, overflow: "hidden" },
  banner: { height: 110, alignItems: "center", justifyContent: "center" },
  close: { position: "absolute", top: 12, right: 12, width: 28, height: 28, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.25)", alignItems: "center", justifyContent: "center" },
});
