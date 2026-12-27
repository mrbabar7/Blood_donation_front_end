import React, { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../../src/components/RequireAuth";
import { Card, DetailHeader, FormField, SectionLabel, SmallButton, StatusPill } from "../../../../src/components/DesignKit";
import Skeleton from "../../../../src/components/Skeleton";
import MessageProviderButton from "../../../../src/components/chat/MessageProviderButton";
import { useDesign } from "../../../../src/theme/redesign";
import { textStyle } from "../../../../src/theme/typography";
import { useAlert } from "../../../../src/context/AlertContext";
import { staffBloodRequestApi, type RequestBag, type StaffAction, type StaffRequestDetail } from "../../../../src/api/bloodRequests";
import { newIdempotencyKey } from "../../../../src/api/requests";
import { errorCode, errorMessage, fieldErrors, formatWhen, isoToDisplayDate } from "../../../../src/organizations/wizard";
import { BLOOD_DECLINE_KEY, NOT_SURE, extendChoices, holdChoices, spanView, statusPill } from "../../../../src/organizations/bloodRequests";
import { DISCARD_REASON_KEY, actionKeys, expiryView } from "../../../../src/organizations/bloodStock";
import { Chips, ErrorText, useStockText } from "../../../../src/organizations/BloodStockParts";
import { BagPicker, Fact, GroupLabel, LoadCard, Steps, TimeLeft, bagName, callNumber, useBloodText, useLive } from "../../../../src/organizations/BloodRequestParts";
import { COMPONENT_TEXT } from "../../../../src/organizations/BloodBankFields";

const TEXT: Record<StaffAction, { button: string; title: string; body: string }> = {
  open: { button: "brOpen", title: "brOpen", body: "brOpenBody" },
  ask: { button: "brAsk", title: "brAskTitle", body: "brAskBody" },
  hold: { button: "brHold", title: "brHoldTitle", body: "brHoldBody" },
  ready: { button: "brMarkReady", title: "brMarkReadyTitle", body: "brMarkReadyBody" },
  change: { button: "brChangeBags", title: "brChangeTitle", body: "brChangeBody" },
  extend: { button: "brExtend", title: "brExtendTitle", body: "brExtendBody" },
  handover: { button: "brHandOver", title: "brHandOverTitle", body: "brHandOverBody" },
  decline: { button: "brDecline", title: "brDeclineTitle", body: "brDeclineBody" },
};
const MAIN: StaffAction[] = ["hold", "ready", "handover"];

type Form = {
  component: string;
  minutes: number;
  bagIds: string[]; // hold: the bags to set aside. change: the bags to add
  outIds: string[]; // change: the bags to take out. handover: the bags not given
  outTo: string;
  reason: string;
  text: string; // the question, the note, or how the person was checked
  code: string;
  noCode: boolean;
};
const emptyForm: Form = { component: "", minutes: 0, bagIds: [], outIds: [], outTo: "free", reason: "", text: "", code: "", noCode: false };

// One request, from the first look to the handover. Only the steps that are possible now
// are offered; the server decides which.
function RequestScreen() {
  const d = useDesign();
  const { t, align, row, start } = useStockText();
  const { what, bags: bagCount, component: componentName } = useBloodText();
  const router = useRouter();
  const alert = useAlert();
  const params = useLocalSearchParams<{ orgId: string; requestId: string }>();
  const orgId = String(params.orgId);
  const id = String(params.requestId);
  const [data, setData] = useState<StaffRequestDetail | null>(null);
  const [state, setState] = useState<"loading" | "failed" | "gone">("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [action, setAction] = useState<StaffAction | null>(null);
  const [form, setForm] = useState<Form>(emptyForm);
  const [free, setFree] = useState<{ bags: RequestBag[]; more: boolean } | "failed" | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const keys = useRef(actionKeys(newIdempotencyKey)).current;

  const load = useCallback(async () => {
    try {
      const next = await staffBloodRequestApi.get(orgId, id);
      setData(next);
      // Someone else moved it on: a form that is no longer possible closes.
      setAction((a) => (a && next.request.actions.includes(a) ? a : null));
    } catch (e) {
      setState(["NOT_FOUND", "NOT_ALLOWED", "NOT_YOUR_BRANCH"].includes(errorCode(e) ?? "") ? "gone" : "failed");
    }
  }, [orgId, id]);
  useLive(load);

  const r = data?.request;
  const heldBags = data?.bags ?? [];
  const set = (part: Partial<Form>) => {
    setForm((f) => ({ ...f, ...part }));
    setErrors({});
  };

  // Free bags for a hold or a change. For a hold, those that expire first are ticked.
  const { component, minutes } = form;
  const needBags = action === "hold" || action === "change";
  const askBags = needBags && !!r && (action === "change" || !!component);
  const units = r?.units ?? 0;
  const loadBags = useCallback(async () => {
    setFree(null);
    try {
      const found = await staffBloodRequestApi.bagsFor(orgId, id, action === "hold" ? { component, minutes } : {});
      setFree(found);
      if (action === "hold") setForm((f) => ({ ...f, bagIds: found.bags.slice(0, units).map((b) => b.id) }));
      else setForm((f) => ({ ...f, bagIds: f.bagIds.filter((x) => found.bags.some((b) => b.id === x)) }));
    } catch {
      setFree("failed");
    }
  }, [orgId, id, action, component, minutes, units]);
  useEffect(() => {
    if (askBags) loadBags();
  }, [askBags, loadBags]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/organization/blood-requests/[orgId]", params: { orgId } }));

  const begin = (a: StaffAction) => {
    if (!data || !r) return;
    if (a === "open") return send("open", {});
    const later = a === "extend" ? extendChoices(r, data.maxHoldMinutes) : [];
    setErrors({});
    setFree(null);
    setForm({ ...emptyForm, component: r.component === NOT_SURE ? "" : r.component, minutes: a === "hold" ? data.holdMinutes : later[0] ?? 0 });
    setAction(a);
  };

  const send = async (a: StaffAction, body: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await staffBloodRequestApi.act(orgId, id, a, body, keys.keyFor(a, body));
      keys.done();
      setAction(null);
      await load();
    } catch (e) {
      const fields = fieldErrors(e);
      const shown = ["question", "component", "minutes", "reason", "note", "code"].some((k) => fields[k]);
      setErrors(shown ? fields : {});
      if (!shown) alert(t("couldntSave"), errorMessage(e, t("tryAgain")));
      await load(); // someone else may have acted on it
      if (a === "hold" || a === "change") await loadBags();
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    if (!action || !r) return;
    const local: Record<string, string> = {};
    const text = form.text.trim();
    let body: Record<string, unknown> = {};
    if (action === "ask") {
      if (text.length < 5) local.question = "brWriteQuestion";
      body = { question: text };
    } else if (action === "hold") {
      if (!component) local.component = "brChooseComponent";
      else if (!form.bagIds.length) local.bags = "brChooseBags";
      body = { component, unitIds: [...form.bagIds].sort(), minutes };
    } else if (action === "change") {
      if (!form.outIds.length && !form.bagIds.length) local.bags = "brChooseChange";
      else if (heldBags.length - form.outIds.length + form.bagIds.length < 1) local.bags = "brKeepOne";
      if (form.outIds.length && form.outTo === "discarded" && !form.reason) local.reason = "chooseReason";
      body = { ...(form.outIds.length ? { removeUnitIds: [...form.outIds].sort(), removeTo: form.outTo, reason: form.outTo === "discarded" ? form.reason : "" } : {}), addUnitIds: [...form.bagIds].sort(), note: text };
    } else if (action === "extend") {
      if (!minutes) local.minutes = "brNoLonger";
      body = { minutes };
    } else if (action === "handover") {
      const given = heldBags.filter((b) => !form.outIds.includes(b.id));
      if (form.noCode ? text.length < 5 : !/^\d{4}$/.test(form.code)) local[form.noCode ? "note" : "code"] = form.noCode ? "brWriteCheck" : "brFourDigits";
      if (!given.length) local.bags = "brChooseGiven";
      if (form.outIds.length && !form.reason.trim()) local.reason = "brWriteWhyNot";
      body = { ...(form.noCode ? { checkedHow: text } : { code: form.code }), ...(form.outIds.length ? { unitIds: given.map((b) => b.id).sort(), notGivenReason: form.reason.trim() } : {}) };
    } else if (action === "decline") {
      if (!form.reason) local.reason = "chooseReason";
      else if (form.reason === "other" && !text) local.note = "brWriteReason";
      body = { reason: form.reason, note: text };
    }
    setErrors(local);
    if (!Object.keys(local).length) send(action, body);
  };

  if (!data || !r)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("brRequest")} onBack={goBack} />
        <View style={styles.content}>
          <LoadCard state={state} gone={t("brNotYours")} onRetry={() => { setState("loading"); load(); }} />
        </View>
      </View>
    );

  const pill = statusPill("staff", r.status);
  const manages = r.questions !== undefined;
  const optional = (key: string) => `${t(key)} (${t("optional")})`;
  const gap = <View style={{ height: 16 }} />;
  const room = Math.max(0, r.units - (heldBags.length - form.outIds.length));
  const spans = (list: number[]) => list.map((m) => { const s = spanView(m); return { id: String(m), label: t(s.key, { n: s.n }) }; });
  const why = r.status === "not_provided" ? t(BLOOD_DECLINE_KEY[r.closedReason] ?? "discardOther") : "";
  // Checks made here are text keys; the server answers in sentences.
  const err = (k: string) => errors[k] && (errors[k].includes(" ") ? errors[k] : t(errors[k]));

  const freeBags = (max: number) =>
    free === null ? (
      <Skeleton width="80%" height={40} style={{ marginTop: 10 }} />
    ) : free === "failed" ? (
      <SmallButton label={t("tryAgain")} onPress={loadBags} style={{ alignSelf: start, marginTop: 10 }} />
    ) : !free.bags.length ? (
      <Text style={[styles.body, { color: d.text2, textAlign: align, marginTop: 8 }]}>{t("brNoFreeBags", { group: r.bloodGroup })}</Text>
    ) : (
      <BagPicker bags={free.bags} more={free.more} chosen={form.bagIds} onChange={(bagIds) => set({ bagIds })} max={max} />
    );
  const label = (text: string) => <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{text}</Text>;

  const panel = () => {
    switch (action) {
      case "ask":
        return <FormField label={t("brYourQuestion")} value={form.text} onChangeText={(text) => set({ text })} multiline maxLength={300} error={err("question")} />;
      case "hold":
        return (
          <>
            {r.component === NOT_SURE && (
              <>
                <Chips label={t("componentLabel")} options={Object.keys(COMPONENT_TEXT).map((c) => ({ id: c, label: componentName(c) }))} value={component} onSelect={(c) => set({ component: c, bagIds: [] })} error={errors.component} />
                {gap}
              </>
            )}
            <Chips label={t("brHoldFor")} options={spans(holdChoices(data.holdMinutes, data.maxHoldMinutes))} value={String(minutes)} onSelect={(m) => set({ minutes: Number(m) })} error={errors.minutes} />
            {!!component && (
              <>
                {gap}
                {label(t("brBagsToHold", { n: form.bagIds.length, max: r.units }))}
                {freeBags(r.units)}
                {form.bagIds.length > 0 && form.bagIds.length < r.units && <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{t("brFewerThanAsked", { n: r.units })}</Text>}
                <ErrorText text={errors.bags} />
              </>
            )}
          </>
        );
      case "ready":
        return heldBags.map((b) => <Text key={b.id} style={[styles.body, { color: d.ink, textAlign: align }]}>{bagName(b, t)}</Text>);
      case "change":
        return (
          <>
            {label(t("brTakeOutWhich"))}
            <BagPicker bags={heldBags} chosen={form.outIds} onChange={(outIds) => set({ outIds, bagIds: form.bagIds.slice(0, Math.max(0, r.units - (heldBags.length - outIds.length))) })} />
            {form.outIds.length > 0 && (
              <>
                {gap}
                <Chips label={t("brWhereTo")} options={[{ id: "free", label: t("brBackToStock") }, { id: "testing", label: t("backToTesting") }, { id: "discarded", label: t("takeOut") }]} value={form.outTo} onSelect={(outTo) => set({ outTo, reason: "" })} />
                {form.outTo === "discarded" && (
                  <>
                    {gap}
                    <Chips label={t("takeOutReason")} options={Object.keys(DISCARD_REASON_KEY).map((x) => ({ id: x, label: t(DISCARD_REASON_KEY[x]) }))} value={form.reason} onSelect={(reason) => set({ reason })} error={errors.reason} />
                  </>
                )}
              </>
            )}
            {gap}
            {label(t("brAddWhich", { n: room }))}
            {room > 0 || form.bagIds.length > 0 ? freeBags(room) : <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{t("brNoRoom")}</Text>}
            <ErrorText text={errors.bags} />
            {gap}
            <FormField label={optional("noteLabel")} value={form.text} onChangeText={(text) => set({ text })} maxLength={300} />
          </>
        );
      case "extend": {
        const list = extendChoices(r, data.maxHoldMinutes);
        return list.length ? <Chips label={t("brFromNow")} options={spans(list)} value={String(minutes)} onSelect={(m) => set({ minutes: Number(m) })} error={errors.minutes} /> : <Text style={[styles.body, { color: d.ink, textAlign: align }]}>{t("brNoLonger")}</Text>;
      }
      case "handover":
        return (
          <>
            {form.noCode ? (
              <FormField label={t("brHowChecked")} value={form.text} onChangeText={(text) => set({ text })} maxLength={300} error={err("note")} />
            ) : (
              <FormField label={t("brCode")} value={form.code} onChangeText={(x) => set({ code: x.replace(/[^0-9]/g, "") })} keyboardType="number-pad" maxLength={4} error={err("code")} />
            )}
            <SmallButton label={t(form.noCode ? "brUseCode" : "brNoCode")} height={36} onPress={() => set({ noCode: !form.noCode, text: "", code: "" })} style={{ alignSelf: start, marginTop: 10 }} />
            {gap}
            {label(t("brBagsGiven"))}
            <BagPicker bags={heldBags} chosen={heldBags.filter((b) => !form.outIds.includes(b.id)).map((b) => b.id)} onChange={(given) => set({ outIds: heldBags.filter((b) => !given.includes(b.id)).map((b) => b.id) })} />
            <ErrorText text={errors.bags} />
            {form.outIds.length > 0 && (
              <>
                {gap}
                <FormField label={t("brWhyNotGiven")} value={form.reason} onChangeText={(reason) => set({ reason })} maxLength={100} error={err("reason")} />
              </>
            )}
          </>
        );
      case "decline":
        return (
          <>
            <Chips label={t("brDeclineReason")} options={data.declineReasons.map((x) => ({ id: x, label: t(BLOOD_DECLINE_KEY[x] ?? "discardOther") }))} value={form.reason} onSelect={(reason) => set({ reason })} error={errors.reason} />
            {gap}
            <FormField label={form.reason === "other" ? t("brNoteForPerson") : optional("brNoteForPerson")} value={form.text} onChangeText={(text) => set({ text })} maxLength={300} error={err("note")} />
          </>
        );
      default:
        return null;
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("brRequest")} subtitle={r.number} onBack={goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        >
          <Card style={styles.card}>
            <View style={[styles.head, { flexDirection: row }]}>
              <GroupLabel group={r.bloodGroup} big />
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{what(r)}</Text>
                <Text style={[styles.body, { color: r.urgency === "urgent" && r.open ? d.red : d.text2, textAlign: align }]}>{r.urgency === "urgent" ? t("brUrgent") : t("brNeededOn", { date: isoToDisplayDate(r.neededOn) })}</Text>
              </View>
            </View>
            <View style={{ alignSelf: start, marginTop: 12 }}>
              <StatusPill kind={pill.kind} icon={pill.icon} label={t(pill.labelKey)} />
            </View>
            {r.stage === "reservation" ? (
              <>
                <TimeLeft until={r.holdUntil} prefix={t("brCollectWithin")} />
                <Fact label={t("brHeldUntil")} value={formatWhen(r.holdUntil)} />
              </>
            ) : r.stage === "request" ? (
              <TimeLeft until={r.dueAt} prefix={t(r.status === "needs_info" ? "brReplyWithin" : "brAnswerWithin")} />
            ) : (
              <>
                <Fact label={t("brClosedOn")} value={formatWhen(r.closedAt)} />
                <Fact label={t("brReasonLabel")} value={why} />
                <Fact label={t("noteLabel")} value={r.closedNote} />
                {r.status === "collected" && <Fact label={t("brBagsGiven")} value={bagCount(r.collectedUnits)} />}
                {r.status === "collected" && <Fact label={t("brPersonChecked")} value={t(r.collectedBy === "code" ? "brCheckedCode" : "brCheckedOther")} />}
              </>
            )}
          </Card>

          {action ? (
            <Card style={[styles.card, { borderColor: d.garnetInk }]}>
              <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{t(TEXT[action].title)}</Text>
              <Text style={[styles.body, { color: d.text2, textAlign: align, marginTop: 6, marginBottom: 14 }]}>{t(TEXT[action].body)}</Text>
              {panel()}
              <View style={[styles.buttons, { flexDirection: row, marginTop: 18 }]}>
                <SmallButton label={t("cancel")} disabled={busy} onPress={() => setAction(null)} />
                {!(action === "extend" && !minutes) && <SmallButton label={t(TEXT[action].button)} variant={action === "decline" ? "red" : "primary"} loading={busy} onPress={save} />}
              </View>
            </Card>
          ) : r.actions.length > 0 ? (
            <View style={[styles.buttons, { flexDirection: row, marginBottom: 14 }]}>
              {[...MAIN, ...(["open", "ask", "change", "extend", "decline"] as StaffAction[])]
                .filter((a) => r.actions.includes(a))
                .map((a) => (
                  <SmallButton key={a} label={t(TEXT[a].button)} variant={MAIN.includes(a) ? "primary" : a === "decline" ? "dangerOutline" : "outline"} loading={busy && a === "open"} disabled={busy} onPress={() => begin(a)} />
                ))}
            </View>
          ) : r.open ? (
            <Text style={[styles.body, { color: d.text2, textAlign: align, marginBottom: 14 }]}>{t(manages ? "brStopped" : "brReadOnly")}</Text>
          ) : null}

          {manages && (
            <>
              <SectionLabel style={styles.section}>{t("brPerson")}</SectionLabel>
              <Card style={styles.card}>
                <Fact label={t("brName")} value={r.contactName || t("brNotGiven")} />
                <Fact label={t("brHospital")} value={r.hospital || t("brNotGiven")} />
                <Fact label={t("brPhone")} value={r.contactPhone || t("brPhoneRemoved")} />
                <View style={[styles.buttons, { flexDirection: row, marginTop: 10 }]}>
                  {!!r.contactPhone && <SmallButton label={t("callRequester")} icon="phone" onPress={() => callNumber(r.contactPhone!)} />}
                  <MessageProviderButton kind="bloodbank_request" refId={r.id} as="org" height={40} />
                </View>
              </Card>
            </>
          )}

          {!!r.questions?.length && (
            <>
              <SectionLabel style={styles.section}>{t("brQuestions")}</SectionLabel>
              <Card style={styles.card}>
                {r.questions.map((q, i) => (
                  <View key={i} style={{ marginTop: i ? 12 : 0 }}>
                    <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{q.text}</Text>
                    <Text style={[styles.strong, { color: q.answer ? d.ink : d.muted, textAlign: align }]}>{q.answer || t(r.open && i === r.questions!.length - 1 ? "brNoAnswerYet" : "brNoAnswer")}</Text>
                  </View>
                ))}
              </Card>
            </>
          )}

          {heldBags.length > 0 && !action && (
            <>
              <SectionLabel style={styles.section}>{t("brHeldBags")}</SectionLabel>
              <Card style={styles.card}>
                {heldBags.map((b, i) => {
                  const exp = expiryView(b.expiresAt);
                  return (
                    <View key={b.id} style={{ marginTop: i ? 10 : 0 }}>
                      <Text style={[styles.strong, { color: d.ink, textAlign: align }]}>{bagName(b, t)}</Text>
                      <Text style={[styles.meta, { color: exp.urgent ? d.red : d.text2, marginTop: 0, textAlign: align }]}>{[componentName(b.component), b.reference, t(exp.key, { n: exp.n })].filter(Boolean).join(" · ")}</Text>
                    </View>
                  );
                })}
              </Card>
            </>
          )}

          {!!r.history?.length && (
            <>
              <SectionLabel style={styles.section}>{t("brHistory")}</SectionLabel>
              <Card style={styles.card}>
                <Steps steps={r.history} staff />
              </Card>
            </>
          )}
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
  head: { alignItems: "center", gap: 14 },
  title: { ...textStyle("h4") },
  label: { ...textStyle("label", "semibold"), marginBottom: 2 },
  body: { ...textStyle("body") },
  strong: { ...textStyle("body", "semibold") },
  meta: { ...textStyle("bodySmall"), marginTop: 4 },
  buttons: { flexWrap: "wrap", gap: 8 },
});
