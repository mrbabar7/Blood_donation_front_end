// Registering a blood bank, in six steps. Each step is saved on its own, so it can be finished
// later; while corrections are asked for, only the steps with something to correct are shown.
import React from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useOrgText, type OrgTextKey } from "../i18n/organizationTranslations";
import { InBloodBank } from "../theme/redesign";
import { F } from "../theme/fonts";
import type { OrganizationApplication } from "../api/organizations";
import { BankButton, BankCard, BankHeader, BankText, LineIcon, useBankLook } from "./BankKit";
import { BankError, BankField, BankFooter, BankNote, useMoment } from "./BankParts";
import { BankDateField, BankDocument, BankHoursFields, BankPick, BankYesNo } from "./BankFormParts";
import { BloodServicesFields, DoctorFields, LicenceKindField, Lock } from "./BloodBankFields";
import BankAnswers, { BANK_STEP_TITLE } from "./BankAnswers";
import OrgLocationFields, { PinSet } from "./OrgLocationFields";
import { DOC_TEXT, PLACE_FIELDS, type ApplicationForm } from "./useApplicationForm";
import type { RegistrationForm as Form } from "./registration";
import { correctionLabelKey, correctionSteps, documentOpen, documentsOnStep, formatCnicInput, stepForItem, type DocumentKind, type WizardStep } from "./wizard";

const JUST_NOW = 90_000;

export default function BankApply({ work, app, form }: { work: ApplicationForm; app: OrganizationApplication; form: Form }) {
  const { c, row, start } = useBankLook();
  const { t } = useOrgText();
  const moment = useMoment();
  const { errors, set, step, steps, stepIndex, fieldOpen, saving, correcting, savedAt } = work;
  const at = { n: stepIndex + 1, total: steps.length };
  const saved = !savedAt || Date.now() - Date.parse(savedAt) < JUST_NOW ? t("stepSavedNow", at) : t("stepSavedAt", { ...at, time: moment(savedAt, true) });

  const text = (key: keyof Form & ("legalName" | "tradingName" | "registrationNumber" | "registrationAuthority" | "branchName" | "phone" | "fullAddress" | "fullName" | "designation" | "licenceNumber"), label: string, more: Partial<React.ComponentProps<typeof BankField>> = {}) => (
    <Lock open={fieldOpen(key)}>
      <BankField label={label} value={form[key]} onChangeText={(v) => set(key, v)} error={errors[key]} {...more} />
    </Lock>
  );

  const document = (kind: DocumentKind) => {
    const doc = app.documents.find((x) => x.kind === kind);
    const failed = work.failedUploads[kind];
    const open = documentOpen(work.editableItems, kind);
    return (
      <BankDocument
        key={kind}
        title={t(DOC_TEXT[kind].title)}
        hint={t(kind === "licence" ? "baLicenceFile" : DOC_TEXT[kind].hint)}
        doc={doc}
        busy={!!work.uploading[kind]}
        problem={failed?.message}
        onRetry={() => failed && work.upload(kind, failed.file)}
        onView={() => doc && work.viewDocument(doc.id)}
        onChoose={open ? () => work.chooseFile(kind) : undefined}
        onPhoto={() => work.takePhoto(kind)}
        onRemove={open && !correcting && doc ? () => work.removeDocument(doc.id) : undefined}
      />
    );
  };
  const documents = (s: WizardStep) => documentsOnStep(s, app.form, form.isOwner).map(document);
  const privacy = <BankText size="small">{t("documentsPrivate")} {t("fileRules")}.</BankText>;

  const body: Partial<Record<WizardStep, () => React.ReactNode>> = {
    organization: () => (
      <>
        {text("legalName", t("legalName"), { maxLength: 150 })}
        {text("tradingName", `${t("tradingName")} (${t("optional")})`, { maxLength: 150, hint: t("tradingNameHint") })}
        <Lock open={fieldOpen("legalForm")}>
          <BankPick label={t("legalForm")} placeholder={t("chooseLegalForm")} value={work.legalForm?.label ?? null} options={work.legalForms.map((f) => f.label)} onSelect={(label) => set("legalForm", work.legalForms.find((f) => f.label === label)?.key ?? "")} error={errors.legalForm} />
        </Lock>
        {work.legalForm && !work.legalForm.registrationRequired ? (
          <BankNote icon="form" text={t("governmentNoRegistration")} />
        ) : (
          <>
            {text("registrationNumber", t("registrationNumber"), { autoCapitalize: "characters", maxLength: 60 })}
            {text("registrationAuthority", t("registrationAuthority"), { maxLength: 120, hint: t("registrationAuthorityHint") })}
          </>
        )}
        {documents("organization")}
        {privacy}
      </>
    ),
    branch: () => (
      <>
        {text("branchName", t("branchName"), { maxLength: 120 })}
        {text("phone", t("branchPhone"), { keyboardType: "phone-pad", maxLength: 20 })}
        {PLACE_FIELDS.every(fieldOpen) ? (
          <InBloodBank>
            <OrgLocationFields value={form} onChange={work.setPlace} errors={errors as Record<string, string>} provinces={work.provinces} />
          </InBloodBank>
        ) : (
          // Corrections: only what the reviewer sent back can change
          <>
            <Lock open={fieldOpen("province")}>
              <BankPick
                label={t("province")}
                value={form.province || null}
                options={work.provinces}
                onSelect={(v) => {
                  set("province", v);
                  if (v !== form.province) set("city", "");
                }}
                error={errors.province}
              />
            </Lock>
            <Lock open={fieldOpen("city")}>
              <BankPick label={t("city")} placeholder={t("chooseCity")} value={form.city || null} options={work.regions.cities[form.province] ?? []} onSelect={(v) => set("city", v)} disabled={!form.province} searchable error={errors.city} />
            </Lock>
            {text("fullAddress", t("address"), { maxLength: 300, multiline: true })}
            <Lock open={fieldOpen("location")}>
              <View style={{ gap: 8 }}>
                <BankText size="place">{t("mapPin")}</BankText>
                <BankText size="small">{t("pinHint")}</BankText>
                {!!form.location && <PinSet />}
                <BankButton icon="pin" label={t(form.location ? "pinMoveHere" : "pinSetHere")} onPress={work.pinFromCurrentLocation} loading={work.locating} style={{ alignSelf: start }} />
                <BankError text={errors.location} />
              </View>
            </Lock>
          </>
        )}
        <BankText size="small">{t("punjabOnlyNote")}</BankText>
      </>
    ),
    licence: () => (
      <>
        <LicenceKindField value={form.licenceKind} onChange={(v) => set("licenceKind", v)} error={errors.licenceKind} options={work.bloodOptions} open={fieldOpen("licenceKind")} />
        {text("licenceNumber", t("licenceNumber"), { autoCapitalize: "characters", maxLength: 40 })}
        <View style={{ flexDirection: row, gap: 12 }}>
          <Lock open={fieldOpen("issueDate")} style={{ flex: 1 }}>
            <BankDateField past label={t("issuedOn")} value={form.issueDate} onChange={(v) => set("issueDate", v)} error={errors.issueDate} />
          </Lock>
          <Lock open={fieldOpen("expiryDate")} style={{ flex: 1 }}>
            <BankDateField label={t("expiresOn")} value={form.expiryDate} onChange={(v) => set("expiryDate", v)} error={errors.expiryDate} />
          </Lock>
        </View>
        <BankError text={(errors as Record<string, string | undefined>).authorityCode} />
        {documents("licence")}
        <DoctorFields value={form} onChange={(k, v) => set(k, v)} errors={errors} hint={t("doctorHint")} locked={(f) => !fieldOpen(f)} />
      </>
    ),
    representative: () => (
      <>
        {text("fullName", t("fullName"), { maxLength: 100 })}
        {text("designation", t("designation"), { maxLength: 80, hint: t("designationHint") })}
        <Lock open={fieldOpen("cnic")}>
          <BankField label={t("cnic")} placeholder="35202-1234567-1" value={form.cnic} onChangeText={(v) => set("cnic", formatCnicInput(v))} error={errors.cnic} keyboardType="number-pad" maxLength={15} />
        </Lock>
        <Lock open={fieldOpen("isOwner")}>
          <BankYesNo label={t("areYouOwner")} value={form.isOwner} onChange={(v) => set("isOwner", v)} error={errors.isOwner} />
        </Lock>
        {form.isOwner === false && <BankNote icon="form" text={t("authorizationNeeded")} />}
        {documents("representative")}
        {privacy}
      </>
    ),
    services: () => (
      <>
        <BloodServicesFields value={form} onChange={(k, v) => set(k, v as never)} errors={errors} options={work.bloodOptions} locked={(f) => !fieldOpen(f)} />
        <BankText size="section" style={{ marginTop: 8 }}>{t("openingHours")}</BankText>
        <BankHoursFields value={form} onChange={(k, v) => set(k, v as never)} errors={errors} wrap={(field, part) => <Lock open={fieldOpen(field)}>{part}</Lock>} />
      </>
    ),
    review: () => (
      <>
        <BankAnswers app={app} config={work.config} onEdit={{ steps, open: work.goTo }} onView={work.viewDocument} />
        <Pressable onPress={() => work.setDeclared((v) => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: work.declared }} accessibilityLabel={t("declaration")} style={[styles.agree, { flexDirection: row, backgroundColor: work.declared ? c.maroonTint : c.surface, borderColor: work.declared ? c.maroonInk : c.line }]}>
          <View style={[styles.box, { borderColor: work.declared ? c.maroon : c.field, backgroundColor: work.declared ? c.maroon : c.surface }]}>
            {work.declared && <LineIcon name="check" size={16} color="#FFFFFF" weight={2.6} />}
          </View>
          <BankText color={c.ink} style={{ flex: 1 }}>{t("declaration")}</BankText>
        </Pressable>
      </>
    ),
  };

  const review = step === "review";
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader title={t("applyTitle")} subtitle={saving ? t("saving") : saved} onBack={work.saveAndExit} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {/* A new step starts at its top. */}
        <ScrollView key={step} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: steps.length, now: stepIndex + 1 }} accessibilityLabel={t("stepOfTemplate", at)} style={{ flexDirection: row, gap: 5 }}>
            {steps.map((s, i) => <View key={s} style={[styles.bar, { backgroundColor: i <= stepIndex ? c.maroon : c.line }]} />)}
          </View>
          <View style={{ gap: 8 }}>
            <BankText size="page" style={{ fontSize: 21 }}>{t(BANK_STEP_TITLE[step]!)}</BankText>
            <BankText style={styles.lead}>{t(LEAD[step]!, step === "licence" ? { authority: work.authority?.code ?? "PBTA" } : undefined)}</BankText>
          </View>
          {correcting && <Corrections app={app} step={step} />}
          {review && app.missing.length > 0 && (
            <BankCard style={{ backgroundColor: c.amberTint, borderColor: c.amberTint }}>
              <BankText size="strong" color={c.amberInk}>{t("stillNeeded")}</BankText>
              {app.missing.map((m) => {
                const what = work.missingText(m);
                return (
                  <Pressable key={`${m.section}.${m.field}`} onPress={() => work.goTo(stepForItem(m, app.form))} accessibilityRole="button" accessibilityLabel={`${t("fix")}, ${what}`} style={({ pressed }) => [styles.missing, { flexDirection: row, opacity: pressed ? 0.6 : 1 }]}>
                    <BankText color={c.ink} style={{ flex: 1 }}>{what}</BankText>
                    <BankText size="link" color={c.maroonInk}>{t("fix")}</BankText>
                  </Pressable>
                );
              })}
            </BankCard>
          )}
          {body[step]?.()}
        </ScrollView>
        <BankFooter>
          <View style={{ flexDirection: row, gap: 12 }}>
            {stepIndex > 0 && <BankButton kind="plain" label={t("backLabel")} onPress={work.back} disabled={saving || work.submitting} />}
            {review ? (
              <BankButton kind="primary" label={correcting ? t("sendCorrections") : t("baSend")} onPress={work.submit} loading={work.submitting} disabled={!work.declared || !app.canSubmit} style={{ flex: 1 }} />
            ) : (
              <BankButton kind="primary" label={t("saveAndContinue")} onPress={work.next} loading={saving} style={{ flex: 1 }} />
            )}
          </View>
        </BankFooter>
      </KeyboardAvoidingView>
    </View>
  );
}

const LEAD: Partial<Record<WizardStep, OrgTextKey>> = {
  organization: "baOrganizationLead",
  branch: "baBranchLead",
  licence: "baLicenceLead",
  representative: "baRepresentativeLead",
  services: "baServicesLead",
  review: "baReviewLead",
};

/** What the reviewer sent back for this step; all of it before sending again. */
function Corrections({ app, step }: { app: OrganizationApplication; step: WizardStep }) {
  const { c } = useBankLook();
  const { t } = useOrgText();
  const items = (app.review?.corrections ?? []).filter((x) => step === "review" || stepForItem(x, app.form) === step);
  const message = step === "review" || step === correctionSteps(app.editableItems, app.form)[0] ? app.review?.correctionMessage : "";
  if (!items.length && !message) return null;
  return (
    <BankCard style={{ backgroundColor: c.amberTint, borderColor: c.amberTint, gap: 8 }}>
      <BankText size="strong" color={c.amberInk}>{t("correctionsBanner")}</BankText>
      {message ? <BankText color={c.ink}>{message}</BankText> : null}
      {items.map((x, i) => {
        const key = correctionLabelKey(x);
        return (
          <BankText key={`${x.section}.${x.field}.${i}`} color={c.ink}>
            <BankText size="link">{key ? t(key as OrgTextKey) : x.field}: </BankText>
            {x.reason}
          </BankText>
        );
      })}
    </BankCard>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 20 },
  bar: { flex: 1, height: 6, borderRadius: 3 },
  lead: { fontFamily: F.sansMed, fontSize: 15, lineHeight: 21 },
  agree: { alignItems: "flex-start", gap: 12, borderWidth: 1, borderRadius: 14, padding: 14 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  missing: { minHeight: 44, alignItems: "center", gap: 12 },
});
