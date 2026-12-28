import React from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { BottomInset } from "../src/components/StickyFooter";
import { useRouter } from "expo-router";
import AppText from "../src/components/AppText";
import { DetailHeader } from "../src/components/DesignKit";
import { SettingsSection, settingsPage } from "../src/components/SettingsKit";
import UserAvatar from "../src/components/UserAvatar";
import { useLanguage } from "../src/context/LanguageContext";
import type { TranslationKey } from "../src/i18n/translations";
import { useDesign } from "../src/theme/redesign";

type Member = { name: string; role: TranslationKey };

// Real people: add, change or remove a name or title only when the project owner says so.
const LEADERSHIP: Member[] = [
  { name: "Mubashir Jamil", role: "teamRoleFounder" },
  { name: "Arman Khalil", role: "teamRoleCoFounder" },
  { name: "Musayyab Atta Muhammad", role: "teamRoleDirector" },
  { name: "Muhammad Asif Sharif", role: "teamRoleCoo" },
  { name: "Muhammad Abu Bakar Khan Babar", role: "headOfEngineering" },
  { name: "Muhammad Fazeel Khan", role: "teamRoleHeadOfProduct" },
  { name: "Salman Ahmad", role: "teamRoleMarketingHead" },
  { name: "Saqlain Irshad", role: "teamRoleDigitalMarketingLead" },
];
const SUPPORT: Member[] = [
  { name: "Jamal Khalil", role: "teamRoleSupportManager" },
  { name: "Noman Jamil", role: "teamRoleSupportSpecialist" },
  { name: "Faizan Arshad", role: "teamRoleSupportSpecialist" },
];

export default function Team() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const router = useRouter();
  const align = isRTL ? "right" : "left";

  const people = (members: Member[]) =>
    members.map((m, i) => (
      <View key={m.name} accessible accessibilityLabel={`${m.name}, ${t(m.role)}`} style={[styles.row, { flexDirection: isRTL ? "row-reverse" : "row", borderBottomColor: d.divider, borderBottomWidth: i === members.length - 1 ? 0 : 1 }]}>
        <UserAvatar name={m.name} size={44} backgroundColor={d.tealTint} textColor={d.teal} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="button" style={{ color: d.ink, textAlign: align }}>{m.name}</AppText>
          <AppText variant="label" weight="regular" style={{ color: d.muted, textAlign: align }}>{t(m.role)}</AppText>
        </View>
      </View>
    ));

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <DetailHeader title={t("ourTeamTitle")} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={settingsPage} showsVerticalScrollIndicator={false}>
        <AppText variant="body" style={{ color: d.text2, textAlign: align }}>{t("teamTagline")}</AppText>
        <SettingsSection title={t("teamLeadershipTitle")}>{people(LEADERSHIP)}</SettingsSection>
        <SettingsSection title={t("teamSupportTitle")}>{people(SUPPORT)}</SettingsSection>
        <BottomInset />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({ row: { alignItems: "center", gap: 14, minHeight: 66, paddingVertical: 10, paddingHorizontal: 14 } });
