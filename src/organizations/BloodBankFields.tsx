// Fields only a blood bank fills in: what it supplies, what the branch has, how to reach it,
// the kind of licence and the responsible doctor. Shared by the registration, the new-branch
// request and the licence renewal. `locked` names the inputs that can't change right now.
import React from "react";
import { View } from "react-native";
import { useOrgText, type OrgTextKey } from "../i18n/organizationTranslations";
import type { BloodBankOptions, Option } from "../api/organizations";
import { BankText } from "./BankKit";
import { BankChoice, BankError, BankField, FieldName } from "./BankParts";
import { BankChoices, BankYesNo } from "./BankFormParts";
import type { BloodServicesForm, DoctorForm } from "./registration";

export const COMPONENT_TEXT: Record<string, OrgTextKey> = {
  whole_blood: "componentWholeBlood",
  red_cells: "componentRedCells",
  platelets: "componentPlatelets",
  plasma: "componentPlasma",
  cryo: "componentCryo",
};
export const FACILITY_TEXT: Record<string, OrgTextKey> = {
  donation_on_site: "facilityDonation",
  platelet_donation: "facilityPlateletDonation",
  waiting_area: "facilityWaitingArea",
  women_area: "facilityWomenArea",
  wheelchair_access: "facilityWheelchair",
  parking: "facilityParking",
};
export const LICENCE_KIND_TEXT: Record<string, OrgTextKey> = { regular: "licenceKindRegular", provisional: "licenceKindProvisional" };

const optionsFrom = (text: Record<string, OrgTextKey>): Option[] => Object.keys(text).map((key) => ({ key, label: "" }));

/** The names of the chosen keys, in the app's language; the server's own name for a newer one. */
export function useOptionNames() {
  const { t } = useOrgText();
  const name = (text: Record<string, OrgTextKey>, key: string, options?: Option[]) =>
    text[key] ? t(text[key]) : options?.find((o) => o.key === key)?.label || key;
  return {
    component: (key: string, options?: BloodBankOptions | null) => name(COMPONENT_TEXT, key, options?.components),
    facility: (key: string, options?: BloodBankOptions | null) => name(FACILITY_TEXT, key, options?.facilities),
    licenceKind: (key: string, options?: BloodBankOptions | null) => name(LICENCE_KIND_TEXT, key, options?.licenceKinds),
  };
}

/** Dims and blocks what can't change right now. */
export function Lock({ open, style, children }: { open: boolean; style?: object; children: React.ReactNode }) {
  if (open) return style ? <View style={style}>{children}</View> : <>{children}</>;
  return (
    <View pointerEvents="none" accessibilityState={{ disabled: true }} style={[{ opacity: 0.45 }, style]}>
      {children}
    </View>
  );
}

type Shared<F> = {
  onChange: <K extends keyof F>(key: K, value: F[K]) => void;
  errors: Partial<Record<string, string>>;
  /** The person has finished typing in a field. */
  onLeave?: (field: keyof F) => void;
  locked?: (field: keyof F) => boolean;
};

const keysOf = (options: Option[] | undefined, text: Record<string, OrgTextKey>) => (options ?? optionsFrom(text)).map((o) => o.key);

export function BloodServicesFields({ value, onChange, onLeave, errors, options, locked = () => false }: Shared<BloodServicesForm> & {
  value: BloodServicesForm;
  options?: BloodBankOptions | null;
}) {
  const { t } = useOrgText();
  const names = useOptionNames();
  const optional = (key: OrgTextKey) => `${t(key)} (${t("optional")})`;
  return (
    <View style={{ gap: 16 }}>
      <Lock open={!locked("components")}>
        <View style={{ gap: 6 }}>
          <FieldName text={t("bloodComponents")} />
          <BankChoices options={keysOf(options?.components, COMPONENT_TEXT)} chosen={value.components} onChange={(v) => onChange("components", v)} name={(k) => names.component(k, options)} />
          <BankError text={errors.components} />
          <BankText size="small">{t("bloodComponentsHint")}</BankText>
        </View>
      </Lock>
      <Lock open={!locked("facilities")}>
        <View style={{ gap: 6 }}>
          <FieldName text={optional("bloodFacilities")} />
          <BankChoices options={keysOf(options?.facilities, FACILITY_TEXT)} chosen={value.facilities} onChange={(v) => onChange("facilities", v)} name={(k) => names.facility(k, options)} />
          <BankError text={errors.facilities} />
        </View>
      </Lock>
      <Lock open={!locked("hospitalBased")}>
        <View style={{ gap: 16 }}>
          <BankYesNo label={optional("hospitalBased")} value={value.hospitalBased} onChange={(v) => onChange("hospitalBased", v)} error={errors.hospitalBased} />
          {value.hospitalBased === true && <BankField label={t("parentHospital")} value={value.parentHospital} onChangeText={(v) => onChange("parentHospital", v)} onBlur={() => onLeave?.("parentHospital")} error={errors.parentHospital} maxLength={150} />}
        </View>
      </Lock>
      <View style={{ gap: 4, marginTop: 8 }}>
        <BankText size="section">{t("contactSection")}</BankText>
        <BankText>{t("contactHint")}</BankText>
      </View>
      <Lock open={!locked("secondPhone")}>
        <BankField label={optional("secondPhone")} value={value.secondPhone} onChangeText={(v) => onChange("secondPhone", v)} onBlur={() => onLeave?.("secondPhone")} error={errors.secondPhone} keyboardType="phone-pad" maxLength={20} />
      </Lock>
      <Lock open={!locked("email")}>
        <BankField label={optional("publicEmail")} value={value.email} onChangeText={(v) => onChange("email", v)} onBlur={() => onLeave?.("email")} error={errors.email} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} maxLength={120} />
      </Lock>
      <Lock open={!locked("website")}>
        <BankField label={optional("website")} placeholder="www.example.pk" value={value.website} onChangeText={(v) => onChange("website", v)} onBlur={() => onLeave?.("website")} error={errors.website} keyboardType="url" autoCapitalize="none" autoCorrect={false} maxLength={200} />
      </Lock>
    </View>
  );
}

/** Full or provisional. Tapping the chosen one again clears it. */
export function LicenceKindField({ value, onChange, error, options, open = true }: {
  value: string;
  onChange: (v: string) => void;
  error?: string;
  options?: BloodBankOptions | null;
  open?: boolean;
}) {
  const names = useOptionNames();
  return (
    <Lock open={open}>
      <BankChoice options={keysOf(options?.licenceKinds, LICENCE_KIND_TEXT).map((id) => ({ id, label: names.licenceKind(id, options) }))} value={value} onSelect={(v) => onChange(v === value ? "" : v)} error={error} />
    </Lock>
  );
}

export function DoctorFields({ value, onChange, onLeave, errors, hint, locked = () => false }: Shared<DoctorForm> & { value: DoctorForm; hint: string }) {
  const { t } = useOrgText();
  return (
    <View style={{ gap: 16 }}>
      <Lock open={!locked("doctorName")}>
        <BankField label={t("responsibleDoctor")} value={value.doctorName} onChangeText={(v) => onChange("doctorName", v)} onBlur={() => onLeave?.("doctorName")} error={errors.doctorName} maxLength={100} />
      </Lock>
      <Lock open={!locked("pmdcNumber")}>
        <BankField label={t("pmdcNumber")} hint={hint} value={value.pmdcNumber} onChangeText={(v) => onChange("pmdcNumber", v)} onBlur={() => onLeave?.("pmdcNumber")} error={errors.pmdcNumber} autoCapitalize="characters" maxLength={30} />
      </Lock>
    </View>
  );
}
