import React from "react";
import { View } from "react-native";
import AppText from "../components/AppText";
import BloodGroupPicker from "../components/BloodGroupPicker";
import DonorTypePicker from "../components/DonorTypePicker";
import Dropdown from "../components/Dropdown";
import { Card, FormField, LargeButton } from "../components/DesignKit";
import LocationFields from "../components/location/LocationFields";
import { useLanguage } from "../context/LanguageContext";
import { useDonorTypeText } from "../i18n/donorTypeStrings";
import { useDesign } from "../theme/redesign";
import { GENDERS, phoneFrom, phonePrefix, phoneTyped } from "./registrationRules";
import type { DonorRegistration } from "./useDonorRegistration";

const CARD = { padding: 17, borderRadius: 20 };

export default function DonorRegistrationForm({ form, onCancel }: { form: DonorRegistration; onCancel: () => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  const donorText = useDonorTypeText();
  const { answers, set, place } = form;
  const genderName: Record<string, string> = { Male: t("maleLabel"), Female: t("femaleLabel"), Other: t("otherLabel") };
  const heading = (text: string) => <AppText variant="button" accessibilityRole="header" style={{ color: d.ink, textAlign: align, marginBottom: 12 }}>{text}</AppText>;
  return (
    <View testID="donor-form" style={{ marginTop: 24, gap: 14 }}>
      <AppText variant="h4" accessibilityRole="header" style={{ color: d.ink, textAlign: align, marginHorizontal: 4, marginBottom: -4 }}>{t("becomeDonorTitle")}</AppText>
      <Card style={CARD}>
        {heading(t("regAboutYou"))}
        <FormField label={t("fullNameLabel")} value={answers.fullName} onChangeText={(fullName) => set({ fullName })} />
        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 9, marginTop: 12 }}>
          <View style={{ flex: 1 }}>
            <FormField label={t("ageLabel")} value={answers.age} onChangeText={(v) => set({ age: v.replace(/\D/g, "") })} keyboardType="number-pad" maxLength={2} />
            <AppText variant="bodySmall" style={{ color: d.muted, marginTop: 5, textAlign: align }}>{t("regAgeHint")}</AppText>
          </View>
          <View style={{ flex: 1 }}>
            <Dropdown label={t("genderLabel")} value={answers.gender || null} options={GENDERS} optionLabel={(g) => genderName[g] ?? g} onSelect={(gender) => set({ gender })} />
          </View>
        </View>
        <AppText variant="label" weight="semibold" style={{ color: d.ink, marginTop: 14, marginBottom: 8, textAlign: align }}>{t("bloodGroupLabel2")}</AppText>
        <BloodGroupPicker value={answers.bloodType || null} onChange={(bloodType) => set({ bloodType })} />
        <View style={{ marginTop: 14 }}>
          <FormField label={t("mobileNumberLabel")} prefix={phonePrefix(answers.mobileNumber)} value={phoneTyped(answers.mobileNumber)} onChangeText={(v) => set({ mobileNumber: phoneFrom(v) })} keyboardType="phone-pad" placeholder="300 1234567" />
        </View>
      </Card>
      <Card style={CARD}>
        {heading(t("regWhereDonate"))}
        <LocationFields form={place} errors={form.placeProblems} title={null} />
      </Card>
      <Card style={CARD}>
        {heading(donorText("donorTypeQuestion"))}
        <DonorTypePicker value={form.donorKind} onChange={form.setDonorKind} />
      </Card>
      <LargeButton label={t("regSaveJoin")} onPress={form.save} loading={form.saving} disabled={place.busy} height={54} />
      <LargeButton label={t("notNow")} variant="outline" onPress={onCancel} disabled={form.saving} />
    </View>
  );
}
