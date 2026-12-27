// Everything a blood bank answered in its registration, one card for each step.
import React from "react";
import { Pressable, View } from "react-native";
import { useOrgText, type OrgTextKey } from "../i18n/organizationTranslations";
import type { OrganizationApplication, OrganizationConfig } from "../api/organizations";
import { BankCard, BankText, useBankLook } from "./BankKit";
import { useFullDay } from "./BankFormParts";
import { useOptionNames } from "./BloodBankFields";
import { DOC_TEXT } from "./useApplicationForm";
import { DAY_TEXT, documentsOnStep, formatClock, type Day, type WizardStep } from "./wizard";

export const BANK_STEP_TITLE: Partial<Record<WizardStep, OrgTextKey>> = {
  organization: "baOrganization",
  branch: "stepBranch",
  licence: "baLicence",
  representative: "baRepresentative",
  services: "stepServices",
  review: "baReview",
};

export default function BankAnswers({ app, config, onEdit, onView }: {
  app: OrganizationApplication;
  config: OrganizationConfig | null;
  /** The steps that can still change get an Edit link. */
  onEdit?: { steps: WizardStep[]; open: (step: WizardStep) => void };
  onView: (documentId: string) => void;
}) {
  const { c, row, isRTL } = useBankLook();
  const { t } = useOrgText();
  const names = useOptionNames();
  const fullDay = useFullDay();
  const options = config?.bloodBank ?? null;
  const o = app.organization ?? {};
  const b = app.branch ?? {};
  const l = app.licence ?? {};
  const r = app.representative ?? {};
  const s = app.services ?? {};

  const link = (label: string, onPress: () => void, spoken: string) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={spoken} hitSlop={12} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      <BankText size="link" color={c.maroonInk}>{label}</BankText>
    </Pressable>
  );
  const line = (key: OrgTextKey, value?: string | null) => (
    <View key={key} style={{ gap: 1 }}>
      <BankText size="small" color={c.muted}>{t(key)}</BankText>
      <BankText color={value ? c.ink : c.muted} style={{ fontSize: 15 }}>{value || t("notProvided")}</BankText>
    </View>
  );
  const optional = (key: OrgTextKey, value?: string | null) => (value ? line(key, value) : null);
  const documents = (step: WizardStep) =>
    documentsOnStep(step, app.form, r.isOwner).map((kind) => {
      const doc = app.documents.find((x) => x.kind === kind);
      const title = t(DOC_TEXT[kind].title);
      return (
        <View key={kind} style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1, gap: 1 }}>
            <BankText size="small" color={c.muted}>{title}</BankText>
            <BankText color={doc ? c.openInk : c.muted} style={{ fontSize: 15 }}>{t(doc ? "docSent" : "notProvided")}</BankText>
          </View>
          {!!doc && link(t("viewLabel"), () => onView(doc.id), `${t("viewLabel")}, ${title}`)}
        </View>
      );
    });
  const card = (step: WizardStep, children: React.ReactNode) => {
    const title = t(BANK_STEP_TITLE[step]!);
    return (
      <BankCard key={step}>
        <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
          <BankText size="card" accessibilityRole="header" style={{ flex: 1 }}>{title}</BankText>
          {onEdit?.steps.includes(step) && link(t("edit"), () => onEdit.open(step), `${t("edit")}, ${title}`)}
        </View>
        {children}
        {documents(step)}
      </BankCard>
    );
  };
  const comma = isRTL ? "، " : ", ";
  const hours = b.open24h ? t("hours24") : b.openMinutes != null && b.closeMinutes != null ? t("hoursFromTo", { from: formatClock(b.openMinutes), to: formatClock(b.closeMinutes) }) : "";

  return (
    <>
      {card("organization", <>
        {line("legalName", o.legalName)}
        {optional("tradingName", o.tradingName)}
        {line("legalForm", config?.legalForms.find((f) => f.key === o.legalForm)?.label ?? o.legalForm)}
        {line("registrationNumber", o.registrationNumber)}
        {line("registrationAuthority", o.registrationAuthority)}
      </>)}
      {card("branch", <>
        {line("branchName", b.name)}
        {line("branchPhone", b.phone)}
        {line("address", [b.fullAddress, b.city, b.province].filter(Boolean).join(comma))}
        {line("mapPin", b.location ? t("pinSet") : "")}
      </>)}
      {card("licence", <>
        {optional("licenceKind", l.kind ? names.licenceKind(l.kind, options) : "")}
        {line("licenceNumber", l.number)}
        {line("issuedOn", fullDay(l.issueDate))}
        {line("expiresOn", fullDay(l.expiryDate))}
        {line("responsibleDoctor", app.doctor?.fullName)}
        {line("pmdcNumber", app.doctor?.pmdcNumber)}
      </>)}
      {card("representative", <>
        {line("fullName", r.fullName)}
        {line("designation", r.designation)}
        {line("cnic", r.cnic)}
        {line("areYouOwner", r.isOwner === true ? t("ownerYes") : r.isOwner === false ? t("ownerNo") : "")}
      </>)}
      {card("services", <>
        {line("bloodComponents", (s.components ?? []).map((k) => names.component(k, options)).join(comma))}
        {optional("bloodFacilities", (s.facilities ?? []).map((k) => names.facility(k, options)).join(comma))}
        {optional("hospitalBased", s.hospitalBased === true ? s.parentHospital || t("yes") : s.hospitalBased === false ? t("no") : "")}
        {optional("secondPhone", s.secondPhone)}
        {optional("publicEmail", s.email)}
        {optional("website", s.website)}
        {line("openingDays", (b.operatingDays ?? []).map((x) => t(DAY_TEXT[x as Day])).join(comma))}
        {line("openingHours", hours)}
      </>)}
    </>
  );
}
