// The details of a blood bank's branch, for a new one and for changing one. `verified` adds
// where it is, which our team checks and which can't change afterwards.
import React from "react";
import { View } from "react-native";
import { useOrgText } from "../i18n/organizationTranslations";
import { InBloodBank } from "../theme/redesign";
import { BankText } from "./BankKit";
import { BankField } from "./BankParts";
import { BankHoursFields } from "./BankFormParts";
import OrgLocationFields from "./OrgLocationFields";
import type { Day } from "./wizard";
import type { BranchForm } from "./workspace";

export default function BankBranchFields({ form, onChange, errors, verified = false }: { form: BranchForm; onChange: (next: BranchForm) => void; errors: Record<string, string>; verified?: boolean }) {
  const { t } = useOrgText();
  return (
    <View style={{ gap: 16 }}>
      <BankField label={t("branchName")} value={form.name} onChangeText={(name) => onChange({ ...form, name })} error={errors.name} maxLength={120} />
      <BankField label={t("branchPhone")} value={form.phone} onChangeText={(phone) => onChange({ ...form, phone })} error={errors.phone} keyboardType="phone-pad" maxLength={20} />
      {verified && (
        <InBloodBank>
          <OrgLocationFields value={form} onChange={(place) => onChange({ ...form, ...place })} errors={errors} provinces={["Punjab"]} />
        </InBloodBank>
      )}
      <BankText size="section" style={{ marginTop: 8 }}>{t("openingHours")}</BankText>
      <BankHoursFields value={{ ...form, operatingDays: form.operatingDays as Day[] }} onChange={(key, v) => onChange({ ...form, [key]: v })} errors={{ opensAt: errors.openMinutes, closesAt: errors.closeMinutes, operatingDays: errors.operatingDays }} />
    </View>
  );
}
