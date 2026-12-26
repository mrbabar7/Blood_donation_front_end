// Fields only a blood bank fills in: what it supplies, what the branch has, how to reach it,
// the kind of licence and the responsible doctor. Shared by the registration, the new-branch
// request and the licence renewal. `locked` names the inputs that can't change right now.
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { FormField, SectionLabel, SmallButton } from "../components/DesignKit";
import Icon from "../components/Icon";
import { useDesign } from "../theme/redesign";
import { textStyle } from "../theme/typography";
import { useOrgText, type OrgTextKey } from "../i18n/organizationTranslations";
import type { BloodBankOptions, Option } from "../api/organizations";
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

function FieldText({ text, error }: { text?: string; error?: boolean }) {
  const d = useDesign();
  const { isRTL } = useOrgText();
  if (!text) return null;
  return <Text style={[styles.hint, { color: error ? d.red : d.text2, textAlign: isRTL ? "right" : "left" }]}>{text}</Text>;
}

/** Any number of choices, each a button that shows whether it is on. */
function Choices({ options, chosen, onChange, name }: {
  options: Option[];
  chosen: string[];
  onChange: (next: string[]) => void;
  name: (key: string) => string;
}) {
  const d = useDesign();
  const { isRTL } = useOrgText();
  return (
    <View style={[styles.choices, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
      {options.map(({ key }) => {
        const on = chosen.includes(key);
        return (
          <Pressable
            key={key}
            onPress={() => onChange(on ? chosen.filter((x) => x !== key) : options.map((o) => o.key).filter((x) => x === key || chosen.includes(x)))}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={name(key)}
            style={({ pressed }) => [
              styles.choice,
              {
                flexDirection: isRTL ? "row-reverse" : "row",
                borderColor: on ? d.garnetInk : d.border,
                backgroundColor: on ? d.garnetTint : d.surface,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Icon symbol={on ? "check" : "add"} size={16} color={on ? d.garnetInk : d.muted} />
            <Text style={[styles.choiceText, { color: on ? d.garnetInk : d.text2 }]}>{name(key)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function YesNo({ value, onChange }: { value: boolean | null; onChange: (v: boolean | null) => void }) {
  const { t, isRTL } = useOrgText();
  return (
    <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 10, marginTop: 8 }}>
      <SmallButton label={t("yes")} variant={value === true ? "primary" : "outline"} onPress={() => onChange(true)} flex />
      <SmallButton label={t("no")} variant={value === false ? "primary" : "outline"} onPress={() => onChange(false)} flex />
    </View>
  );
}

type Shared<F> = {
  onChange: <K extends keyof F>(key: K, value: F[K]) => void;
  errors: Partial<Record<string, string>>;
  locked?: (field: keyof F) => boolean;
};

export function BloodServicesFields({ value, onChange, errors, options, locked = () => false }: Shared<BloodServicesForm> & {
  value: BloodServicesForm;
  options?: BloodBankOptions | null;
}) {
  const d = useDesign();
  const { t, isRTL } = useOrgText();
  const names = useOptionNames();
  const align = isRTL ? "right" : "left";
  const optional = (key: OrgTextKey) => `${t(key)} (${t("optional")})`;
  const label = (text: string) => <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{text}</Text>;
  return (
    <View>
      <Lock open={!locked("components")}>
        {label(t("bloodComponents"))}
        <FieldText text={t("bloodComponentsHint")} />
        <Choices options={options?.components ?? optionsFrom(COMPONENT_TEXT)} chosen={value.components} onChange={(v) => onChange("components", v)} name={(k) => names.component(k, options)} />
      </Lock>
      <FieldText text={errors.components} error />
      <Gap />
      <Lock open={!locked("facilities")}>
        {label(optional("bloodFacilities"))}
        <Choices options={options?.facilities ?? optionsFrom(FACILITY_TEXT)} chosen={value.facilities} onChange={(v) => onChange("facilities", v)} name={(k) => names.facility(k, options)} />
      </Lock>
      <FieldText text={errors.facilities} error />
      <Gap />
      <Lock open={!locked("hospitalBased")}>
        {label(optional("hospitalBased"))}
        <YesNo value={value.hospitalBased} onChange={(v) => onChange("hospitalBased", v)} />
        <FieldText text={errors.hospitalBased} error />
        {value.hospitalBased === true && (
          <View style={{ marginTop: 12 }}>
            <FormField label={t("parentHospital")} value={value.parentHospital} onChangeText={(v) => onChange("parentHospital", v)} error={errors.parentHospital} maxLength={150} />
          </View>
        )}
      </Lock>
      <SectionLabel style={{ marginTop: 24, marginBottom: 6 }}>{t("contactSection")}</SectionLabel>
      <FieldText text={t("contactHint")} />
      <Gap />
      <Lock open={!locked("secondPhone")}>
        <FormField label={optional("secondPhone")} value={value.secondPhone} onChangeText={(v) => onChange("secondPhone", v)} error={errors.secondPhone} keyboardType="phone-pad" maxLength={20} />
      </Lock>
      <Gap />
      <Lock open={!locked("email")}>
        <FormField label={optional("publicEmail")} value={value.email} onChangeText={(v) => onChange("email", v)} error={errors.email} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} maxLength={120} />
      </Lock>
      <Gap />
      <Lock open={!locked("website")}>
        <FormField label={optional("website")} placeholder="www.example.pk" value={value.website} onChangeText={(v) => onChange("website", v)} error={errors.website} keyboardType="url" autoCapitalize="none" autoCorrect={false} maxLength={200} />
      </Lock>
    </View>
  );
}

export function LicenceKindField({ value, onChange, error, options, open = true }: {
  value: string;
  onChange: (v: string) => void;
  error?: string;
  options?: BloodBankOptions | null;
  open?: boolean;
}) {
  const d = useDesign();
  const { t, isRTL } = useOrgText();
  const names = useOptionNames();
  return (
    <Lock open={open}>
      <Text style={[styles.label, { color: d.ink, textAlign: isRTL ? "right" : "left" }]}>{`${t("licenceKind")} (${t("optional")})`}</Text>
      <FieldText text={t("licenceKindHint")} />
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 10, marginTop: 8 }}>
        {(options?.licenceKinds ?? optionsFrom(LICENCE_KIND_TEXT)).map(({ key }) => (
          // Pressing the chosen one again clears it.
          <SmallButton key={key} label={names.licenceKind(key, options)} variant={value === key ? "primary" : "outline"} onPress={() => onChange(value === key ? "" : key)} flex />
        ))}
      </View>
      <FieldText text={error} error />
    </Lock>
  );
}

export function DoctorFields({ value, onChange, errors, hint, locked = () => false }: Shared<DoctorForm> & { value: DoctorForm; hint: string }) {
  const { t } = useOrgText();
  return (
    <View>
      <FieldText text={hint} />
      <Gap />
      <Lock open={!locked("doctorName")}>
        <FormField label={`${t("doctorName")} (${t("optional")})`} value={value.doctorName} onChangeText={(v) => onChange("doctorName", v)} error={errors.doctorName} maxLength={100} />
      </Lock>
      <Gap />
      <Lock open={!locked("pmdcNumber")}>
        <FormField label={`${t("pmdcNumber")} (${t("optional")})`} value={value.pmdcNumber} onChangeText={(v) => onChange("pmdcNumber", v)} error={errors.pmdcNumber} autoCapitalize="characters" maxLength={30} />
      </Lock>
    </View>
  );
}

const Gap = () => <View style={{ height: 14 }} />;

/** A blood bank's name and licence, laid out like the label on a blood bag. */
export function BankLabel({ name, city, licenceNumber, expiry, children }: {
  name: string;
  city?: string;
  licenceNumber?: string;
  expiry?: string;
  children?: React.ReactNode;
}) {
  const d = useDesign();
  const { t, isRTL } = useOrgText();
  const align = isRTL ? "right" : "left";
  const cell = (label: string, value?: string) => (
    <View style={{ flex: 1 }}>
      <Text style={[styles.cellLabel, { color: d.text2, textAlign: align }]}>{label}</Text>
      <Text style={[styles.cellValue, { color: value ? d.ink : d.muted, textAlign: align }]}>{value || t("notProvided")}</Text>
    </View>
  );
  return (
    <View style={[styles.bag, { borderColor: d.garnetInk, backgroundColor: d.surface }]}>
      <View style={[styles.bagTop, { backgroundColor: d.garnet, flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <Icon symbol="bloodtype" size="medium" color="#FFFFFF" />
        <View style={{ flex: 1 }}>
          <Text style={[styles.bagType, { textAlign: align }]}>{t("orgTypeBloodBank")}{city ? ` · ${city}` : ""}</Text>
          <Text style={[styles.bagName, { textAlign: align }]}>{name}</Text>
        </View>
      </View>
      <View style={[styles.bagRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
        {cell(t("licenceNumber"), licenceNumber)}
        {cell(t("validUntil"), expiry)}
      </View>
      {children ? <View style={[styles.bagBody, { borderTopColor: d.divider }]}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { ...textStyle("label", "semibold") },
  hint: { ...textStyle("bodySmall"), marginTop: 4 },
  choices: { flexWrap: "wrap", gap: 8, marginTop: 10 },
  choice: { alignItems: "center", gap: 6, minHeight: 44, borderWidth: 1, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 8 },
  choiceText: { ...textStyle("label", "semibold"), flexShrink: 1 },
  bag: { borderWidth: 1, borderRadius: 20, overflow: "hidden", marginBottom: 12 },
  bagTop: { alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  bagType: { ...textStyle("bodySmall", "semibold"), color: "#FBE3EA" },
  bagName: { ...textStyle("h3"), color: "#FFFFFF" },
  bagRow: { gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  bagBody: { borderTopWidth: 1, paddingHorizontal: 16, paddingVertical: 14 },
  cellLabel: { ...textStyle("bodySmall") },
  cellValue: { ...textStyle("body", "semibold"), marginTop: 2 },
});
