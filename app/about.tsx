import React, { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { BottomInset } from "../src/components/StickyFooter";
import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { miscApi } from "../src/api/misc";
import AppText from "../src/components/AppText";
import { DetailHeader } from "../src/components/DesignKit";
import ServerInfo from "../src/components/ServerInfo";
import { SettingsRow, SettingsSection, settingsPage } from "../src/components/SettingsKit";
import { APP_NAME } from "../src/constants/brand";
import { useLanguage } from "../src/context/LanguageContext";
import { useDesign } from "../src/theme/redesign";

export default function About() {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const router = useRouter();
  const align = isRTL ? "right" : "left";
  const [page, setPage] = useState<{ contentEn?: string; contentUr?: string } | null>(null);

  // Admin can publish its own introduction; until then, or offline, the app's own is shown
  useEffect(() => {
    let alive = true;
    miscApi.getPage("about").then((res) => alive && setPage(res.data.page)).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const intro = (language === "ur" && page?.contentUr) || page?.contentEn || t("abBody").replace("{app}", APP_NAME);

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <DetailHeader title={t("aboutUsTitle")} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={settingsPage} showsVerticalScrollIndicator={false}>
        <AppText variant="h1" accessibilityRole="header" style={{ color: d.ink, textAlign: align, marginTop: 6 }}>{t("abHeadline")}</AppText>
        <AppText variant="body" style={{ color: d.text2, textAlign: align, writingDirection: isRTL ? "rtl" : "ltr", marginTop: 10 }}>{intro}</AppText>

        <SettingsSection title={t("abHowWeWork")}>
          <SettingsRow symbol="shield" label={t("abPrivate")} hint={t("abPrivateSub")} />
          <SettingsRow symbol="bloodtype" label={t("abNeverSold")} hint={t("abNeverSoldSub")} />
          <SettingsRow symbol="apartment" label={t("abFacilities")} hint={t("abFacilitiesSub")} last />
        </SettingsSection>

        <SettingsSection title={t("abMore")}>
          <SettingsRow symbol="mail" label={t("contactUsTitle")} onPress={() => router.push("/contact")} />
          <SettingsRow symbol="groups" label={t("ourTeamTitle")} onPress={() => router.push("/team")} />
          <SettingsRow icon="document-text-outline" label={t("termsTitle")} onPress={() => router.push("/legal/terms")} />
          <SettingsRow symbol="shield" label={t("privacyTitle")} onPress={() => router.push("/legal/privacy")} last />
        </SettingsSection>

        <View style={{ marginTop: 10 }}>
          <ServerInfo />
        </View>
        <AppText variant="label" weight="regular" style={{ color: d.muted, textAlign: "center" }}>
          {t("abVersion").replace("{v}", Constants.expoConfig?.version ?? "1.0")}
        </AppText>
        <BottomInset />
      </ScrollView>
    </View>
  );
}
