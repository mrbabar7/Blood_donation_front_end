import React from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { BottomInset } from "../src/components/StickyFooter";
import { useRouter } from "expo-router";
import AppText from "../src/components/AppText";
import { DetailHeader } from "../src/components/DesignKit";
import Icon from "../src/components/Icon";
import { SettingsCard, SettingsChoice, SettingsHeading, SettingsTile, settingsPage } from "../src/components/SettingsKit";
import { useLanguage } from "../src/context/LanguageContext";
import { translations } from "../src/i18n/translations";
import { useDesign } from "../src/theme/redesign";
import type { MaterialSymbolName } from "../src/theme/materialSymbolPaths";

// English or Urdu, applied at once. Each is named in its own language, so it can be found
// from the other one.
export default function LanguageScreen() {
  const d = useDesign();
  const router = useRouter();
  const { language, setLanguage, t, isRTL } = useLanguage();
  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <DetailHeader title={t("lgTitle")} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={settingsPage} showsVerticalScrollIndicator={false}>
        <AppText variant="body" style={{ color: d.text2, textAlign: isRTL ? "right" : "left", marginBottom: 14 }}>{t("lgIntro")}</AppText>
        <SettingsCard>
          <View accessibilityRole="radiogroup">
            <SettingsChoice testID="language-en" big label="English" hint={t("lgEnglishSub")} selected={language === "en"} onPress={() => setLanguage("en")} />
            <SettingsChoice testID="language-ur" big label="اردو" hint={t("lgUrduSub")} selected={language === "ur"} onPress={() => setLanguage("ur")} last />
          </View>
        </SettingsCard>
        {!isRTL && (
          <View style={{ marginTop: 24 }}>
            <SettingsHeading>{t("lgPreviewIn")}</SettingsHeading>
            <SettingsCard>
              <PreviewRow symbol="badge" label={translations.ur.digitalDonorCard} />
              <PreviewRow symbol="locationOn" label={translations.ur.manageAddressesLabel} value={translations.ur.savedCountTemplate.replace("{n}", "1")} last />
            </SettingsCard>
          </View>
        )}
        <BottomInset />
      </ScrollView>
    </View>
  );
}

/** A Profile row as it looks in Urdu, whatever the app's language is now. */
function PreviewRow({ symbol, label, value, last }: { symbol: MaterialSymbolName; label: string; value?: string; last?: boolean }) {
  const d = useDesign();
  return (
    <View style={[styles.row, { borderBottomColor: d.divider, borderBottomWidth: last ? 0 : 1 }]}>
      <SettingsTile symbol={symbol} />
      <AppText variant="button" style={{ flex: 1, color: d.ink, textAlign: "right", lineHeight: 28 }}>{label}</AppText>
      {!!value && <AppText variant="label" weight="regular" style={{ color: d.muted, lineHeight: 24 }}>{value}</AppText>}
      <View style={{ transform: [{ scaleX: -1 }] }}>
        <Icon symbol="chevronRight" size={20} color={d.muted} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row-reverse", alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 10, paddingHorizontal: 14 },
});
