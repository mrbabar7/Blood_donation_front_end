// Branch details form shared by the new-branch request and the branch editor (F5).
// `verified` adds the fields the platform team checks (province, city, address, map pin).
import React, { useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import * as Location from "expo-location";
import { FormField, SmallButton, Toggle } from "../components/DesignKit";
import Dropdown from "../components/Dropdown";
import Icon from "../components/Icon";
import { useDesign } from "../theme/redesign";
import { textStyle } from "../theme/typography";
import { useAlert } from "../context/AlertContext";
import { useOrgText } from "../i18n/organizationTranslations";
import { pakistanLocations } from "../data/pakistanLocations";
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
  const alert = useAlert();
  const [locating, setLocating] = useState(false);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  const set = <K extends keyof BranchForm>(k: K, v: BranchForm[K]) => onChange({ ...form, [k]: v });
  const err = (k: string) => (errors[k] === "invalidTime" ? t("invalidTime") : errors[k]);
  const Gap = () => <View style={{ height: 12 }} />;
  const Err = ({ k }: { k: string }) => (err(k) ? <Text style={[styles.hint, { color: d.red, textAlign: align }]}>{err(k)}</Text> : null);

  const pin = async () => {
    if (locating) return;
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") {
        alert(t("mapPin"), t("locationDenied"));
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      set("location", { latitude: Number(pos.coords.latitude.toFixed(6)), longitude: Number(pos.coords.longitude.toFixed(6)) });
    } catch {
      alert(t("mapPin"), t("locationFailed"));
    } finally {
      setLocating(false);
    }
  };

  return (
    <View>
      <FormField label={t("branchName")} value={form.name} onChangeText={(v) => set("name", v)} error={err("name")} maxLength={120} />
      <Gap />
      <FormField label={t("branchPhone")} value={form.phone} onChangeText={(v) => set("phone", v)} error={err("phone")} keyboardType="phone-pad" maxLength={20} />
      {verified && (
        <>
          <Gap />
          <Dropdown label={t("province")} value={form.province || null} options={provinces} onSelect={(v: string) => onChange({ ...form, province: v, city: v === form.province ? form.city : "" })} />
          <Err k="province" />
          <Gap />
          <Dropdown
            label={t("city")}
            placeholder={t("chooseCity")}
            value={form.city || null}
            options={pakistanLocations[form.province] ?? []}
            onSelect={(v: string) => set("city", v)}
            disabled={!form.province}
            searchable
          />
          <Err k="city" />
          <Gap />
          <FormField label={t("address")} value={form.fullAddress} onChangeText={(v) => set("fullAddress", v)} error={err("fullAddress")} maxLength={300} />
          <Gap />
          <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("mapPin")}</Text>
          <Text style={[styles.hint, { color: d.text2, textAlign: align }]}>{t("pinHint")}</Text>
          {form.location && (
            <View style={[styles.pinRow, { flexDirection: rowDir }]}>
              <Icon symbol="locationOn" size={18} tone="active" />
              <Text style={[styles.hint, { color: d.ink, marginTop: 0 }, isRTL ? { marginRight: 6 } : { marginLeft: 6 }]}>
                {t("pinSetTemplate", { lat: form.location.latitude, lng: form.location.longitude })}
              </Text>
            </View>
          )}
          <SmallButton label={t("useCurrentLocation")} icon="locationOn" onPress={pin} loading={locating} style={{ marginTop: 10, alignSelf: isRTL ? "flex-end" : "flex-start" }} />
          <Err k="location" />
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
  pinRow: { alignItems: "center", marginTop: 8 },
  toggleRow: { alignItems: "center" },
  days: { flexWrap: "wrap", gap: 8 },
  day: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7 },
  dayText: { ...textStyle("bodySmall", "semibold") },
});
