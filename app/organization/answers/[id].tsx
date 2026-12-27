// The answers a blood bank sent with its registration, to read again.
import React, { useCallback, useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import RequireAuth from "../../../src/components/RequireAuth";
import { useAlert } from "../../../src/context/AlertContext";
import { useOrgText } from "../../../src/i18n/organizationTranslations";
import { organizationsApi, type OrganizationApplication, type OrganizationConfig } from "../../../src/api/organizations";
import BankAnswers from "../../../src/organizations/BankAnswers";
import { LoadFailed } from "../../../src/organizations/BankFormParts";
import { BankHeader, BankLoading, BankText, useBankLook, PAGE_END } from "../../../src/organizations/BankKit";
import { errorMessage } from "../../../src/organizations/wizard";

function AnswersScreen() {
  const { c } = useBankLook();
  const { t } = useOrgText();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const alert = useAlert();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [app, setApp] = useState<OrganizationApplication | null>(null);
  const [config, setConfig] = useState<OrganizationConfig | null>(null);
  const [failed, setFailed] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/services"));

  const load = useCallback(async () => {
    try {
      const [a, more] = await Promise.all([organizationsApi.get(String(id)), organizationsApi.config().catch(() => null)]);
      setConfig(more);
      setApp(a);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const view = async (documentId: string) => {
    try {
      const link = await organizationsApi.documentLink(String(id), documentId);
      await WebBrowser.openBrowserAsync(link.url);
    } catch (err) {
      alert(t("couldntOpenDocument"), errorMessage(err, t("tryAgain")));
    }
  };

  if (failed) return <LoadFailed title={t("bsAnswersTitle")} text={t("couldntLoadApplications")} onBack={back} onRetry={load} />;
  if (!app) return <BankLoading title={t("bsAnswersTitle")} onBack={back} />;
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader title={t("bsAnswersTitle")} subtitle={app.organization.tradingName || app.organization.legalName} onBack={back} />
      <ScrollView contentContainerStyle={{ gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: insets.bottom + PAGE_END }}>
        <BankAnswers app={app} config={config} onView={view} />
        <BankText size="small">{t("documentsPrivate")}</BankText>
      </ScrollView>
    </View>
  );
}

export default function AnswersRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <AnswersScreen />
    </RequireAuth>
  );
}
