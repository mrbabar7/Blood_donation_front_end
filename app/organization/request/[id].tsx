import React from "react";
import { View, Text, ScrollView, Pressable, StyleSheet } from "react-native";
import { BottomInset } from "../../../src/components/StickyFooter";
import { useLocalSearchParams } from "expo-router";
import RequireAuth from "../../../src/components/RequireAuth";
import { Card, DetailHeader, FormField, LargeButton, SmallButton, StatusPill } from "../../../src/components/DesignKit";
import Icon from "../../../src/components/Icon";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useOrgText } from "../../../src/i18n/organizationTranslations";
import { formatBytes, formatCnicInput, isoToDisplayDate } from "../../../src/organizations/wizard";
import { FILE_LABEL_KEY, formatClockRange, requestMeta, requestTypeKey } from "../../../src/organizations/workspace";
import { LoadFailed } from "../../../src/organizations/BankFormParts";
import { BankLoading } from "../../../src/organizations/BankKit";
import BankOrgRequest from "../../../src/organizations/BankOrgRequest";
import OtherLoading from "../../../src/organizations/OtherLoading";
import BranchFields from "../../../src/organizations/BranchFields";
import { useOrgRequest, type OrgRequestWork } from "../../../src/organizations/useOrgRequest";

// One licence renewal, ownership transfer or new branch: fill in and send a renewal or a
// new branch, accept or
// decline a transfer offered to you, or follow either to its decision.
function RequestScreen({ work }: { work: OrgRequestWork }) {
  const d = useDesign();
  const { t, isRTL } = useOrgText();
  const { branch } = useLocalSearchParams<{ branch?: string }>();
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  const {
    req, failed, load, busy, errors, actions, newBranch, renewal, shownKinds, uploadable, unfinished, goBack,
    number, setNumber, issueDate, setIssueDate, expiryDate, setExpiryDate, dirty, setDirty, branchForm, setBranchForm,
    fullName, setFullName, designation, setDesignation, cnic, setCnic, declared, setDeclared,
    saveRenewal, upload, viewFile, submit, cancelRequest, accept, decline,
  } = work;

  if (failed)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("requestTitle")} onBack={goBack} />
        <Card style={styles.card}>
          <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t("couldntLoadRequest")}</Text>
          <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12, alignSelf: isRTL ? "flex-end" : "flex-start" }} />
        </Card>
      </View>
    );
  if (!req) return <OtherLoading title={t("requestTitle")} onBack={goBack} />;

  const meta = requestMeta(req.status, req.youAreNewOwner);
  const missing = new Set(req.missingFiles.map((m) => m.kind));
  const line = (label: string, value?: string | null) =>
    value ? (
      <View style={[styles.kv, { flexDirection: rowDir }]}>
        <Text style={[styles.meta, { color: d.muted, width: 130, marginTop: 0, textAlign: align }]}>{label}</Text>
        <Text style={[styles.body, { color: d.ink, flex: 1, marginTop: 0, textAlign: align }]}>{value}</Text>
      </View>
    ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t(requestTypeKey(req.type))} subtitle={[req.organizationName, branch].filter(Boolean).join(" · ")} onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card style={styles.card}>
          <View style={[styles.row, { flexDirection: rowDir }]}>
            <Text style={[styles.cardTitle, { color: d.ink, flex: 1, textAlign: align }]}>{req.organizationName}</Text>
            <StatusPill kind={meta.kind} icon={meta.icon} label={t(meta.labelKey)} />
          </View>
          <Text style={[styles.body, { color: d.text2, textAlign: align }]}>
            {newBranch
              ? t(req.status === "draft" ? "newBranchDraftBody" : req.status === "submitted" ? "newBranchSubmittedBody" : req.status === "approved" ? "newBranchApprovedBody" : "requestClosedBody")
              : renewal
              ? t(req.status === "draft" ? "renewalDraftBody" : req.status === "submitted" ? "renewalSubmittedBody" : req.status === "approved" ? "renewalApprovedBody" : "requestClosedBody")
              : req.youAreNewOwner
                ? t(req.status === "awaiting_acceptance" ? "incomingBody" : req.status === "submitted" ? "transferSubmittedBody" : req.status === "approved" ? "transferApprovedYouBody" : "requestClosedBody", { name: req.requestedByName })
                : t(req.status === "awaiting_acceptance" ? "transferWaitingBody" : req.status === "submitted" ? "transferSubmittedBody" : req.status === "approved" ? "transferApprovedBody" : "requestClosedBody", { name: req.targetName })}
          </Text>
          {req.decision?.note ? (
            <View style={[styles.banner, { backgroundColor: d.redTint }]}>
              <Text style={[styles.body, { color: d.ink, marginTop: 0, textAlign: align }]}>{t("reviewerNote", { note: req.decision.note })}</Text>
            </View>
          ) : null}
        </Card>

        {newBranch && (
          <Card style={styles.card}>
            <Text style={[styles.label, { color: d.muted, textAlign: align }]}>{t("branchDetails")}</Text>
            {actions.edit ? (
              <BranchFields form={branchForm} onChange={(f) => { setBranchForm(f); setDirty(true); }} errors={errors} verified />
            ) : (
              <>
                {line(t("branchName"), req.data.branch?.name)}
                {line(t("branchPhone"), req.data.branch?.phone)}
                {line(t("address"), [req.data.branch?.fullAddress, req.data.branch?.city, req.data.branch?.province].filter(Boolean).join(", "))}
                {line(t("openingHours"), req.data.branch?.open24h ? t("hours24") : formatClockRange(req.data.branch?.openMinutes, req.data.branch?.closeMinutes))}
              </>
            )}
          </Card>
        )}

        {renewal && (
          <Card style={styles.card}>
            <Text style={[styles.label, { color: d.muted, textAlign: align }]}>{newBranch ? t("licenceSection") : t("renewedLicence")}</Text>
            {actions.edit ? (
              <>
                <FormField label={t("licenceNumber")} value={number} onChangeText={(v) => { setNumber(v); setDirty(true); }} autoCapitalize="characters" maxLength={40} error={errors.number} />
                <View style={{ flexDirection: rowDir, gap: 12, marginTop: 12 }}>
                  <View style={{ flex: 1 }}>
                    <FormField label={t("issueDate")} placeholder={t("dateHint")} value={issueDate} onChangeText={(v) => { setIssueDate(v); setDirty(true); }} keyboardType="numbers-and-punctuation" maxLength={10} error={errors.issueDate} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <FormField label={t("expiryDate")} placeholder={t("dateHint")} value={expiryDate} onChangeText={(v) => { setExpiryDate(v); setDirty(true); }} keyboardType="numbers-and-punctuation" maxLength={10} error={errors.expiryDate} />
                  </View>
                </View>
                {dirty && <SmallButton label={t("save")} loading={busy === "save"} onPress={() => { saveRenewal(); }} style={{ marginTop: 12, alignSelf: isRTL ? "flex-end" : "flex-start" }} />}
              </>
            ) : (
              <>
                {line(t("licenceNumber"), newBranch ? req.data.licence?.number : req.data.number)}
                {line(t("issueDate"), isoToDisplayDate(newBranch ? req.data.licence?.issueDate : req.data.issueDate))}
                {line(t("expiryDate"), isoToDisplayDate(newBranch ? req.data.licence?.expiryDate : req.data.expiryDate))}
              </>
            )}
          </Card>
        )}

        {req.type === "ownership_transfer" && (
          <Card style={styles.card}>
            {line(t("fromLabel"), req.requestedByName)}
            {line(t("toLabel"), req.targetName)}
            {line(t("transferNote"), req.data.note)}
            {!req.youAreNewOwner && line(t("stayAsManager"), req.data.formerOwnerStays ? t("yes") : t("no"))}
            {req.youAreNewOwner && !actions.accept && line(t("fullName"), req.data.newOwner?.fullName)}
          </Card>
        )}

        {(uploadable || req.files.length > 0) && (
          <Card style={styles.card}>
            <Text style={[styles.label, { color: d.muted, textAlign: align }]}>{t("documentsSection")}</Text>
            <Text style={[styles.meta, { color: d.text2, textAlign: align, marginTop: 0 }]}>{t("documentsPrivate")}</Text>
            {shownKinds.map((kind) => {
              const file = req.files.find((f) => f.kind === kind);
              return (
                <View key={kind} style={[styles.docRow, { borderTopColor: d.divider }]}>
                  <View style={[styles.row, { flexDirection: rowDir }]}>
                    <Icon symbol={file ? "checkCircle" : missing.has(kind) ? "priorityHigh" : "info"} size={18} color={file ? d.teal : d.red} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.body, { color: d.ink, marginTop: 0, textAlign: align }]}>{t(FILE_LABEL_KEY[kind])}</Text>
                      <Text style={[styles.meta, { color: d.muted, marginTop: 2, textAlign: align }]}>
                        {file ? `${file.originalName} · ${formatBytes(file.bytes)}` : t("notUploaded")}
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.actions, { flexDirection: rowDir, marginTop: 8 }]}>
                    {file && <SmallButton label={t("view")} onPress={() => viewFile(file.id)} height={34} />}
                    {uploadable && (
                      <>
                        <SmallButton label={t("takePhoto")} onPress={() => upload(kind, "photo")} height={34} disabled={!!busy} />
                        <SmallButton label={file ? t("replace") : t("chooseFile")} variant={file ? "outline" : "primary"} loading={busy === `upload:${kind}`} onPress={() => upload(kind, "file")} height={34} />
                      </>
                    )}
                  </View>
                </View>
              );
            })}
          </Card>
        )}

        {actions.accept && (
          <Card style={styles.card}>
            <Text style={[styles.label, { color: d.muted, textAlign: align }]}>{t("yourDetails")}</Text>
            <FormField label={t("fullName")} value={fullName} onChangeText={setFullName} maxLength={120} error={errors.fullName} />
            <View style={{ height: 12 }} />
            <FormField label={t("designation")} value={designation} onChangeText={setDesignation} maxLength={80} error={errors.designation} />
            <View style={{ height: 12 }} />
            <FormField label={t("cnic")} value={cnic} onChangeText={(v) => setCnic(formatCnicInput(v))} keyboardType="number-pad" maxLength={15} error={errors.cnic} />
            <Pressable
              onPress={() => setDeclared((v) => !v)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: declared }}
              style={[styles.declaration, { flexDirection: rowDir, borderColor: declared ? d.teal : d.border }]}
            >
              <Icon symbol={declared ? "checkCircle" : "taskAlt"} size="medium" color={declared ? d.teal : d.muted} />
              <Text style={[styles.body, { color: d.ink, flex: 1, marginTop: 0, textAlign: align }, isRTL ? { marginRight: 10 } : { marginLeft: 10 }]}>
                {t("acceptDeclaration", { org: req.organizationName })}
              </Text>
            </Pressable>
            {errors.declarationAccepted ? <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{errors.declarationAccepted}</Text> : null}
            <LargeButton
              label={t("acceptOwnership")}
              onPress={accept}
              loading={busy === "accept"}
              disabled={!declared || req.missingFiles.length > 0 || !!busy}
              style={{ marginTop: 16 }}
            />
            <SmallButton label={t("decline")} variant="dangerOutline" onPress={decline} loading={busy === "decline"} style={{ marginTop: 10, alignSelf: "center" }} />
          </Card>
        )}

        {actions.submit && (
          <LargeButton
            label={t("sendForReview")}
            onPress={submit}
            loading={busy === "submit"}
            disabled={unfinished || !!busy}
            style={{ marginTop: 4 }}
          />
        )}
        {actions.cancel && (
          <SmallButton label={t("cancelRequest")} variant="dangerOutline" onPress={cancelRequest} loading={busy === "cancel"} style={{ marginTop: 14, alignSelf: "center" }} />
        )}
        <BottomInset />
      </ScrollView>
    </View>
  );
}

function RequestPage() {
  const { id, branch, type } = useLocalSearchParams<{ id: string; branch?: string; type?: string }>();
  const { t } = useOrgText();
  const work = useOrgRequest(String(id));
  // What opened the page says which kind it is before the request is here.
  if (type === "bloodbank" && work.failed) return <LoadFailed title={t("requestTitle")} text={t("couldntLoadRequest")} onBack={work.goBack} onRetry={work.load} />;
  if (type === "bloodbank" && !work.req) return <BankLoading title={t("requestTitle")} subtitle={branch} onBack={work.goBack} />;
  return work.req?.organizationType === "bloodbank" ? <BankOrgRequest work={work} branch={branch} /> : <RequestScreen work={work} />;
}

export default function RequestDetailScreen() {
  return (
    <RequireAuth redirectTo="/login">
      <RequestPage />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  card: { marginBottom: 12, padding: 18 },
  row: { alignItems: "center", gap: 10 },
  kv: { gap: 10, marginTop: 8 },
  cardTitle: { ...textStyle("h3") },
  label: { ...textStyle("label", "semibold"), marginBottom: 8 },
  body: { ...textStyle("body"), marginTop: 6 },
  meta: { ...textStyle("bodySmall"), marginTop: 6 },
  banner: { borderRadius: 12, padding: 12, marginTop: 12 },
  docRow: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, marginTop: 12 },
  actions: { justifyContent: "flex-end", gap: 8 },
  declaration: { alignItems: "flex-start", borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 16 },
});
