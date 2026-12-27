import React, { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../src/components/RequireAuth";
import { Card, DetailHeader, FormField, LargeButton } from "../../src/components/DesignKit";
import UnitCounter from "../../src/components/UnitCounter";
import { useDesign } from "../../src/theme/redesign";
import { textStyle } from "../../src/theme/typography";
import { useAlert } from "../../src/context/AlertContext";
import { useAuth } from "../../src/context/AuthContext";
import { bloodRequestApi } from "../../src/api/bloodRequests";
import { newIdempotencyKey } from "../../src/api/requests";
import { errorCode, errorMessage, fieldErrors } from "../../src/organizations/wizard";
import { pktToday } from "../../src/organizations/workspace";
import { MAX_REQUEST_UNITS, NOT_SURE, askPayload, type AskForm } from "../../src/organizations/bloodRequests";
import { BLOOD_GROUPS, actionKeys } from "../../src/organizations/bloodStock";
import { Chips, ErrorText, useStockText } from "../../src/organizations/BloodStockParts";
import { CheckRow, useBloodText } from "../../src/organizations/BloodRequestParts";
import { COMPONENT_TEXT } from "../../src/organizations/BloodBankFields";

// Asking one blood bank for blood: what is needed, when, and how to reach the person.
function AskScreen() {
  const d = useDesign();
  const { t, align } = useStockText();
  const { component, bags } = useBloodText();
  const router = useRouter();
  const alert = useAlert();
  const { user } = useAuth() as any;
  const params = useLocalSearchParams<{ branchId: string; bankName?: string; group?: string; component?: string }>();
  const [form, setForm] = useState<AskForm>({
    bloodGroup: params.group ? String(params.group) : "", component: params.component ? String(params.component) : "", units: 1, urgency: "", neededOn: "",
    contactPhone: String(user?.phone ?? ""), contactName: String(user?.name ?? ""), hospital: "", consent: false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const keys = useRef(actionKeys(newIdempotencyKey)).current;

  const set = <K extends keyof AskForm>(k: K, v: AskForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors(({ [k]: _, ...rest }) => rest);
  };
  const err = (k: string) => errors[k] && (errors[k].includes(" ") ? errors[k] : t(errors[k]));
  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/directory/bloodbanks"));

  const send = async () => {
    if (busy) return;
    const { errors: local, payload } = askPayload(form, String(params.branchId), pktToday());
    setErrors(local as Record<string, string>);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      const r = await bloodRequestApi.create(payload, keys.keyFor(payload));
      keys.done();
      router.replace({ pathname: "/blood-request/[id]", params: { id: r.id } });
    } catch (e) {
      const fields = fieldErrors(e);
      setErrors(fields);
      if (["DUPLICATE", "TOO_MANY_OPEN"].includes(errorCode(e) ?? "")) {
        alert(t("brCouldntSend"), errorMessage(e, t("tryAgain")), [
          { text: t("cancel"), style: "cancel" },
          { text: t("brMyRequests"), onPress: () => router.replace("/(tabs)/requests") },
        ]);
      } else if (!Object.keys(fields).length) alert(t("brCouldntSend"), errorMessage(e, t("tryAgain")));
    } finally {
      setBusy(false);
    }
  };

  const gap = <View style={{ height: 18 }} />;
  const label = (text: string) => <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{text}</Text>;
  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("brAskForBlood")} subtitle={params.bankName ? String(params.bankName) : undefined} onBack={goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={[styles.body, { color: d.text2, textAlign: align, marginBottom: 14 }]}>{t("brAskIntro")}</Text>
          <Card style={styles.card}>
            <Chips label={t("bloodGroupLabel")} options={BLOOD_GROUPS.map((g) => ({ id: g, label: g }))} value={form.bloodGroup} onSelect={(g) => set("bloodGroup", g)} error={errors.bloodGroup} />
            {gap}
            <Chips label={t("brWhatNeeded")} options={[...Object.keys(COMPONENT_TEXT), NOT_SURE].map((c) => ({ id: c, label: component(c) }))} value={form.component} onSelect={(c) => set("component", c)} error={errors.component} />
            {gap}
            {label(t("numberOfBags"))}
            <View style={{ marginTop: 8 }}>
              <UnitCounter id="blood-request-units" text={bags(form.units)} value={form.units} min={1} max={MAX_REQUEST_UNITS} onChange={(n) => set("units", n)} />
            </View>
            <ErrorText text={errors.units} />
            {gap}
            <Chips label={t("brWhen")} options={[{ id: "urgent", label: t("brAsap") }, { id: "planned", label: t("brOnDate") }]} value={form.urgency} onSelect={(u) => set("urgency", u)} error={errors.urgency} />
            {form.urgency === "urgent" && <Text style={[styles.hint, { color: d.text2, textAlign: align }]}>{t("brUrgentHint")}</Text>}
            {form.urgency === "planned" && (
              <View style={{ marginTop: 14 }}>
                <FormField label={t("brDateNeeded")} placeholder="DD/MM/YYYY" value={form.neededOn} onChangeText={(x) => set("neededOn", x)} keyboardType="numbers-and-punctuation" maxLength={10} error={err("neededOn")} />
              </View>
            )}
          </Card>

          <Card style={styles.card}>
            <FormField label={t("brPhone")} value={form.contactPhone} onChangeText={(x) => set("contactPhone", x)} keyboardType="phone-pad" maxLength={20} error={err("contactPhone")} />
            {gap}
            <FormField label={`${t("brName")} (${t("optional")})`} value={form.contactName} onChangeText={(x) => set("contactName", x)} maxLength={80} />
            {gap}
            <FormField label={`${t("brHospital")} (${t("optional")})`} value={form.hospital} onChangeText={(x) => set("hospital", x)} maxLength={120} />
            {gap}
            <CheckRow on={form.consent} label={t("brConsent")} onPress={() => set("consent", !form.consent)} />
            <ErrorText text={errors.consent} />
          </Card>
          {Object.keys(errors).length > 0 && <Text style={[styles.hint, { color: d.red, textAlign: align, marginBottom: 10 }]}>{t("checkMarkedFields")}</Text>}
          <LargeButton label={t("brSend")} loading={busy} onPress={send} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export default function AskRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <AskScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  card: { marginBottom: 12, padding: 18 },
  label: { ...textStyle("label", "semibold") },
  body: { ...textStyle("body") },
  hint: { ...textStyle("bodySmall"), marginTop: 6 },
});
