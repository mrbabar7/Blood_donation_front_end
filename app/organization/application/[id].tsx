import React, { useCallback, useState } from "react";
import { View, Text, ScrollView, StyleSheet, Linking } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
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
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useAlert } from "../../../src/context/AlertContext";
import { ServicesPageBar } from "../../../src/components/ServicesTabBar";
import BankApplicationStatus from "../../../src/organizations/BankApplicationStatus";
import { LoadFailed } from "../../../src/organizations/BankFormParts";
import { BankLoading } from "../../../src/organizations/BankKit";
import OtherLoading from "../../../src/organizations/OtherLoading";
import { useOrgText, OrgTextKey } from "../../../src/i18n/organizationTranslations";
import { organizationsApi, OrganizationApplication } from "../../../src/api/organizations";
import {
  BLOOD_FORM,
  DocumentKind,
  correctionLabelKey,
  errorMessage,
  formatBytes,
  formatWhen,
  statusMeta,
} from "../../../src/organizations/wizard";

const DOC_TITLE: Record<DocumentKind, OrgTextKey> = {
  licence: "docLicence",
  legal_registration: "docLegalRegistration",
  cnic_front: "docCnicFront",
  cnic_back: "docCnicBack",
  authorization_letter: "docAuthorization",
};

// Where an application stands: under review (with the video call once it is booked),
// sent back for changes, verified, suspended, not approved or withdrawn, plus the
// documents sent. Drafts open in the wizard instead.
function ApplicationStatus() {
  const d = useDesign();
  const { t, tt, isRTL } = useOrgText();
  const router = useRouter();
  const alert = useAlert();
  const { id, type, called } = useLocalSearchParams<{ id: string; type?: string; called?: string }>();
  const [app, setApp] = useState<OrganizationApplication | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  const goHome = () =>
    typeof (router as any).dismissTo === "function"
      ? (router as any).dismissTo("/(tabs)/services")
      : router.replace("/(tabs)/services");

  const load = useCallback(async () => {
    try {
      const a = await organizationsApi.get(String(id));
      if (a.status === "draft") {
        router.replace({ pathname: "/organization/apply/[id]", params: { id: a.id, type: a.type } });
        return;
      }
      setApp(a);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [id, router]);

  // Again after coming back from the form.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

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

  // The list says which kind it is before the application is here, so the page starts with its own header.
  const blood = app ? app.form === BLOOD_FORM : !type || type === "bloodbank";
  if (failed && blood) return <LoadFailed title={called || t("applicationTitle")} text={t("couldntLoadApplications")} onBack={goHome} onRetry={load} />;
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
  if (!app) return blood ? <BankLoading title={called || t("applicationTitle")} onBack={goHome}><ServicesPageBar from="services" /></BankLoading> : <OtherLoading title={t("applicationTitle")} onBack={goHome} />;
  if (app.form === BLOOD_FORM) return <BankApplicationStatus app={app} onBack={goHome} onWithdraw={withdraw} withdrawing={busy} />;

  const review = app.review;
  const meta = statusMeta(app.status, review?.organizationStatus);
  const suspended = app.status === "approved" && review?.organizationStatus === "suspended";
  const name = app.organization.tradingName || app.organization.legalName || tt("untitledBloodBank", app.type);
  const underReview = app.status === "submitted" || app.status === "in_review";
  const video = review?.video ?? null;
  const steps: OrgTextKey[] = ["nextReview", "nextVideo", "nextDecision", "nextAfter"];
  // The step the applicant is on: the video step once a call is booked or held.
  const currentStep = video ? 1 : 0;

  const lead: Record<string, string> = {
    submitted: app.resubmittedAt ? t("resubmittedNote") : t("submittedNote"),
    in_review: app.resubmittedAt ? t("resubmittedNote") : t("inReviewNote"),
    changes_requested: t("changesBody"),
    approved: tt(suspended ? "suspendedBody" : "approvedBody", app.type),
    rejected: t("rejectedApplyAgain"),
    withdrawn: t("withdrawnNote"),
  };
  const title: Record<string, OrgTextKey | null> = {
    changes_requested: "changesTitle",
    approved: suspended ? "suspendedTitle" : "approvedTitle",
    rejected: "rejectedTitle",
  };

  const openCorrections = () =>
    router.push({ pathname: "/organization/apply/[id]", params: { id: app.id, type: app.type } });

  const joinCall = async (link: string) => {
    try {
      await Linking.openURL(link);
    } catch {
      alert(t("videoCallTitle"), link);
    }
  };

  const line = (label: string, value: string) => (
    <View style={[styles.kv, { flexDirection: rowDir }]}>
      <Text style={[styles.small, { color: d.text2, width: 70, textAlign: align, marginTop: 0 }]}>{label}</Text>
      <Text style={[styles.bodyTight, { color: d.ink, flex: 1, textAlign: align }]}>{value}</Text>
    </View>
  );

  const bullet = (key: string, text: string, icon: "checkCircle" | "priorityHigh" = "checkCircle", color = d.teal) => (
    <View key={key} style={[styles.bulletRow, { flexDirection: rowDir }]}>
      <Icon symbol={icon} size={16} color={color} />
      <Text style={[styles.bodyTight, { color: d.ink, flex: 1, textAlign: align }, isRTL ? { marginRight: 8 } : { marginLeft: 8 }]}>
        {text}
      </Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("applicationTitle")} onBack={goHome} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Card style={styles.card}>
          <View style={[{ flexDirection: rowDir, alignItems: "center", gap: 10 }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.h, { color: d.ink, textAlign: align }]}>{name}</Text>
              <Text style={[styles.small, { color: d.text2, textAlign: align }]}>{tt("orgTypeBloodBank", app.type)}</Text>
            </View>
            <StatusPill kind={meta.kind} icon={meta.icon} label={t(meta.labelKey)} />
          </View>
          {title[app.status] && (
            <Text style={[styles.h4, { color: d.ink, textAlign: align }]}>{tt(title[app.status]!, app.type)}</Text>
          )}
          <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{lead[app.status] ?? ""}</Text>
          {review?.decidedAt && (app.status === "approved" || app.status === "rejected") && (
            <Text style={[styles.small, { color: d.muted, textAlign: align, marginTop: 8 }]}>
              {t("decidedOnTemplate", { date: formatWhen(review.decidedAt) })}
            </Text>
          )}
        </Card>

        {suspended && review?.suspension?.reason ? (
          <Card tone="danger" style={styles.card}>
            {bullet("suspension", review.suspension.reason, "priorityHigh", d.red)}
          </Card>
        ) : null}

        {app.status === "rejected" && review?.rejection && (
          <>
            <SectionLabel style={styles.section}>{t("rejectedWhy")}</SectionLabel>
            <Card style={styles.card}>
              {review.rejection.reasons.map((r, i) => bullet(`r${i}`, r, "priorityHigh", d.red))}
              {review.rejection.note ? (
                <>
                  <Text style={[styles.small, { color: d.text2, textAlign: align, marginTop: 12 }]}>{t("videoFromTeam")}</Text>
                  <Text style={[styles.bodyTight, { color: d.ink, textAlign: align }]}>{review.rejection.note}</Text>
                </>
              ) : null}
            </Card>
          </>
        )}

        {app.status === "changes_requested" && review && (
          <>
            <Card tone="soft" style={styles.card}>
              {review.correctionMessage ? (
                <Text style={[styles.bodyTight, { color: d.ink, textAlign: align, marginBottom: 6 }]}>
                  {review.correctionMessage}
                </Text>
              ) : null}
              {review.corrections.map((c, i) => {
                const key = correctionLabelKey(c);
                return (
                  <View key={`${c.section}.${c.field}.${i}`} style={[styles.correction, { borderTopColor: d.divider }]}>
                    <Text style={[styles.docTitle, { color: d.ink, textAlign: align }]}>
                      {key ? t(key as OrgTextKey) : c.field}
                    </Text>
                    <Text style={[styles.small, { color: d.text2, textAlign: align }]}>{c.reason}</Text>
                  </View>
                );
              })}
            </Card>
            <LargeButton label={t("makeChanges")} onPress={openCorrections} style={{ marginBottom: 12 }} />
          </>
        )}

        {video && underReview && (
          <>
            <SectionLabel style={styles.section}>{t("videoCallTitle")}</SectionLabel>
            <Card style={styles.card}>
              {video.status === "scheduled" ? (
                <>
                  {line(t("videoWhen"), formatWhen(video.scheduledAt))}
                  {line(t("videoHow"), video.methodLabel)}
                  {video.method === "whatsapp_video" && !video.link && (
                    <Text style={[styles.small, { color: d.text2, textAlign: align }]}>{t("videoWhatsappNote")}</Text>
                  )}
                  {video.link ? (
                    <LargeButton label={t("joinCall")} onPress={() => joinCall(video.link)} style={{ marginTop: 12 }} />
                  ) : null}
                  {video.instructions ? (
                    <>
                      <Text style={[styles.small, { color: d.text2, textAlign: align, marginTop: 14 }]}>{t("videoFromTeam")}</Text>
                      <Text style={[styles.bodyTight, { color: d.ink, textAlign: align }]}>{video.instructions}</Text>
                    </>
                  ) : null}
                  <Text style={[styles.docTitle, { color: d.ink, textAlign: align, marginTop: 14 }]}>{t("videoReadyTitle")}</Text>
                  {bullet("cnic", t("videoReadyCnic"))}
                  {bullet("licence", tt("videoReadyLicence", app.type))}
                  {bullet("branch", tt("videoReadyBranch", app.type))}
                </>
              ) : (
                <Text style={[styles.bodyTight, { color: d.ink, textAlign: align }]}>
                  {video.status === "passed" ? t("videoPassed") : video.status === "no_show" ? t("videoNoShow") : t("videoFailed")}
                </Text>
              )}
            </Card>
          </>
        )}

        {underReview && (
          <>
            <SectionLabel style={styles.section}>{t("whatHappensNext")}</SectionLabel>
            <Card style={styles.card}>
              {steps.map((k, i) => {
                const done = i < currentStep;
                const now = i === currentStep;
                return (
                  <View key={k} style={[styles.stepRow, { flexDirection: rowDir }]}>
                    <View style={[styles.stepDot, { backgroundColor: now || done ? d.teal : d.tealTint }]}>
                      {done ? (
                        <Icon symbol="check" size={16} color="#FFFFFF" />
                      ) : (
                        <Text style={[styles.stepNum, { color: now ? "#FFFFFF" : d.teal }]}>{i + 1}</Text>
                      )}
                    </View>
                    <Text style={[styles.body, { color: d.ink, flex: 1, marginTop: 0, textAlign: align }, isRTL ? { marginRight: 10 } : { marginLeft: 10 }]}>
                      {tt(k, app.type)}
                    </Text>
                  </View>
                );
              })}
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
              {app.status !== "withdrawn" && (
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
  h4: { ...textStyle("h4"), marginTop: 12 },
  bodyTight: { ...textStyle("body") },
  kv: { paddingVertical: 4, alignItems: "flex-start" },
  bulletRow: { alignItems: "flex-start", marginTop: 8 },
  correction: { borderTopWidth: 1, paddingTop: 10, marginTop: 10 },
  small: { ...textStyle("bodySmall"), marginTop: 2 },
  body: { ...textStyle("body"), marginTop: 10 },
  stepRow: { alignItems: "center", paddingVertical: 8 },
  stepDot: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  stepNum: { ...textStyle("label", "semibold") },
  docRow: { alignItems: "center", paddingVertical: 10, borderTopWidth: 1, gap: 10 },
  docTitle: { ...textStyle("h4") },
});
