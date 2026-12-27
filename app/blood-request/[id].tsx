import React, { useCallback, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../src/components/RequireAuth";
import { Card, DetailHeader, FormField, SectionLabel, SmallButton, StatusPill } from "../../src/components/DesignKit";
import MessageProviderButton from "../../src/components/chat/MessageProviderButton";
import { useDesign } from "../../src/theme/redesign";
import { textStyle } from "../../src/theme/typography";
import { useAlert } from "../../src/context/AlertContext";
import { bloodRequestApi, type MyBloodRequest } from "../../src/api/bloodRequests";
import { newIdempotencyKey } from "../../src/api/requests";
import { errorCode, errorMessage, fieldErrors, formatWhen, isoToDisplayDate } from "../../src/organizations/wizard";
import { formatClockRange } from "../../src/organizations/workspace";
import { NOT_SURE, CLOSED_REASON_KEY, MY_NEXT, phoneLooksRight, statusPill } from "../../src/organizations/bloodRequests";
import { actionKeys } from "../../src/organizations/bloodStock";
import { useStockText } from "../../src/organizations/BloodStockParts";
import { Fact, GroupLabel, LoadCard, Steps, TimeLeft, callNumber, openMap, useBloodText, useLive } from "../../src/organizations/BloodRequestParts";

// One request to a blood bank as the person who asked sees it: where it stands, what to do
// next, the code for the counter and how to reach the bank.
function RequestScreen() {
  const d = useDesign();
  const { t, align, row, start } = useStockText();
  const { what, bags } = useBloodText();
  const router = useRouter();
  const alert = useAlert();
  const id = String(useLocalSearchParams<{ id: string }>().id);
  const [r, setR] = useState<MyBloodRequest | null>(null);
  const [state, setState] = useState<"loading" | "failed" | "gone">("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [answer, setAnswer] = useState("");
  const [contact, setContact] = useState<{ contactPhone: string; contactName: string; hospital: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const keys = useRef(actionKeys(newIdempotencyKey)).current;

  const load = useCallback(async () => {
    try {
      setR(await bloodRequestApi.get(id));
    } catch (e) {
      setState(errorCode(e) === "NOT_FOUND" ? "gone" : "failed");
    }
  }, [id]);
  useLive(load);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/requests"));

  const run = async (what: "answer" | "contact" | "cancel", body: Record<string, unknown>, work: (key: string) => Promise<MyBloodRequest>) => {
    if (busy) return;
    setBusy(what);
    setErrors({});
    try {
      setR(await work(keys.keyFor(what, body)));
      keys.done();
      if (what === "answer") setAnswer("");
      if (what === "contact") setContact(null);
    } catch (e) {
      const fields = fieldErrors(e);
      setErrors(fields);
      if (!fields.answer && !fields.contactPhone) alert(t("couldntSave"), errorMessage(e, t("tryAgain")));
      load();
    } finally {
      setBusy("");
    }
  };
  const sendAnswer = () => {
    const words = answer.trim();
    if (!words) return setErrors({ answer: t("brWriteAnswer") });
    run("answer", { words }, (key) => bloodRequestApi.answer(id, words, key));
  };
  const saveContact = () => {
    if (!contact) return;
    if (!phoneLooksRight(contact.contactPhone)) return setErrors({ contactPhone: t("brPhoneWrong") });
    const body = { contactPhone: contact.contactPhone.trim(), contactName: contact.contactName.trim(), hospital: contact.hospital.trim() };
    run("contact", body, (key) => bloodRequestApi.editContact(id, body, key));
  };
  const askCancel = () =>
    alert(t("brCancelTitle"), t(r?.stage === "reservation" ? "brCancelHeldBody" : "brCancelBody"), [
      { text: t("brKeepIt"), style: "cancel" },
      { text: t("brCancelIt"), style: "destructive", onPress: () => run("cancel", {}, (key) => bloodRequestApi.cancel(id, key)) },
    ]);

  if (!r)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("brMyRequest")} onBack={goBack} />
        <View style={styles.content}>
          <LoadCard state={state} gone={t("brGone")} onRetry={() => { setState("loading"); load(); }} />
        </View>
      </View>
    );

  const pill = statusPill("mine", r.status);
  const why = CLOSED_REASON_KEY[r.closedReason];
  const question = r.canAnswer ? r.questions[r.questions.length - 1] : null;
  const earlier = question ? r.questions.slice(0, -1) : r.questions;
  const failedToGet = !r.open && ["not_provided", "not_answered", "not_collected"].includes(r.status);
  const hours = r.place ? (r.place.open24h ? t("brOpen24") : formatClockRange(r.place.openMinutes, r.place.closeMinutes)) : "";

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("brMyRequest")} subtitle={r.number} onBack={goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        >
          <Card style={styles.card}>
            <View style={{ alignSelf: start }}>
              <StatusPill kind={pill.kind} icon={pill.icon} label={t(pill.labelKey)} />
            </View>
            <Text style={[styles.next, { color: d.ink, textAlign: align }]}>{t(MY_NEXT[r.status] ?? "brNextChecking", { n: r.collectedUnits, bank: r.bankName })}</Text>
            {!!why && r.status !== "collected" && <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t(why)}</Text>}
            {!!r.closedNote && <Text style={[styles.body, { color: d.text2, textAlign: align, marginTop: 6 }]}>{`“${r.closedNote}”`}</Text>}
            {r.stage === "reservation" && (
              <>
                <View style={[styles.code, { backgroundColor: d.garnetTint }]}>
                  <Text style={[styles.meta, { color: d.text2, marginTop: 0 }]}>{t("brYourCode")}</Text>
                  <Text selectable accessibilityLabel={`${t("brYourCode")} ${r.code.split("").join(" ")}`} style={[styles.codeText, { color: d.garnetInk }]}>{r.code}</Text>
                  <Text style={[styles.meta, { color: d.text2, textAlign: "center" }]}>{t("brCodeHint")}</Text>
                </View>
                <Fact label={t("brHeldBagsLabel")} value={bags(r.heldUnits)} />
                <Fact label={t("brCollectBefore")} value={formatWhen(r.holdUntil)} />
                <TimeLeft until={r.holdUntil} prefix={t("brCollectWithin")} />
              </>
            )}
            {failedToGet && (
              <SmallButton label={t("brFindOther")} variant="primary" height={44} onPress={() => router.push({ pathname: "/directory/[type]", params: { type: "bloodbanks", group: r.bloodGroup, ...(r.component === NOT_SURE ? {} : { component: r.component }) } })} style={{ alignSelf: start, marginTop: 14 }} />
            )}
          </Card>

          {question && (
            <Card style={[styles.card, { borderColor: d.garnetInk }]}>
              <Text style={[styles.meta, { color: d.text2, marginTop: 0, textAlign: align }]}>{t("brBankAsks")}</Text>
              <Text style={[styles.title, { color: d.ink, textAlign: align, marginTop: 4, marginBottom: 14 }]}>{question.text}</Text>
              <FormField label={t("brYourAnswer")} value={answer} onChangeText={(x) => { setAnswer(x); setErrors({}); }} multiline maxLength={500} error={errors.answer} />
              <SmallButton label={t("brSendAnswer")} variant="primary" height={44} loading={busy === "answer"} onPress={sendAnswer} style={{ alignSelf: start, marginTop: 14 }} />
            </Card>
          )}

          <SectionLabel style={styles.section}>{t("brYouAsked")}</SectionLabel>
          <Card style={styles.card}>
            <View style={[styles.head, { flexDirection: row }]}>
              <GroupLabel group={r.bloodGroup} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.strong, { color: d.ink, textAlign: align }]}>{what({ units: r.units, component: r.component })}</Text>
                <Text style={[styles.meta, { color: d.text2, marginTop: 0, textAlign: align }]}>{r.urgency === "urgent" ? t("brAsap") : t("brNeededOn", { date: isoToDisplayDate(r.neededOn) })}</Text>
              </View>
            </View>
            {contact ? (
              <View style={{ marginTop: 14 }}>
                <FormField label={t("brPhone")} value={contact.contactPhone} onChangeText={(x) => { setContact({ ...contact, contactPhone: x }); setErrors({}); }} keyboardType="phone-pad" maxLength={20} error={errors.contactPhone} />
                <View style={{ height: 14 }} />
                <FormField label={`${t("brName")} (${t("optional")})`} value={contact.contactName} onChangeText={(x) => setContact({ ...contact, contactName: x })} maxLength={80} />
                <View style={{ height: 14 }} />
                <FormField label={`${t("brHospital")} (${t("optional")})`} value={contact.hospital} onChangeText={(x) => setContact({ ...contact, hospital: x })} maxLength={120} />
                <View style={[styles.buttons, { flexDirection: row, marginTop: 14 }]}>
                  <SmallButton label={t("cancel")} disabled={!!busy} onPress={() => { setContact(null); setErrors({}); }} />
                  <SmallButton label={t("brSave")} variant="primary" loading={busy === "contact"} onPress={saveContact} />
                </View>
              </View>
            ) : (
              <View style={{ marginTop: 10 }}>
                <Fact label={t("brPhone")} value={r.contactPhone} />
                <Fact label={t("brName")} value={r.contactName} />
                <Fact label={t("brHospital")} value={r.hospital} />
                {r.canEditContact && <SmallButton label={t("brEditContact")} icon="editPencil" onPress={() => setContact({ contactPhone: r.contactPhone, contactName: r.contactName, hospital: r.hospital })} style={{ alignSelf: start, marginTop: 8 }} />}
              </View>
            )}
          </Card>

          <SectionLabel style={styles.section}>{t("brTheBank")}</SectionLabel>
          <Card style={styles.card}>
            <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{r.bankName}</Text>
            {!!r.place && (
              <>
                <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{[r.branchName, r.place.address, r.place.city].filter(Boolean).join(", ")}</Text>
                {!!hours && <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{hours}</Text>}
              </>
            )}
            <View style={[styles.buttons, { flexDirection: row, marginTop: 12 }]}>
              {!!r.place?.phone && <SmallButton label={t("brCallBank")} icon="phone" onPress={() => callNumber(r.place!.phone)} />}
              {!!r.place && <SmallButton label={t("directions")} icon="locationOn" onPress={() => openMap(r.place!)} />}
              <MessageProviderButton kind="bloodbank_request" refId={r.id} labelKey="convMessage" height={40} />
            </View>
          </Card>

          {earlier.length > 0 && (
            <>
              <SectionLabel style={styles.section}>{t("brQuestions")}</SectionLabel>
              <Card style={styles.card}>
                {earlier.map((q, i) => (
                  <View key={i} style={{ marginTop: i ? 12 : 0 }}>
                    <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{q.text}</Text>
                    <Text style={[styles.strong, { color: q.answer ? d.ink : d.muted, textAlign: align }]}>{q.answer || t("brNoAnswer")}</Text>
                  </View>
                ))}
              </Card>
            </>
          )}

          <SectionLabel style={styles.section}>{t("brHistory")}</SectionLabel>
          <Card style={styles.card}>
            <Steps steps={r.history} />
          </Card>
          {r.canCancel && <SmallButton label={t("brCancelIt")} variant="dangerOutline" height={44} loading={busy === "cancel"} onPress={askCancel} style={{ alignSelf: "center", marginTop: 6 }} />}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export default function BloodRequestRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <RequestScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  section: { marginTop: 8, marginBottom: 8 },
  card: { marginBottom: 12, padding: 18 },
  head: { alignItems: "center", gap: 12 },
  next: { ...textStyle("h4"), marginTop: 12, marginBottom: 4 },
  title: { ...textStyle("h4") },
  body: { ...textStyle("body") },
  strong: { ...textStyle("body", "semibold") },
  meta: { ...textStyle("bodySmall"), marginTop: 4 },
  code: { alignItems: "center", borderRadius: 16, padding: 14, marginTop: 12, marginBottom: 8 },
  codeText: { ...textStyle("h1"), letterSpacing: 8 },
  buttons: { flexWrap: "wrap", gap: 8 },
});
