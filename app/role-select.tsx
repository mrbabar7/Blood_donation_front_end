import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppButton from "../src/components/AppButton";
import AppText from "../src/components/AppText";
import { AuthTitle } from "../src/components/AuthKit";
import Icon from "../src/components/Icon";
import { FooterBar } from "../src/components/StickyFooter";
import { useAlert } from "../src/context/AlertContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useRole } from "../src/context/RoleContext";
import { useOrgText } from "../src/i18n/organizationTranslations";
import { resetTo } from "../src/navigation/stackReset";
import { signedInStart } from "../src/navigation/workspaceStore";
import { useDesign } from "../src/theme/redesign";
import type { MaterialSymbolName } from "../src/theme/materialSymbolPaths";

type Choice = "donor" | "seeker" | "services";

export default function RoleSelect() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const { t: orgT } = useOrgText();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { setMode, mode } = useRole();
  const alert = useAlert();
  // Starts on the saved mode, which can finish loading after this page has opened.
  const [picked, setPicked] = useState<Choice | null>(null);
  const selected = picked ?? mode;
  const [submitting, setSubmitting] = useState(false);
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";

  const confirm = async () => {
    if (!selected || submitting) return;
    setSubmitting(true);
    try {
      // Other Services keeps any saved Donor or Seeker role, so switching back returns there.
      await setMode(selected);
      resetTo(router, signedInStart(selected));
    } catch (err: any) {
      // Not saved: the person stays here and can try again.
      alert(t("errorTitle"), t("somethingWentWrongTryAgain"));
    } finally {
      setSubmitting(false);
    }
  };

  const options: { key: Choice; title: string; body: string; icon: MaterialSymbolName; ink: string; tint: string }[] = [
    { key: "donor", title: t("wantToDonate"), body: t("wantToDonateDesc"), icon: "volunteerActivism", ink: d.teal, tint: d.tealTint },
    { key: "seeker", title: t("needBlood"), body: t("needBloodDesc"), icon: "bloodtype", ink: d.red, tint: d.redTint },
    { key: "services", title: orgT("servicesRoleTitle"), body: orgT("servicesRoleDesc"), icon: "apartment", ink: d.indigo, tint: d.infoBg },
  ];
  const go = { donor: t("continueAsDonor"), seeker: t("continueAsSeeker"), services: orgT("continueToServices") };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: insets.top + 28 }]} showsVerticalScrollIndicator={false}>
        <AuthTitle large title={t("whatBringsYouHere")} body={t("switchRolesAnytime")} />
        <View accessibilityRole="radiogroup" style={{ gap: 12, marginTop: 24 }}>
          {options.map((o) => {
            const on = selected === o.key;
            return (
              <Pressable
                key={o.key}
                testID={`role-${o.key}`}
                onPress={() => setPicked(o.key)}
                disabled={submitting}
                accessibilityRole="radio"
                accessibilityState={{ checked: on, disabled: submitting }}
                style={({ pressed }) => [styles.card, { flexDirection: row, backgroundColor: pressed ? d.tealTint : d.surface, borderColor: on ? d.teal : d.border, borderWidth: on ? 2 : 1, padding: on ? 17 : 18 }]}
              >
                <View style={[styles.tile, { backgroundColor: o.tint }]}>
                  <Icon symbol={o.icon} size={26} color={o.ink} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <AppText variant="h3" weight="bold" style={[styles.cardTitle, { color: d.ink, textAlign: align }, isRTL && { lineHeight: 32 }]}>{o.title}</AppText>
                  <AppText variant="body" weight="medium" style={{ color: d.text2, textAlign: align }}>{o.body}</AppText>
                </View>
                {on ? <Icon symbol="checkCircle" size={24} color={d.teal} /> : <View style={[styles.radio, { borderColor: d.field }]} />}
              </Pressable>
            );
          })}
        </View>
        <View style={[styles.note, { flexDirection: row }]}>
          <Icon symbol="lock" size={18} color={d.muted} />
          <AppText variant="label" weight="medium" style={{ flex: 1, color: d.text2, textAlign: align }}>{t("roleContactNote")}</AppText>
        </View>
      </ScrollView>
      <FooterBar>
        <AppButton testID="role-continue" label={selected ? go[selected] : t("continueLabel")} onPress={confirm} disabled={!selected} isLoading={submitting} loadingLabel={t("pleaseWait")} />
      </FooterBar>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 24, paddingBottom: 24 },
  card: { borderRadius: 20, alignItems: "flex-start", gap: 14 },
  tile: { width: 48, height: 48, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  cardTitle: { fontSize: 17, lineHeight: 24 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, margin: 1 },
  note: { alignItems: "flex-start", gap: 10, marginTop: 18, paddingHorizontal: 4 },
});
