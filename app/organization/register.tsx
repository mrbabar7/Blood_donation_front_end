// Registering an organization: which kind, and what to have ready. Applications that ended
// stay readable here.
import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import RequireAuth from "../../src/components/RequireAuth";
import { useAlert } from "../../src/context/AlertContext";
import { useFeatureFlag } from "../../src/context/FeatureFlagContext";
import { useOrgText } from "../../src/i18n/organizationTranslations";
import { organizationsApi, type OrganizationApplication, type OrganizationType } from "../../src/api/organizations";
import { errorMessage } from "../../src/organizations/wizard";
import ApplicationCard from "../../src/organizations/ApplicationCard";
import { BankButton, BankCard, BankHeader, BankText, LineIcon, useBankLook, PAGE_END } from "../../src/organizations/BankKit";

const MAX_OPEN = 3;
const OPEN = ["draft", "submitted", "in_review", "changes_requested"]; // counted as the server counts them
const TYPES = [["bloodbank", "drop"], ["ambulance", "ambulance"], ["hospital", "hospital"]] as const;

function RegisterScreen() {
  const { c, row } = useBankLook();
  const { t, tt } = useOrgText();
  const router = useRouter();
  const alert = useAlert();
  const insets = useSafeAreaInsets();
  // Admins can pause new registrations; drafts and organizations already here stay usable.
  const registrationOpen = useFeatureFlag("directory_registration");
  const [type, setType] = useState<OrganizationType>("bloodbank");
  const [apps, setApps] = useState<OrganizationApplication[]>([]);
  const [starting, setStarting] = useState(false);

  const load = useCallback(() => {
    organizationsApi.list().then(setApps).catch(() => {}); // the server checks the limit again
  }, []);
  useFocusEffect(load);

  const start = async () => {
    setStarting(true);
    try {
      const app = await organizationsApi.create(type);
      router.replace({ pathname: "/organization/apply/[id]", params: { id: app.id, type: app.type } });
    } catch (err) {
      alert(t("couldntStartApplication"), errorMessage(err, t("tryAgain")));
    } finally {
      setStarting(false);
    }
  };

  const full = apps.filter((a) => OPEN.includes(a.status)).length >= MAX_OPEN;
  const ended = apps.filter((a) => a.status === "approved" || a.status === "withdrawn");
  const needs = [tt("needLicence", type), t("needRegistration"), t("needCnic"), t("needAuthorization"), t("needBranch"), ...(type === "bloodbank" ? [t("needComponents")] : [])];
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader title={t("registerOrganization")} onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/services"))} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + PAGE_END }]}>
        <BankText size="section">{t("registerWhich")}</BankText>
        <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
          {TYPES.map(([key, icon]) => {
            const on = key === type;
            return (
              <Pressable key={key} onPress={() => setType(key)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={tt("orgTypeBloodBank", key)} style={[styles.type, { flexDirection: row, borderColor: on ? c.maroonInk : c.line, backgroundColor: on ? c.maroonTint : c.surface }]}>
                <LineIcon name={icon} size={26} color={on ? c.maroonInk : c.muted} />
                <View style={{ flex: 1 }}>
                  <BankText size="strong">{tt("orgTypeBloodBank", key)}</BankText>
                  <BankText size="small">{tt("typeBloodBankDesc", key)}</BankText>
                </View>
                {on && <LineIcon name="check" size={22} color={c.maroonInk} />}
              </Pressable>
            );
          })}
        </View>
        <BankCard>
          <BankText size="strong">{t("whatYouNeed")}</BankText>
          {needs.map((line) => (
            <View key={line} style={{ flexDirection: row, gap: 8 }}>
              <LineIcon name="check" size={18} color={c.greenInk} />
              <BankText style={{ flex: 1 }}>{line}</BankText>
            </View>
          ))}
        </BankCard>
        <BankText size="small">{t("punjabOnlyNote")} {t("saveAnytimeNote")}</BankText>
        {!registrationOpen ? <BankText color={c.ink}>{t("registrationPaused")}</BankText> : full ? <BankText color={c.ink}>{t("registerLimit", { n: MAX_OPEN })}</BankText> : <BankButton kind="primary" label={t("startApplication")} onPress={start} loading={starting} />}
        {ended.length > 0 && <BankText size="section" style={{ marginTop: 8 }}>{t("earlierApplications")}</BankText>}
        {ended.map((a) => <ApplicationCard key={a.id} app={a} onChanged={load} />)}
      </ScrollView>
    </View>
  );
}

export default function RegisterRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <RegisterScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 18 },
  type: { alignItems: "center", gap: 14, borderWidth: 1, borderRadius: 14, padding: 14, minHeight: 64 },
});
