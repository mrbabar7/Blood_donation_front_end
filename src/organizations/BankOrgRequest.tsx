// A blood bank's licence renewal, new branch or ownership transfer: filled in and sent, accepted
// or declined by the new owner, and followed to its decision.
import React from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useOrgText, type OrgTextKey } from "../i18n/organizationTranslations";
import BankBranchFields from "./BankBranchFields";
import { REQUEST_TONE } from "./BankBranches";
import { BankDateField, BankDocument, useFullDay } from "./BankFormParts";
import { BankButton, BankCard, BankHeader, BankLink, BankPill, BankText, useBankLook } from "./BankKit";
import { BankError, BankField, BankFooter, BankNote } from "./BankParts";
import { BloodServicesFields, DoctorFields, LicenceKindField, useOptionNames } from "./BloodBankFields";
import { CheckBox, Fact } from "./BloodRequestParts";
import type { OrgRequestWork } from "./useOrgRequest";
import { formatCnicInput, formatClock } from "./wizard";
import { FILE_LABEL_KEY, requestMeta, requestTypeKey } from "./workspace";

export default function BankOrgRequest({ work, branch }: { work: OrgRequestWork; branch?: string }) {
  const { c, row, isRTL } = useBankLook();
  const { t } = useOrgText();
  const names = useOptionNames();
  const fullDay = useFullDay();
  const { busy, errors, options, actions, newBranch, renewal, shownKinds, uploadable, unfinished, dirty, setDirty, branchForm, services, doctor, kind } = work;
  const req = work.req!;
  const comma = isRTL ? "، " : ", ";
  const licence = newBranch ? req.data.licence : req.data;
  const typed = <A extends unknown[]>(fn: (...a: A) => void) => (...a: A) => {
    fn(...a);
    setDirty(true);
  };

  const body = (): string => {
    const s = req.status;
    if (newBranch) return t(s === "draft" ? "newBranchDraftBodyBlood" : s === "submitted" ? "newBranchSubmittedBodyBlood" : s === "approved" ? "newBranchApprovedBody" : "requestClosedBody");
    if (renewal) return t(s === "draft" ? "renewalDraftBody" : s === "submitted" ? "renewalSubmittedBody" : s === "approved" ? "renewalApprovedBody" : "requestClosedBody");
    if (req.youAreNewOwner) return t(s === "awaiting_acceptance" ? "incomingBody" : s === "submitted" ? "transferSubmittedBody" : s === "approved" ? "transferApprovedYouBody" : "requestClosedBody", { name: req.requestedByName });
    return t(s === "awaiting_acceptance" ? "transferWaitingBody" : s === "submitted" ? "transferSubmittedBody" : s === "approved" ? "transferApprovedBody" : "requestClosedBody", { name: req.targetName });
  };

  const branchPart = newBranch && (
    <>
      <BankText size="section">{t("branchDetails")}</BankText>
      {actions.edit ? (
        <BankBranchFields verified form={branchForm} onChange={typed(work.setBranchForm)} errors={errors} />
      ) : (
        <BankCard>
          <Fact label={t("branchName")} value={req.data.branch?.name} />
          <Fact label={t("branchPhone")} value={req.data.branch?.phone} />
          <Fact label={t("address")} value={[req.data.branch?.fullAddress, req.data.branch?.city, req.data.branch?.province].filter(Boolean).join(comma)} />
          <Fact label={t("openingHours")} value={req.data.branch?.open24h ? t("hours24") : req.data.branch?.openMinutes != null && req.data.branch?.closeMinutes != null ? t("hoursFromTo", { from: formatClock(req.data.branch.openMinutes), to: formatClock(req.data.branch.closeMinutes) }) : ""} />
        </BankCard>
      )}
      <BankText size="section">{t("servicesSection")}</BankText>
      {actions.edit ? (
        <BloodServicesFields value={services} onChange={(k, v) => { work.setServices((s) => ({ ...s, [k]: v })); setDirty(true); }} errors={errors} options={options} />
      ) : (
        <BankCard>
          <Fact label={t("bloodComponents")} value={services.components.map((k) => names.component(k, options)).join(comma)} />
          <Fact label={t("bloodFacilities")} value={services.facilities.map((k) => names.facility(k, options)).join(comma)} />
          <Fact label={t("parentHospital")} value={services.parentHospital} />
          <Fact label={t("secondPhone")} value={services.secondPhone} />
          <Fact label={t("publicEmail")} value={services.email} />
          <Fact label={t("website")} value={services.website} />
        </BankCard>
      )}
    </>
  );

  const licencePart = renewal && (
    <>
      <BankText size="section">{t(newBranch ? "licenceSection" : "renewedLicence")}</BankText>
      {actions.edit ? (
        <>
          <LicenceKindField value={kind} onChange={typed(work.setKind)} error={errors.kind} options={options} />
          <BankField label={t("licenceNumber")} value={work.number} onChangeText={typed(work.setNumber)} autoCapitalize="characters" maxLength={40} error={errors.number} />
          <View style={{ flexDirection: row, gap: 12 }}>
            <View style={{ flex: 1 }}><BankDateField past label={t("issuedOn")} value={work.issueDate} onChange={typed(work.setIssueDate)} error={errors.issueDate} /></View>
            <View style={{ flex: 1 }}><BankDateField label={t("expiresOn")} value={work.expiryDate} onChange={typed(work.setExpiryDate)} error={errors.expiryDate} /></View>
          </View>
        </>
      ) : (
        <BankCard>
          <Fact label={t("licenceKind")} value={kind ? names.licenceKind(kind, options) : ""} />
          <Fact label={t("licenceNumber")} value={licence?.number} />
          <Fact label={t("issuedOn")} value={fullDay(licence?.issueDate)} />
          <Fact label={t("expiresOn")} value={fullDay(licence?.expiryDate)} />
          <Fact label={t("responsibleDoctor")} value={doctor.doctorName} />
          <Fact label={t("pmdcNumber")} value={doctor.pmdcNumber} />
        </BankCard>
      )}
    </>
  );

  const documents = (uploadable || req.files.length > 0) && (
    <>
      {!renewal && <BankText size="section">{t("documentsSection")}</BankText>}
      {shownKinds.map((k) => {
        const file = req.files.find((f) => f.kind === k);
        return (
          <BankDocument
            key={k}
            title={t(FILE_LABEL_KEY[k])}
            hint={t("notUploaded")}
            doc={file}
            busy={busy === `upload:${k}`}
            onRetry={() => {}}
            onView={() => file && work.viewFile(file.id)}
            onChoose={uploadable && !busy ? () => work.upload(k, "file") : undefined}
            onPhoto={() => work.upload(k, "photo")}
          />
        );
      })}
      <BankText size="small">{t("documentsPrivate")}</BankText>
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader title={t(requestTypeKey(req.type))} subtitle={[req.organizationName, branch].filter(Boolean).join(comma)} onBack={work.goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <BankCard>
            <View style={{ alignItems: isRTL ? "flex-end" : "flex-start" }}>
              <BankPill tone={REQUEST_TONE[req.status] ?? "plain"} label={t(requestMeta(req.status, req.youAreNewOwner).labelKey)} />
            </View>
            <BankText color={c.ink}>{body()}</BankText>
          </BankCard>
          {!!req.decision?.note && <BankNote tone="warn" icon="form" text={t("reviewerNote", { note: req.decision.note })} />}
          {branchPart}
          {licencePart}
          {req.type === "ownership_transfer" && (
            <BankCard>
              <Fact label={t("fromLabel")} value={req.requestedByName} />
              <Fact label={t("toLabel")} value={req.targetName} />
              <Fact label={t("transferNote")} value={req.data.note} />
              {!req.youAreNewOwner && <Fact label={t("stayAsManager")} value={t(req.data.formerOwnerStays ? "yes" : "no")} />}
              {req.youAreNewOwner && !actions.accept && <Fact label={t("fullName")} value={req.data.newOwner?.fullName} />}
            </BankCard>
          )}
          {documents}
          {renewal && actions.edit && (
            <>
              <BankText size="section">{t("doctorSection")}</BankText>
              <DoctorFields value={doctor} onChange={(k, v) => { work.setDoctor((x) => ({ ...x, [k]: v })); setDirty(true); }} errors={{ doctorName: errors.fullName, pmdcNumber: errors.pmdcNumber }} hint={t(newBranch ? "doctorHint" : "doctorRenewalHint")} />
            </>
          )}
          {actions.accept && (
            <>
              <BankText size="section">{t("yourDetails")}</BankText>
              <BankField label={t("fullName")} value={work.fullName} onChangeText={work.setFullName} maxLength={120} error={errors.fullName} />
              <BankField label={t("designation")} value={work.designation} onChangeText={work.setDesignation} maxLength={80} error={errors.designation} />
              <BankField label={t("cnic")} placeholder="35202-1234567-1" value={work.cnic} onChangeText={(v) => work.setCnic(formatCnicInput(v))} keyboardType="number-pad" maxLength={15} error={errors.cnic} />
              <Pressable onPress={() => work.setDeclared((v) => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: work.declared }} accessibilityLabel={t("acceptDeclaration", { org: req.organizationName })} style={[styles.agree, { flexDirection: row, backgroundColor: work.declared ? c.maroonTint : c.surface, borderColor: work.declared ? c.maroonInk : c.line }]}>
                <CheckBox on={work.declared} />
                <BankText color={c.ink} style={{ flex: 1 }}>{t("acceptDeclaration", { org: req.organizationName })}</BankText>
              </Pressable>
              <BankError text={errors.declarationAccepted} />
            </>
          )}
          {actions.cancel && <BankLink label={t("cancelRequest")} icon="close" loading={busy === "cancel"} onPress={work.cancelRequest} />}
        </ScrollView>
        {actions.accept ? (
          <BankFooter>
            <View style={{ flexDirection: row, gap: 12 }}>
              <BankButton kind="plain" label={t("decline")} loading={busy === "decline"} disabled={!!busy} onPress={work.decline} />
              <BankButton kind="primary" label={t("acceptOwnership")} loading={busy === "accept"} disabled={!work.declared || req.missingFiles.length > 0 || !!busy} onPress={work.accept} style={{ flex: 1 }} />
            </View>
          </BankFooter>
        ) : actions.submit ? (
          <BankFooter>
            <View style={{ gap: 8 }}>
              {Object.keys(errors).length > 0 ? <BankError text="checkMarkedFields" /> : unfinished ? <BankText size="small">{t("beforeSending" as OrgTextKey)}</BankText> : null}
              <View style={{ flexDirection: row, gap: 12 }}>
                {dirty && <BankButton kind="plain" label={t("save")} loading={busy === "save"} disabled={!!busy} onPress={() => { work.saveRenewal(); }} />}
                <BankButton kind="primary" label={t("sendForReview")} loading={busy === "submit"} disabled={unfinished || !!busy} onPress={work.submit} style={{ flex: 1 }} />
              </View>
            </View>
          </BankFooter>
        ) : null}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 24 },
  agree: { alignItems: "flex-start", gap: 12, borderWidth: 1, borderRadius: 14, padding: 14 },
});
