import React, { useEffect, useState } from "react";
import { View } from "react-native";
import AppText from "./AppText";
import AppButton from "./AppButton";
import BottomSheet, { SheetTitle } from "./BottomSheet";
import Field from "./Field";
import StickyFooter from "./StickyFooter";
import { useLanguage } from "../context/LanguageContext";
import { useDesign } from "../theme/redesign";

const LOST = ["deleteAccountBulletAccount", "deleteAccountBulletDonorProfile", "deleteAccountBulletRequests", "deleteAccountBulletChats"] as const;

/** Deleting the account: what is lost, and the phrase to type before the button works. */
export default function DeleteAccountModal({ visible, loading = false, onCancel, onConfirm }: { visible: boolean; loading?: boolean; onCancel: () => void; onConfirm: () => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const [typed, setTyped] = useState("");
  // What was typed before never lingers into the next time it is opened
  useEffect(() => {
    if (!visible) setTyped("");
  }, [visible]);

  const phrase = t("deleteMyAccount");
  const matches = typed.trim().toLowerCase() === phrase.trim().toLowerCase();
  const align = isRTL ? "right" : "left";
  const point = (text: string, last = false) => (
    <View key={text} style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8 }}>
      <AppText variant="body" style={{ color: last ? d.red : d.text2 }}>•</AppText>
      <AppText variant="body" weight={last ? "bold" : "medium"} style={{ flex: 1, color: last ? d.red : d.text2, textAlign: align }}>{text}</AppText>
    </View>
  );
  return (
    <BottomSheet visible={visible} onClose={onCancel} busy={loading} testID="delete-account">
      <SheetTitle>{t("deleteYourAccountTitle")}</SheetTitle>
      <AppText variant="body" weight="medium" style={{ color: d.ink, textAlign: align }}>{t("deleteAccountInfoIntro")}</AppText>
      <View style={{ gap: 6 }}>
        {LOST.map((key) => point(t(key)))}
        {point(t("deleteAccountBulletIrreversible"), true)}
      </View>
      <AppText variant="body" weight="semibold" style={{ color: d.ink, textAlign: align, marginTop: 4 }}>{t("deleteAccountTypeToConfirm").replace("{phrase}", phrase)}</AppText>
      <Field label={phrase} value={typed} onChangeText={setTyped} autoCapitalize="none" autoCorrect={false} editable={!loading} />
      <StickyFooter>
        <AppButton label={phrase} variant="red" onPress={onConfirm} disabled={!matches} isLoading={loading} />
      </StickyFooter>
    </BottomSheet>
  );
}
