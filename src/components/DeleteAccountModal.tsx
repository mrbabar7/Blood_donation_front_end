import React, { useEffect, useState } from "react";
import { View, Text, Modal, StyleSheet, KeyboardAvoidingView, ScrollView, Platform } from "react-native";
import { useAppTheme } from "../theme/ThemeContext";
import { radii, typography } from "../theme/tokens";
import Input from "./Input";
import Button from "./Button";
import Icon from "./Icon";
import { useLanguage } from "../context/LanguageContext";
import { textScale, sansWeight } from "../theme/typography";

type Props = {
  visible: boolean;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

// Shared "type to confirm" account-deletion modal used by both
// app/account-settings.tsx and app/privacy-data.tsx. Both screens call the
// same donorApi.deleteAccount() endpoint (routes/donorRoutes.js DELETE
// /delete-account), which already deletes the User record AND the linked
// Donor profile (services/accountDeletion.js on the server; chats stay with
// the other person, without a name) — this component
// only replaces the old bare Alert.alert confirmation with a proper modal
// that explains the consequences and requires the user to type the
// confirmation phrase before the button becomes active.
export default function DeleteAccountModal({ visible, loading, onCancel, onConfirm }: Props) {
  const { theme } = useAppTheme();
  const { t, isRTL } = useLanguage();
  const [typedText, setTypedText] = useState("");

  // Clear the field whenever the modal is (re)opened or closed, so a
  // previous attempt's text never lingers into the next open.
  useEffect(() => {
    if (!visible) setTypedText("");
  }, [visible]);

  const confirmPhrase = t("deleteMyAccount");
  const isMatch = typedText.trim().toLowerCase() === confirmPhrase.trim().toLowerCase();

  const handleClose = () => {
    if (loading) return;
    setTypedText("");
    onCancel();
  };

  const handleConfirm = () => {
    if (!isMatch || loading) return;
    onConfirm();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      {/* The confirm field sits mid-card, so the keyboard used to cover it and the
          buttons. The overlay now avoids the keyboard and the card scrolls when it
          is taller than the space that's left. */}
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View style={[styles.card, { backgroundColor: theme.surface }]}>
          <ScrollView bounces={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={[styles.iconWrap, { backgroundColor: theme.accent + "20" }]}>
            <Icon name="warning-outline" size={28} color={theme.accent} />
          </View>

          <Text style={[typography.h3, { color: theme.textPrimary, textAlign: "center", marginBottom: 10 }]}>
            {t("deleteYourAccountTitle")}
          </Text>

          <Text style={{ color: theme.textSecondary, ...textScale("label"), textAlign: isRTL ? "right" : "left", marginBottom: 6 }}>
            {t("deleteAccountInfoIntro")}
          </Text>
          <View style={{ marginBottom: 14 }}>
            <Text style={[styles.bullet, { color: theme.textSecondary, textAlign: isRTL ? "right" : "left" }]}>• {t("deleteAccountBulletAccount")}</Text>
            <Text style={[styles.bullet, { color: theme.textSecondary, textAlign: isRTL ? "right" : "left" }]}>• {t("deleteAccountBulletDonorProfile")}</Text>
            <Text style={[styles.bullet, { color: theme.textSecondary, textAlign: isRTL ? "right" : "left" }]}>• {t("deleteAccountBulletRequests")}</Text>
            <Text style={[styles.bullet, { color: theme.textSecondary, textAlign: isRTL ? "right" : "left" }]}>• {t("deleteAccountBulletChats")}</Text>
            <Text style={[styles.bullet, { color: theme.accent, textAlign: isRTL ? "right" : "left", fontFamily: sansWeight("bold") }]}>• {t("deleteAccountBulletIrreversible")}</Text>
          </View>

          <Input
            label={t("deleteAccountTypeToConfirm").replace("{phrase}", confirmPhrase)}
            value={typedText}
            onChangeText={setTypedText}
            placeholder={confirmPhrase}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!loading}
          />

          <Button
            label={t("deleteMyAccount")}
            variant="danger"
            onPress={handleConfirm}
            disabled={!isMatch}
            loading={loading}
            style={{ marginBottom: 10 }}
          />
          <Button label={t("cancel")} variant="outline" onPress={handleClose} disabled={loading} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center", padding: 24 },
  card: { width: "100%", maxWidth: 360, maxHeight: "92%", borderRadius: radii.xl, padding: 22 },
  iconWrap: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", alignSelf: "center", marginBottom: 14 },
  bullet: { ...textScale("bodySmall"), marginBottom: 5 },
});
