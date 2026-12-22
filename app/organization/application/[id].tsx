import React, { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import RequireAuth from "../../../src/components/RequireAuth";
import {
  Card,
  DetailHeader,
  LargeButton,
  SectionLabel,
  SmallButton,
  StatusPill,
} from "../../../src/components/DesignKit";
import Icon from "../../../src/components/Icon";
import ScreenLoader from "../../../src/components/ScreenLoader";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useAlert } from "../../../src/context/AlertContext";
import { useOrgText, OrgTextKey } from "../../../src/i18n/organizationTranslations";
import { organizationsApi, OrganizationApplication } from "../../../src/api/organizations";
import { DocumentKind, errorMessage, formatBytes, statusMeta } from "../../../src/organizations/wizard";

const DOC_TITLE: Record<DocumentKind, OrgTextKey> = {
  licence: "docLicence",
  legal_registration: "docLegalRegistration",
  cnic_front: "docCnicFront",
  cnic_back: "docCnicBack",
  authorization_letter: "docAuthorization",
};

// Read-only view of a submitted or withdrawn application: where it stands, what happens
// next, and the documents sent. Drafts open in the wizard instead.
function ApplicationStatus() {
  const d = useDesign();
  const { t, isRTL } = useOrgText();
  const router = useRouter();
  const alert = useAlert();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [app, setApp] = useState<OrganizationApplication | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  const goHome = () =>
    typeof (router as any).dismissTo === "function"
      ? (router as any).dismissTo("/organization")
      : router.replace("/organization");

  const load = useCallback(async () => {
    try {
      const a = await organizationsApi.get(String(id));
      if (a.status === "draft") {
        router.replace({ pathname: "/organization/apply/[id]", params: { id: a.id } });
        return;
      }
      setApp(a);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [id, router]);

  useEffect(() => {
    load();
  }, [load]);

  const view = async (documentId: string) => {
    if (!app) return;
    try {
      const link = await organizationsApi.documentLink(app.id, documentId);
      await WebBrowser.openBrowserAsync(link.url);
    } catch (err) {
      alert(t("couldntOpenDocument"), errorMessage(err, t("tryAgain")));
    }
  };

  const withdraw = () => {
    if (!app) return;
    alert(t("withdrawTitle"), t("withdrawBody"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("withdraw"),
        style: "destructive",
        onPress: async () => {
          setBusy(true);
          try {
            setApp(await organizationsApi.withdraw(app.id));
          } catch (err) {
            alert(t("couldntWithdraw"), errorMessage(err, t("tryAgain")));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  if (failed)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("applicationTitle")} onBack={goHome} />
        <Card style={{ margin: 20, padding: 18 }}>
          <Text style={[styles.h, { color: d.ink, textAlign: align }]}>{t("couldntLoadApplications")}</Text>
          <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12 }} />
        </Card>
      </View>
    );
  if (!app) return <ScreenLoader />;

  const meta = statusMeta(app.status);
  const name = app.organization.tradingName || app.organization.legalName || t("untitledBloodBank");
  const steps: OrgTextKey[] = ["nextReview", "nextVideo", "nextDecision", "nextAfter"];

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("applicationTitle")} onBack={goHome} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Card style={styles.card}>
          <View style={[{ flexDirection: rowDir, alignItems: "center", gap: 10 }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.h, { color: d.ink, textAlign: align }]}>{name}</Text>
              <Text style={[styles.small, { color: d.text2, textAlign: align }]}>{t("orgTypeBloodBank")}</Text>
            </View>
            <StatusPill
              kind={meta.kind}
              icon={app.status === "submitted" ? "hourglass" : "block"}
              label={t(meta.labelKey)}
            />
          </View>
          <Text style={[styles.body, { color: d.text2, textAlign: align }]}>
            {app.status === "submitted" ? t("submittedNote") : t("withdrawnNote")}
          </Text>
        </Card>

        {app.status === "submitted" && (
          <>
            <SectionLabel style={styles.section}>{t("whatHappensNext")}</SectionLabel>
            <Card style={styles.card}>
              {steps.map((k, i) => (
                <View key={k} style={[styles.stepRow, { flexDirection: rowDir }]}>
                  <View style={[styles.stepDot, { backgroundColor: i === 0 ? d.teal : d.tealTint }]}>
                    <Text style={[styles.stepNum, { color: i === 0 ? "#FFFFFF" : d.teal }]}>{i + 1}</Text>
                  </View>
                  <Text style={[styles.body, { color: d.ink, flex: 1, marginTop: 0, textAlign: align }, isRTL ? { marginRight: 10 } : { marginLeft: 10 }]}>
                    {t(k)}
                  </Text>
                </View>
              ))}
            </Card>
          </>
        )}

        <SectionLabel style={styles.section}>{t("documentsSection")}</SectionLabel>
        <Card style={styles.card}>
          <View style={[{ flexDirection: rowDir, alignItems: "flex-start", marginBottom: 6 }]}>
            <Icon symbol="lock" size="small" color={d.indigo} />
            <Text style={[styles.small, { color: d.text2, flex: 1, textAlign: align, marginTop: 0 }, isRTL ? { marginRight: 8 } : { marginLeft: 8 }]}>
              {t("documentsPrivate")}
            </Text>
          </View>
          {app.documents.map((doc) => (
            <View key={doc.id} style={[styles.docRow, { flexDirection: rowDir, borderTopColor: d.divider }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.docTitle, { color: d.ink, textAlign: align }]}>{t(DOC_TITLE[doc.kind])}</Text>
                <Text style={[styles.small, { color: d.text2, textAlign: align }]}>{formatBytes(doc.bytes)}</Text>
              </View>
              {app.status === "submitted" && (
                <SmallButton label={t("viewLabel")} icon="visibility" onPress={() => view(doc.id)} height={34} />
              )}
            </View>
          ))}
        </Card>

        {app.canWithdraw && (
          <LargeButton
            label={t("withdraw")}
            variant="outline"
            onPress={withdraw}
            loading={busy}
            disabled={busy}
            style={{ marginTop: 8 }}
          />
        )}
      </ScrollView>
    </View>
  );
}

export default function ApplicationStatusScreen() {
  return (
    <RequireAuth redirectTo="/login">
      <ApplicationStatus />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 40 },
  card: { padding: 16, marginBottom: 12 },
  section: { marginTop: 8, marginBottom: 10 },
  h: { ...textStyle("h3") },
  small: { ...textStyle("bodySmall"), marginTop: 2 },
  body: { ...textStyle("body"), marginTop: 10 },
  stepRow: { alignItems: "center", paddingVertical: 8 },
  stepDot: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  stepNum: { ...textStyle("label", "semibold") },
  docRow: { alignItems: "center", paddingVertical: 10, borderTopWidth: 1, gap: 10 },
  docTitle: { ...textStyle("h4") },
});
