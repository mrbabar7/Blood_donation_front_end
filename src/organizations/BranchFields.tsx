// Branch details form shared by the new-branch request and the branch editor (F5).
// `verified` adds the fields the platform team checks (province, city, address, map pin).
import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { FormField, Toggle } from "../components/DesignKit";
import { useDesign } from "../theme/redesign";
import { textStyle } from "../theme/typography";
import { useOrgText } from "../i18n/organizationTranslations";
import OrgLocationFields from "./OrgLocationFields";
import type { BranchForm } from "./workspace";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const DAY_KEY = { Mon: "dayMon", Tue: "dayTue", Wed: "dayWed", Thu: "dayThu", Fri: "dayFri", Sat: "daySat", Sun: "daySun" } as const;

export default function BranchFields({
  form,
  onChange,
  errors,
  verified,
  provinces = ["Punjab"],
}: {
  form: BranchForm;
  onChange: (next: BranchForm) => void;
  errors: Record<string, string>;
  verified: boolean;
  provinces?: string[];
}) {
  const d = useDesign();
  const { t, isRTL } = useOrgText();
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  const set = <K extends keyof BranchForm>(k: K, v: BranchForm[K]) => onChange({ ...form, [k]: v });
  const err = (k: string) => (errors[k] === "invalidTime" ? t("invalidTime") : errors[k]);
  const Gap = () => <View style={{ height: 12 }} />;
  const Err = ({ k }: { k: string }) => (err(k) ? <Text style={[styles.hint, { color: d.red, textAlign: align }]}>{err(k)}</Text> : null);

  return (
    <View>
      <FormField label={t("branchName")} value={form.name} onChangeText={(v) => set("name", v)} error={err("name")} maxLength={120} />
      <Gap />
      <FormField label={t("branchPhone")} value={form.phone} onChangeText={(v) => set("phone", v)} error={err("phone")} keyboardType="phone-pad" maxLength={20} />
      {verified && (
        <>
          <Gap />
          <OrgLocationFields value={form} onChange={(place) => onChange({ ...form, ...place })} errors={errors} provinces={provinces} />
        </>
      )}
      <Gap />
      <View style={[styles.toggleRow, { flexDirection: rowDir }]}>
        <Text style={[styles.label, { color: d.ink, flex: 1, textAlign: align, marginBottom: 0 }]}>{t("open24h")}</Text>
        <Toggle value={form.open24h} onChange={(v) => set("open24h", v)} />
      </View>
      {!form.open24h && (
        <>
          <View style={{ flexDirection: rowDir, gap: 12, marginTop: 12 }}>
            <View style={{ flex: 1 }}>
              <FormField label={t("opensAt")} placeholder="09:00" value={form.opensAt} onChangeText={(v) => set("opensAt", v)} error={err("openMinutes")} keyboardType="numbers-and-punctuation" maxLength={5} />
            </View>
            <View style={{ flex: 1 }}>
              <FormField label={t("closesAt")} placeholder="21:00" value={form.closesAt} onChangeText={(v) => set("closesAt", v)} error={err("closeMinutes")} keyboardType="numbers-and-punctuation" maxLength={5} />
            </View>
          </View>
          <Text style={[styles.hint, { color: d.muted, textAlign: align }]}>{t("timeHint")}</Text>
        </>
      )}
      <Gap />
      <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("openingDays")}</Text>
      <View style={[styles.days, { flexDirection: rowDir }]}>
        {DAYS.map((day) => {
          const on = form.operatingDays.includes(day);
          return (
            <Pressable
              key={day}
              onPress={() => set("operatingDays", on ? form.operatingDays.filter((x) => x !== day) : DAYS.filter((x) => x === day || form.operatingDays.includes(x)))}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              style={[styles.day, { borderColor: on ? d.teal : d.border, backgroundColor: on ? d.tealTint : d.surface }]}
            >
              <Text style={[styles.dayText, { color: on ? d.teal : d.text2 }]}>{t(DAY_KEY[day])}</Text>
            </Pressable>
          );
        })}
      </View>
      <Err k="operatingDays" />
    </View>
  );
}

const styles = StyleSheet.create({
  label: { ...textStyle("label", "semibold"), marginBottom: 6 },
  hint: { ...textStyle("bodySmall"), marginTop: 4 },
  toggleRow: { alignItems: "center" },
  days: { flexWrap: "wrap", gap: 8 },
  day: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7 },
  dayText: { ...textStyle("bodySmall", "semibold") },
});
