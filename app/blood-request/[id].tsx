import React, { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../src/components/RequireAuth";
import { ServicesPageBar } from "../../src/components/ServicesTabBar";
import { openConversation } from "../../src/chat/openConversation";
import { useAlert } from "../../src/context/AlertContext";
import { useLanguage } from "../../src/context/LanguageContext";
import { directoryApi } from "../../src/api/directory";
import { bloodRequestApi, type MyBloodRequest } from "../../src/api/bloodRequests";
import { newIdempotencyKey } from "../../src/api/requests";
import { errorCode, errorMessage, fieldErrors } from "../../src/organizations/wizard";
import { NOT_SURE, CLOSED_REASON_KEY, MY_ENDING, leftText, phoneLooksRight, statusPill, trackSteps } from "../../src/organizations/bloodRequests";
import { hoursText, nearCount } from "../../src/organizations/finder";
import { actionKeys } from "../../src/organizations/bloodStock";
import { useStockText } from "../../src/organizations/BloodStockParts";
import { LoadCard, callNumber, openMap, useBloodText, useLive } from "../../src/organizations/BloodRequestParts";
import { BankButton, BankCard, BankHeader, BankLink, BankPill, BankText, HeaderButton, LineIcon, useBankLook, type LineIconName } from "../../src/organizations/BankKit";
import { BagBox, BankField, BankNote, TrackSteps, useMoment } from "../../src/organizations/BankParts";
import { F } from "../../src/theme/fonts";
import { dayMonth, lang } from "../../src/utils/lifecycleTime";

// One request to a blood bank as the person who asked sees it: where it stands, what to do
// next, the code for the counter and how to reach the bank.
function RequestScreen() {
  const { c, row } = useBankLook();
  const { t } = useStockText();
  const { language } = useLanguage();
  const { component, bags } = useBloodText();
  const moment = useMoment();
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
  const otherBanks = useOtherBanks(r);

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
  const message = async () => {
    if (busy) return;
    setBusy("message");
    await openConversation(router, "bloodbank_request", id, null, (m) => alert(t("convCouldntOpen"), m), t("tryAgain"));
    setBusy("");
  };
  const askCancel = () =>
    alert(t("brCancelTitle"), t(r?.stage === "reservation" ? "brCancelHeldBody" : "brCancelBody"), [
      { text: t("brKeepIt"), style: "cancel" },
      { text: t("brCancelIt"), style: "destructive", onPress: () => run("cancel", {}, (key) => bloodRequestApi.cancel(id, key)) },
    ]);

  if (!r)
    return (
      <View style={{ flex: 1, backgroundColor: c.page }}>
        <BankHeader title={t("brMyRequest")} onBack={goBack} />
        <View style={[styles.content, { flex: 1 }]}>
          <LoadCard state={state} gone={t("brGone")} onRetry={() => { setState("loading"); load(); }} />
        </View>
        <ServicesPageBar from="requests" />
      </View>
    );

  const held = r.stage === "reservation";
  const phone = r.place?.phone;
  const why = CLOSED_REASON_KEY[r.closedReason];
  const question = r.canAnswer ? r.questions[r.questions.length - 1] : null;
  const earlier = question ? r.questions.slice(0, -1) : r.questions;
  const failedToGet = !r.open && ["not_provided", "not_answered", "not_collected"].includes(r.status);
  const week = r.place ? hoursText(r.place) : null;
  const left = held ? leftText(r.holdUntil, t) : null;
  const needed = r.urgency === "urgent" ? t("brNeededAsap") : t("brNeededOn", { date: r.neededOn ? dayMonth(r.neededOn, lang(language)) : "" });
  const units = held ? r.heldUnits : r.status === "collected" ? r.collectedUnits : r.units;
  const look = held ? { bg: c.maroon, small: "#FFFFFF", title: "#FFFFFF", body: "#FFFFFF" } : r.open ? { bg: c.infoTint, small: c.infoInk, title: c.ink, body: c.text } : { bg: c.plainTint, small: c.text, title: c.ink, body: c.text };
  const hero = held
    ? {
        small: t(r.status === "ready" ? "brReady" : "brHeldForYou"),
        title: t("brCollectBy", { time: moment(r.holdUntil, true) }),
        body: [t(units === 1 ? "brSetAsideOne" : "brSetAsideMany", { n: units }), left && (left.over ? left.text : t("brLeft", { left: left.text })), r.status === "ready" ? "" : t("brWaitForReady")].filter(Boolean).join(" "),
      }
    : r.open
      ? { small: t("brSentAt", { time: moment(r.sentAt, true) }), title: t(question ? "brQuestionForYou" : "brNotAnsweredYet"), body: t(question ? "brNextQuestion" : "brNothingHeld") }
      : { small: moment(r.closedAt), title: t(statusPill("mine", r.status).labelKey), body: [t(MY_ENDING[r.status] ?? "actOther", { n: r.collectedUnits, bank: r.bankName }), why && r.status !== "collected" ? t(why) : ""].filter(Boolean).join(" ") };

  const findBanks = () => router.push({ pathname: "/directory/[type]", params: { type: "bloodbanks", group: r.bloodGroup, units: r.units, ...(r.component === NOT_SURE ? {} : { component: r.component }) } });
  const choice = (icon: LineIconName, tint: string, ink: string, label: string, detail: string, onPress: () => void) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ flexDirection: row, alignItems: "center", gap: 12, opacity: pressed ? 0.7 : 1 })}>
      <View style={[styles.tile, { backgroundColor: tint }]}><LineIcon name={icon} size={22} color={ink} /></View>
      <View style={{ flex: 1, gap: 1 }}>
        <BankText size="strong">{label}</BankText>
        <BankText>{detail}</BankText>
      </View>
      <LineIcon name="next" size={20} color={c.muted} />
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader title={t("brRequestNumber", { n: r.number })} subtitle={[r.bankName, r.branchName].filter(Boolean).join(", ")} onBack={goBack} right={!!phone && <HeaderButton icon="phone" maroon label={t("brCallBank")} onPress={() => callNumber(phone)} />} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        >
          <View style={[styles.hero, { backgroundColor: look.bg }]}>
            <BankText size="link" color={look.small}>{hero.small}</BankText>
            <BankText size="page" color={look.title} style={held ? { fontSize: 25 } : { fontSize: 21 }}>{hero.title}</BankText>
            <BankText color={look.body} style={{ fontSize: 15 }}>{hero.body}</BankText>
            {!!r.closedNote && <BankText color={look.body} style={{ fontSize: 15 }}>{`“${r.closedNote}”`}</BankText>}
            {r.open && !held && !question && !!phone && <BankButton label={t("brCallNow")} kind="primary" icon="phone" onPress={() => callNumber(phone)} style={{ marginTop: 6 }} />}
          </View>

          {question && (
            <BankCard style={{ borderColor: c.maroonInk }}>
              <BankText size="small">{t("brBankAsks")}</BankText>
              <BankText size="card">{question.text}</BankText>
              <BankField label={t("brYourAnswer")} value={answer} onChangeText={(x) => { setAnswer(x); setErrors({}); }} multiline maxLength={500} error={errors.answer} />
              <BankButton label={t("brSendAnswer")} kind="primary" loading={busy === "answer"} onPress={sendAnswer} />
            </BankCard>
          )}

          <BagBox group={r.bloodGroup} title={component(r.heldComponent || r.component)} line={held && r.hospital ? t("brForPatientAt", { hospital: r.hospital }) : needed} pill={<BankPill label={bags(units)} tone={held || r.status === "collected" ? "good" : "maroon"} />} />

          {held && (
            <BankCard style={{ gap: 10 }}>
              <BankText size="place" color={c.text} style={{ fontSize: 14 }}>{t("brShowCode")}</BankText>
              <View accessible accessibilityLabel={r.code.split("").join(" ")} style={[styles.code, { alignSelf: language === "ur" ? "flex-end" : "flex-start" }]}>
                {r.code.split("").map((n, i) => (
                  <View key={i} style={[styles.digit, { backgroundColor: c.plainTint }]}>
                    <BankText maxFontSizeMultiplier={1.1} color={c.ink} style={styles.digitText}>{n}</BankText>
                  </View>
                ))}
              </View>
            </BankCard>
          )}

          <BankCard style={{ gap: 14 }}>
            <TrackSteps steps={trackSteps(r)} />
          </BankCard>
          {held && <BankNote icon="form" text={t("brBringPaper")} />}

          {((r.open && !held) || failedToGet) && (
            <>
              <BankText size="section">{t(failedToGet ? "brFindOther" : "brDoNotWait")}</BankText>
              <BankCard style={{ gap: 16 }}>
                {choice("drop", c.maroonTint, c.maroonInk, t("brAskAnother"), otherBanks ? t(otherBanks === 1 ? "brOneMoreNear" : "brMoreNear", { n: otherBanks }) : t("brOtherBanks"), findBanks)}
                {choice("person", c.greenTint, c.greenInk, t("brFindDonor"), t("brFindDonorBody"), () => router.push({ pathname: "/guided-search", params: { preBlood: r.bloodGroup } }))}
              </BankCard>
            </>
          )}

          <View style={{ flexDirection: row, gap: 12 }}>
            <BankButton label={t("brMessageBank")} icon="chat" loading={busy === "message"} onPress={message} style={{ flex: 1 }} />
            {r.canCancel && <BankButton label={t("brCancelIt")} kind="plain" loading={busy === "cancel"} onPress={askCancel} style={{ flex: 1 }} />}
          </View>

          {!!r.place && (
            <>
              <BankText size="section">{t("brTheBank")}</BankText>
              <BankCard style={{ gap: 4 }}>
                <BankText size="place">{[r.place.address, r.place.city].filter(Boolean).join(", ")}</BankText>
                {!!week && <BankText>{t(week.key, week.vars)}</BankText>}
                <BankLink label={t("directions")} icon="pin" onPress={() => openMap(r.place!)} />
              </BankCard>
            </>
          )}

          <BankText size="section">{t("brBankSees")}</BankText>
          <BankCard>
            {contact ? (
              <>
                <BankField label={t("brBankPhone")} value={contact.contactPhone} onChangeText={(x) => { setContact({ ...contact, contactPhone: x }); setErrors({}); }} keyboardType="phone-pad" maxLength={20} error={errors.contactPhone} />
                <BankField label={`${t("brName")} (${t("optional")})`} value={contact.contactName} onChangeText={(x) => setContact({ ...contact, contactName: x })} maxLength={80} />
                <BankField label={`${t("brHospital")} (${t("optional")})`} value={contact.hospital} onChangeText={(x) => setContact({ ...contact, hospital: x })} maxLength={120} />
                <View style={{ flexDirection: row, gap: 12 }}>
                  <BankButton label={t("cancel")} kind="plain" disabled={!!busy} onPress={() => { setContact(null); setErrors({}); }} style={{ flex: 1 }} />
                  <BankButton label={t("brSave")} kind="primary" loading={busy === "contact"} onPress={saveContact} style={{ flex: 1 }} />
                </View>
              </>
            ) : (
              <>
                {([["brPhone", r.contactPhone], ["brName", r.contactName], ["brHospital", r.hospital]] as const).map(([label, value]) =>
                  value ? (
                    <View key={label} style={{ flexDirection: row, gap: 12 }}>
                      <BankText style={{ flex: 1 }}>{t(label)}</BankText>
                      <BankText size="place" style={{ flex: 1.6, fontSize: 14 }}>{value}</BankText>
                    </View>
                  ) : null,
                )}
                {r.canEditContact && <BankLink label={t("brEditContact")} onPress={() => setContact({ contactPhone: r.contactPhone, contactName: r.contactName, hospital: r.hospital })} />}
              </>
            )}
          </BankCard>

          {earlier.length > 0 && (
            <>
              <BankText size="section">{t("brQuestions")}</BankText>
              <BankCard>
                {earlier.map((q, i) => (
                  <View key={i} style={{ gap: 2 }}>
                    <BankText>{q.text}</BankText>
                    <BankText size="place" color={q.answer ? c.ink : c.muted}>{q.answer || t("brNoAnswer")}</BankText>
                  </View>
                ))}
              </BankCard>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      <ServicesPageBar from="requests" />
    </View>
  );
}

/** How many other banks near this one may have the blood, while the person could still ask them. */
function useOtherBanks(r: MyBloodRequest | null): number {
  const [n, setN] = useState(0);
  const at = r?.place?.location;
  const looking = !!r && r.stage !== "reservation" && r.status !== "collected" && r.status !== "cancelled" && at?.latitude != null && at.longitude != null;
  const [group, component, branchId] = [r?.bloodGroup, r?.component, r?.branchId];
  useEffect(() => {
    if (!looking) return;
    let live = true;
    directoryApi
      .bloodBanks({ limit: 20, bloodGroup: group, ...(component === NOT_SURE ? {} : { component }), lat: at!.latitude!, lng: at!.longitude!, sort: "nearest" })
      .then((x) => {
        const near = x.data.slice(0, nearCount(x.data));
        if (live) setN(near.filter((b) => b.branchId !== branchId).length);
      })
      .catch(() => {}); // the row then says only where it leads
    return () => {
      live = false;
    };
  }, [looking, group, component, branchId, at?.latitude, at?.longitude]); // eslint-disable-line react-hooks/exhaustive-deps
  return n;
}

export default function BloodRequestRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <RequestScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 20 },
  hero: { gap: 5, borderRadius: 18, padding: 18 },
  code: { flexDirection: "row", gap: 8 },
  digit: { width: 46, height: 54, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  digitText: { fontFamily: F.display, fontSize: 24, lineHeight: 32, textAlign: "center" },
  tile: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
});
