import React, { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, Pressable, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import RequireAuth from "../../../src/components/RequireAuth";
import { Card, DetailHeader, FormField, LargeButton, SmallButton, StatusPill } from "../../../src/components/DesignKit";
import Icon from "../../../src/components/Icon";
import ScreenLoader from "../../../src/components/ScreenLoader";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useAlert } from "../../../src/context/AlertContext";
import { useOrgText } from "../../../src/i18n/organizationTranslations";
import { organizationsApi, workspaceApi, BloodBankOptions, OrganizationRequest, RequestFileKind, WorkspaceOrganization } from "../../../src/api/organizations";
import {
  displayDateToIso,
  errorCode,
  errorMessage,
  fieldErrors,
  formatBytes,
  formatCnicInput,
  isoToDisplayDate,
} from "../../../src/organizations/wizard";
import { FILE_LABEL_KEY, can, requestActions, requestMeta, requestTypeKey } from "../../../src/organizations/workspace";
import { chooseDocument, takeDocumentPhoto } from "../../../src/organizations/pickFile";
import BranchFields from "../../../src/organizations/BranchFields";
import { BloodServicesFields, DoctorFields, LicenceKindField, useOptionNames } from "../../../src/organizations/BloodBankFields";
import { doctorFormFrom, doctorPayload, servicesFormFrom, servicesPayload } from "../../../src/organizations/registration";
import { BranchForm, branchFormFrom, branchPayload, formatClockRange } from "../../../src/organizations/workspace";

const BRANCH_FIELDS: (keyof BranchForm)[] = ["name", "phone", "province", "city", "fullAddress", "location", "open24h", "opensAt", "closesAt", "operatingDays"];

// One licence renewal, ownership transfer or new branch: fill in and send a renewal or a
// new branch, accept or
// decline a transfer offered to you, or follow either to its decision.
function RequestScreen() {
  const d = useDesign();
  const { t, isRTL } = useOrgText();
  const router = useRouter();
  const alert = useAlert();
  const { id, branch } = useLocalSearchParams<{ id: string; branch?: string }>();
  const [req, setReq] = useState<OrganizationRequest | null>(null);
  const [org, setOrg] = useState<WorkspaceOrganization | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  // licence renewal fields
  const [number, setNumber] = useState("");
  const [issueDate, setIssueDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [dirty, setDirty] = useState(false);
  const [branchForm, setBranchForm] = useState<BranchForm>(branchFormFrom(null));
  // Blood banks, once the server has the new form on.
  const [options, setOptions] = useState<BloodBankOptions | null>(null);
  const [kind, setKind] = useState("");
  const [doctor, setDoctor] = useState(doctorFormFrom(null));
  const [services, setServices] = useState(servicesFormFrom(null));
  const names = useOptionNames();
  // acceptance fields
  const [fullName, setFullName] = useState("");
  const [designation, setDesignation] = useState("");
  const [cnic, setCnic] = useState("");
  const [declared, setDeclared] = useState(false);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/services"));

  const adopt = useCallback((r: OrganizationRequest, resetForm: boolean) => {
    setReq(r);
    if (resetForm) {
      const lic = r.type === "new_branch" ? r.data.licence ?? {} : r.data;
      setNumber(lic.number ?? "");
      setIssueDate(isoToDisplayDate(lic.issueDate));
      setExpiryDate(isoToDisplayDate(lic.expiryDate));
      if (r.type === "new_branch") setBranchForm(branchFormFrom(r.data.branch));
      setKind(lic.kind ?? "");
      setDoctor(doctorFormFrom(r.data.doctor));
      setServices(servicesFormFrom(r.data.services));
      setDirty(false);
    }
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await workspaceApi.get(String(id));
      adopt(r, true);
      if (!r.youAreNewOwner) {
        const [orgs, config] = await Promise.all([
          workspaceApi.organizations().catch(() => []),
          r.type === "ownership_transfer" ? null : organizationsApi.config().catch(() => null),
        ]);
        const mine = orgs.find((o) => o.id === r.organizationId) ?? null;
        setOrg(mine);
        setOptions(mine?.type === "bloodbank" ? config?.bloodBank ?? null : null);
      }
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [id, adopt]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (label: string, fn: () => Promise<OrganizationRequest>, failTitle: string, resetForm = false) => {
    setBusy(label);
    setErrors({});
    try {
      const next = await fn();
      adopt(next, resetForm);
      return next;
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(fields);
      if (errorCode(err) === "STALE") {
        alert(failTitle, t("requestChanged"));
        load();
      } else if (!Object.keys(fields).length) {
        alert(failTitle, errorMessage(err, t("tryAgain")));
      }
      return null;
    } finally {
      setBusy("");
    }
  };

  /** Saves unsaved licence fields; returns the latest request, or null when it failed. */
  const saveRenewal = async (): Promise<OrganizationRequest | null> => {
    if (!req) return null;
    const issue = displayDateToIso(issueDate);
    const expiry = displayDateToIso(expiryDate);
    const local: Record<string, string> = {};
    if (issue === null) local.issueDate = t("invalidDate");
    if (expiry === null) local.expiryDate = t("invalidDate");
    const licence = { number: number.trim(), issueDate: issue ?? "", expiryDate: expiry ?? "" };
    let body: Record<string, unknown> = options ? { ...licence, kind, doctor: doctorPayload(doctor) } : licence;
    if (req.type === "new_branch") {
      const b = branchPayload(branchForm, BRANCH_FIELDS);
      Object.assign(local, b.errors);
      // Blank fields stay unsaved in a draft; the server says what is missing on sending.
      const branch = Object.fromEntries(Object.entries(b.payload).filter(([, v]) => v !== "" && v !== null && !(Array.isArray(v) && !v.length)));
      const lic = Object.fromEntries(Object.entries(licence).filter(([, v]) => v !== ""));
      body = { branch, licence: lic };
      if (options) body = { branch, licence: { ...lic, kind }, services: servicesPayload(services), doctor: doctorPayload(doctor) };
    }
    if (Object.keys(local).length) {
      setErrors(local);
      return null;
    }
    if (!dirty) return req;
    return run("save", () => workspaceApi.update(req.id, body, req.revision), t("couldntSave"), true);
  };

  const upload = async (kind: RequestFileKind, how: "file" | "photo") => {
    if (!req) return;
    const picked = how === "file" ? await chooseDocument(kind) : await takeDocumentPhoto(kind);
    if (!picked) return;
    if ("problem" in picked) {
      alert(t(FILE_LABEL_KEY[kind]), t(picked.problem));
      return;
    }
    if (kind === "licence" && dirty && !(await saveRenewal())) return;
    await run(`upload:${kind}`, () => workspaceApi.uploadFile(req.id, kind, picked.file), t("uploadFailed"));
  };

  const viewFile = async (fileId: string) => {
    if (!req) return;
    try {
      const link = await workspaceApi.fileLink(req.id, fileId);
      await WebBrowser.openBrowserAsync(link.url);
    } catch (err) {
      alert(t("couldntOpenDocument"), errorMessage(err, t("tryAgain")));
    }
  };

  const submit = async () => {
    const latest = await saveRenewal();
    if (!latest) return;
    await run("submit", () => workspaceApi.submit(latest.id, latest.revision), t("couldntSend"));
  };

  const cancelRequest = () =>
    req &&
    alert(t("cancelRequestTitle"), t("cancelRequestBody"), [
      { text: t("keepIt"), style: "cancel" },
      { text: t("cancelRequest"), style: "destructive", onPress: () => run("cancel", () => workspaceApi.cancel(req.id), t("couldntCancel")) },
    ]);

  const accept = () =>
    req &&
    run(
      "accept",
      () => workspaceApi.accept(req.id, { fullName: fullName.trim(), designation: designation.trim(), cnic, declarationAccepted: declared, revision: req.revision }),
      t("couldntAccept"),
    );

  const decline = () =>
    req &&
    alert(t("declineTitle"), t("declineBody"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("decline"), style: "destructive", onPress: () => run("decline", () => workspaceApi.decline(req.id), t("couldntDecline")) },
    ]);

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
  if (!req) return <ScreenLoader />;

  const meta = requestMeta(req.status, req.youAreNewOwner);
  const actions = requestActions(req, {
    canRenew: can(org, req.type === "new_branch" ? "branch.manage" : "licence.renew"),
    isOwner: org?.role === "owner",
    startedIt: req.youStartedIt,
  });
  const newBranch = req.type === "new_branch";
  const renewal = req.type === "licence_renewal" || newBranch; // both carry a licence the requester fills in
  const kinds: RequestFileKind[] = renewal ? ["licence"] : ["cnic_front", "cnic_back", "ownership_document"];
  const shownKinds = kinds.filter(
    (k) => k !== "ownership_document" || req.startedByPlatform || req.files.some((f) => f.kind === k),
  );
  const missing = new Set(req.missingFiles.map((m) => m.kind));
  const uploadable = renewal ? actions.edit : actions.uploadAsTarget;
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
              ? t(req.status === "draft" ? (options ? "newBranchDraftBodyBlood" : "newBranchDraftBody") : req.status === "submitted" ? (options ? "newBranchSubmittedBodyBlood" : "newBranchSubmittedBody") : req.status === "approved" ? "newBranchApprovedBody" : "requestClosedBody")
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

        {newBranch && options && (
          <Card style={styles.card}>
            <Text style={[styles.label, { color: d.muted, textAlign: align }]}>{t("servicesSection")}</Text>
            {actions.edit ? (
              <BloodServicesFields value={services} onChange={(k, v) => { setServices((s) => ({ ...s, [k]: v })); setDirty(true); }} errors={errors} options={options} />
            ) : (
              <>
                {line(t("bloodComponents"), services.components.map((k) => names.component(k, options)).join(", "))}
                {line(t("bloodFacilities"), services.facilities.map((k) => names.facility(k, options)).join(", "))}
                {line(t("parentHospital"), services.parentHospital)}
                {line(t("secondPhone"), services.secondPhone)}
                {line(t("publicEmail"), services.email)}
                {line(t("website"), services.website)}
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
                {options && (
                  <>
                    <View style={{ height: 14 }} />
                    <LicenceKindField value={kind} onChange={(v) => { setKind(v); setDirty(true); }} error={errors.kind} options={options} />
                    <Text style={[styles.label, { color: d.muted, textAlign: align, marginTop: 20, marginBottom: 0 }]}>{t("doctorSection")}</Text>
                    <DoctorFields
                      value={doctor}
                      onChange={(k, v) => { setDoctor((x) => ({ ...x, [k]: v })); setDirty(true); }}
                      errors={{ doctorName: errors.fullName, pmdcNumber: errors.pmdcNumber }}
                      hint={t(newBranch ? "doctorHint" : "doctorRenewalHint")}
                    />
                  </>
                )}
                {dirty && <SmallButton label={t("save")} loading={busy === "save"} onPress={() => { saveRenewal(); }} style={{ marginTop: 12, alignSelf: isRTL ? "flex-end" : "flex-start" }} />}
              </>
            ) : (
              <>
                {line(t("licenceNumber"), newBranch ? req.data.licence?.number : req.data.number)}
                {line(t("issueDate"), isoToDisplayDate(newBranch ? req.data.licence?.issueDate : req.data.issueDate))}
                {line(t("expiryDate"), isoToDisplayDate(newBranch ? req.data.licence?.expiryDate : req.data.expiryDate))}
                {options && line(t("licenceKind"), kind ? names.licenceKind(kind, options) : "")}
                {options && line(t("doctorName"), doctor.doctorName)}
                {options && line(t("pmdcNumber"), doctor.pmdcNumber)}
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
            disabled={req.missingFiles.length > 0 || !number.trim() || !issueDate || !expiryDate || !!busy}
            style={{ marginTop: 4 }}
          />
        )}
        {actions.cancel && (
          <SmallButton label={t("cancelRequest")} variant="dangerOutline" onPress={cancelRequest} loading={busy === "cancel"} style={{ marginTop: 14, alignSelf: "center" }} />
        )}
      </ScrollView>
    </View>
  );
}

export default function RequestDetailScreen() {
  return (
    <RequireAuth redirectTo="/login">
      <RequestScreen />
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
