import React, { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../src/components/RequireAuth";
import LifecycleMonth from "../../src/components/LifecycleMonth";
import LifecycleSheet from "../../src/components/LifecycleSheet";
import { useAlert } from "../../src/context/AlertContext";
import { useAuth } from "../../src/context/AuthContext";
import { useLanguage } from "../../src/context/LanguageContext";
import { bloodRequestApi } from "../../src/api/bloodRequests";
import { newIdempotencyKey } from "../../src/api/requests";
import { errorCode, errorMessage, fieldErrors } from "../../src/organizations/wizard";
import { pktToday } from "../../src/organizations/workspace";
import { MAX_REQUEST_UNITS, NOT_SURE, askPayload, lastDay, unitsFrom, type AskForm } from "../../src/organizations/bloodRequests";
import { actionKeys } from "../../src/organizations/bloodStock";
import { useStockText } from "../../src/organizations/BloodStockParts";
import { useBloodText } from "../../src/organizations/BloodRequestParts";
import { AvailabilityPill } from "../../src/organizations/BloodFinderParts";
import { COMPONENT_TEXT } from "../../src/organizations/BloodBankFields";
import { BankButton, BankCard, BankHeader, BankLink, BankText, useBankLook } from "../../src/organizations/BankKit";
import { BagBox, BankChoice, BankError, BankField, BankFooter, BankNote, FieldName, GroupGrid, UnitStepper } from "../../src/organizations/BankParts";
import { dayMonth, lang } from "../../src/utils/lifecycleTime";

// Asking one blood bank for blood: what is needed, when, and how to reach the person.
function AskScreen() {
  const { c } = useBankLook();
  const { t } = useStockText();
  const { language } = useLanguage();
  const { component } = useBloodText();
  const router = useRouter();
  const alert = useAlert();
  const { user } = useAuth() as any;
  const params = useLocalSearchParams<{ branchId: string; bankName?: string; group?: string; component?: string; units?: string; level?: string }>();
  const mine = String(user?.phone ?? "");
  const [form, setForm] = useState<AskForm>({
    bloodGroup: params.group ? String(params.group) : "", component: params.component ? String(params.component) : "", units: unitsFrom(params.units), urgency: "", neededOn: "",
    contactPhone: mine, contactName: String(user?.name ?? ""), hospital: "",
  });
  const [choosing, setChoosing] = useState(!form.bloodGroup || !form.component);
  const [calendar, setCalendar] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const keys = useRef(actionKeys(newIdempotencyKey)).current;
  const today = pktToday();

  const set = <K extends keyof AskForm>(k: K, v: AskForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors(({ [k]: _, ...rest }) => rest);
  };
  const setWhen = (urgency: string, neededOn: string) => {
    setForm((f) => ({ ...f, urgency, neededOn }));
    setErrors(({ urgency: _, neededOn: __, ...rest }) => rest);
  };
  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/directory/bloodbanks"));

  const send = async () => {
    if (busy) return;
    const { errors: local, payload } = askPayload(form, String(params.branchId), today);
    setErrors(local as Record<string, string>);
    if (local.bloodGroup || local.component) setChoosing(true);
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

  // What the bank showed is only for the blood that was looked at.
  const level = form.bloodGroup === params.group && form.component === params.component ? params.level : undefined;
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader title={t("brAskForBlood")} subtitle={params.bankName ? String(params.bankName) : undefined} onBack={goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {choosing ? (
            <>
              <View style={{ gap: 6 }}>
                <FieldName text={t("bloodGroupLabel")} />
                <GroupGrid value={form.bloodGroup} onChange={(g) => set("bloodGroup", g)} />
                <BankError text={errors.bloodGroup} />
              </View>
              <BankChoice label={t("brWhatNeeded")} options={[...Object.keys(COMPONENT_TEXT), NOT_SURE].map((x) => ({ id: x, label: component(x) }))} value={form.component} onSelect={(x) => set("component", x)} error={errors.component} />
            </>
          ) : (
            <View style={{ gap: 4 }}>
              <BagBox group={form.bloodGroup} title={component(form.component)} line={t("brBankDecides")} pill={level ? <AvailabilityPill value={level} /> : undefined} />
              <BankLink label={t("brChangeBlood")} onPress={() => setChoosing(true)} />
            </View>
          )}

          <View style={{ gap: 6 }}>
            <FieldName text={t("brUnits")} />
            <UnitStepper value={form.units} max={MAX_REQUEST_UNITS} onChange={(n) => set("units", n)} />
            <BankError text={errors.units} />
          </View>

          <BankChoice
            label={t("brWhen")}
            options={[{ id: "urgent", label: t("brAsap") }, { id: "planned", label: form.neededOn ? dayMonth(form.neededOn, lang(language)) : t("brChooseDate"), icon: "calendar" }]}
            value={form.urgency}
            onSelect={(id) => (id === "urgent" ? setWhen("urgent", "") : setCalendar(true))}
            error={errors.urgency || errors.neededOn}
          />
          <BankNote icon="phone" tone="warn" text={t("brNotEmergency")} />
          <BankField label={t("brBankPhone")} value={form.contactPhone} onChangeText={(x) => set("contactPhone", x)} keyboardType="phone-pad" maxLength={20} icon="phone" error={errors.contactPhone} hint={t(mine && form.contactPhone === mine ? "brPhoneFromAccount" : "brPhoneOnly")} />
          <BankField label={`${t("brHospital")} (${t("optional")})`} value={form.hospital} onChangeText={(x) => set("hospital", x)} maxLength={120} icon="hospital" error={errors.hospital} hint={t("brHospitalHint")} />
          <BankCard style={{ gap: 5 }}>
            <BankText size="strong">{t("brWillSee")}</BankText>
            <BankText>{t("brWillSeeBody")}</BankText>
            <BankText>{t("brAgree")}</BankText>
          </BankCard>
          {Object.keys(errors).length > 0 && <BankError text={t("checkMarkedFields")} />}
        </ScrollView>
        <BankFooter>
          <BankButton label={t("brSend")} kind="primary" loading={busy} onPress={send} />
        </BankFooter>
      </KeyboardAvoidingView>

      {calendar && (
        <LifecycleSheet visible onClose={() => setCalendar(false)} testID="needed-on">
          <BankText size="header">{t("brWhen")}</BankText>
          <LifecycleMonth
            start={form.neededOn || today}
            minMonth={today.slice(0, 7)}
            maxMonth={lastDay(today).slice(0, 7)}
            dayTestID="needed"
            accent={c.maroon}
            dayLook={(day) => ({ selected: day === form.neededOn, disabled: day < today || day > lastDay(today) })}
            onDay={(day) => {
              setWhen("planned", day);
              setCalendar(false);
            }}
          />
        </LifecycleSheet>
      )}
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
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 20 },
});
