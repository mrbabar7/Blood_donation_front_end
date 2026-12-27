import React, { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../../src/components/RequireAuth";
import Skeleton from "../../../../src/components/Skeleton";
import { openConversation } from "../../../../src/chat/openConversation";
import { useAlert } from "../../../../src/context/AlertContext";
import { useLanguage } from "../../../../src/context/LanguageContext";
import { dayMonth, lang } from "../../../../src/utils/lifecycleTime";
import { staffBloodRequestApi, type RequestBag, type StaffAction, type StaffRequestDetail } from "../../../../src/api/bloodRequests";
import { newIdempotencyKey } from "../../../../src/api/requests";
import { errorCode, errorMessage, fieldErrors } from "../../../../src/organizations/wizard";
import { agoView } from "../../../../src/organizations/workspace";
import { BLOOD_DECLINE_KEY, NOT_SURE, extendChoices, holdChoices, spanView, staffMark } from "../../../../src/organizations/bloodRequests";
import { DISCARD_REASON_KEY, actionKeys } from "../../../../src/organizations/bloodStock";
import { groupSign } from "../../../../src/organizations/finder";
import { useStockText } from "../../../../src/organizations/BloodStockParts";
import { BagCard, BagPicker, Fact, LoadCard, Steps, TimeLeft, callNumber, useBloodText, useLive } from "../../../../src/organizations/BloodRequestParts";
import { COMPONENT_TEXT } from "../../../../src/organizations/BloodBankFields";
import { BankButton, BankCard, BankHeader, BankPill, BankText, HeaderButton, useBankLook, whole } from "../../../../src/organizations/BankKit";
import { BagBox, BankChip, BankChoice, BankError, BankField, BankFooter, BankNote, useMoment } from "../../../../src/organizations/BankParts";
import { BankSheetPick } from "../../../../src/organizations/BankFormParts";

const TEXT: Record<StaffAction, { button: string; title: string; body?: string }> = {
  open: { button: "brOpen", title: "brOpen", body: "brOpenBody" },
  ask: { button: "brAsk", title: "brAskTitle", body: "brAskBody" },
  hold: { button: "brHold", title: "brHold" },
  ready: { button: "brMarkReady", title: "brMarkReadyTitle", body: "brMarkReadyBody" },
  change: { button: "brChangeBags", title: "brChangeTitle", body: "brChangeBody" },
  extend: { button: "brExtend", title: "brExtendTitle", body: "brExtendBody" },
  handover: { button: "brHandOver", title: "brHandOverTitle" },
  decline: { button: "brDecline", title: "brDeclineTitle", body: "brDeclineBody" },
};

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

const freshForm = ({ request: r, holdMinutes }: StaffRequestDetail): Form => ({ ...emptyForm, component: r.component === NOT_SURE ? "" : r.component, minutes: holdMinutes });

// One request, from the first look to the handover. While it waits, the page is where staff
// choose the bags to hold; every other step opens over it. Only the steps that are possible
// now are offered; the server decides which.
function RequestScreen() {
  const { c, row, isRTL } = useBankLook();
  const { t } = useStockText();
  const { language } = useLanguage();
  const { bags: bagCount, component: componentName } = useBloodText();
  const moment = useMoment();
  const router = useRouter();
  const alert = useAlert();
  const params = useLocalSearchParams<{ orgId: string; requestId: string }>();
  const orgId = String(params.orgId);
  const id = String(params.requestId);
  const [data, setData] = useState<StaffRequestDetail | null>(null);
  const [state, setState] = useState<"loading" | "failed" | "gone">("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [opened, setOpened] = useState<StaffAction | null>(null);
  const [timing, setTiming] = useState(false);
  const [form, setForm] = useState<Form>(emptyForm);
  const [free, setFree] = useState<{ bags: RequestBag[]; more: boolean } | "failed" | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const started = useRef(false);
  const keys = useRef(actionKeys(newIdempotencyKey)).current;

  const load = useCallback(async () => {
    try {
      const next = await staffBloodRequestApi.get(orgId, id);
      setData(next);
      if (!started.current) setForm(freshForm(next));
      started.current = true;
      // Someone else moved it on: a step that is no longer possible closes.
      setOpened((a) => (a && next.request.actions.includes(a) ? a : null));
    } catch (e) {
      setState(["NOT_FOUND", "NOT_ALLOWED", "NOT_YOUR_BRANCH"].includes(errorCode(e) ?? "") ? "gone" : "failed");
    }
  }, [orgId, id]);
  useLive(load);

  const r = data?.request;
  const action = opened ?? (r?.actions.includes("hold") ? "hold" : null);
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

  const begin = (a: StaffAction, part: Partial<Form> = {}) => {
    if (!data || !r) return;
    setErrors({});
    setFree(null);
    setForm({ ...freshForm(data), ...(a === "extend" ? { minutes: extendChoices(r, data.maxHoldMinutes)[0] ?? 0 } : {}), ...part });
    setOpened(a);
  };
  const close = useCallback(() => {
    if (busy) return;
    setErrors({});
    setOpened(null);
    if (data) setForm(freshForm(data));
  }, [busy, data]);
  // Going back from a step returns to the request, not to the list.
  useEffect(() => {
    if (!opened) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [opened, close]);

  const send = async (a: StaffAction, body: Record<string, unknown>) => {
    if (busy) return;
    setBusy(a);
    try {
      await staffBloodRequestApi.act(orgId, id, a, body, keys.keyFor(a, body));
      keys.done();
      setOpened(null);
      await load();
    } catch (e) {
      const fields = fieldErrors(e);
      const shown = ["question", "component", "minutes", "reason", "note", "code"].some((k) => fields[k]);
      setErrors(shown ? fields : {});
      if (!shown) alert(t("couldntSave"), errorMessage(e, t("tryAgain")));
      await load(); // someone else may have acted on it
      if (a === "hold" || a === "change") await loadBags();
    } finally {
      setBusy("");
    }
  };

  const message = async () => {
    if (busy) return;
    setBusy("message");
    await openConversation(router, "bloodbank_request", id, "org", (m) => alert(t("convCouldntOpen"), m), t("tryAgain"));
    setBusy("");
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
      <View style={{ flex: 1, backgroundColor: c.page }}>
        <BankHeader title={t("brRequest")} onBack={goBack} />
        <View style={styles.content}>
          <LoadCard state={state} gone={t("brNotYours")} onRetry={() => { setState("loading"); load(); }} />
        </View>
      </View>
    );

  const mark = staffMark(r.status);
  const manages = r.questions !== undefined;
  const optional = (key: string) => `${t(key)} (${t("optional")})`;
  const room = Math.max(0, r.units - (heldBags.length - form.outIds.length));
  const given = heldBags.length - form.outIds.length;
  const spans = (list: number[]) => list.map((m) => { const s = spanView(m); return { id: String(m), label: t(s.key, { n: s.n }), text: moment(new Date(Date.now() + m * 60000).toISOString(), true) }; });
  const after = (m: number) => moment(new Date(Date.now() + m * 60000).toISOString(), true);
  const why = r.status === "not_provided" ? t(BLOOD_DECLINE_KEY[r.closedReason] ?? "discardOther") : "";
  const name = r.contactName || t("brNoName");
  const sent = agoView(r.sentAt);
  const needed = r.urgency === "urgent" ? t("brNeededAsap") : t("brNeededOn", { date: dayMonth(r.neededOn, lang(language)) });
  const bagged = r.stage === "reservation" ? r.heldUnits : r.status === "collected" ? r.collectedUnits : r.units;

  const freeBags = (max: number) =>
    free === null ? (
      <Skeleton width="100%" height={66} />
    ) : free === "failed" ? (
      <BankButton label={t("tryAgain")} onPress={loadBags} />
    ) : !free.bags.length ? (
      <BankCard><BankText>{t("brNoFreeBags", { group: whole(groupSign(r.bloodGroup)) })}</BankText></BankCard>
    ) : (
      <BagPicker bags={free.bags} more={free.more} chosen={form.bagIds} onChange={(bagIds) => set({ bagIds })} max={max} />
    );

  const step = () => {
    switch (action) {
      case "ask":
        return <BankField label={t("brYourQuestion")} value={form.text} onChangeText={(text) => set({ text })} multiline maxLength={300} error={errors.question} />;
      case "hold":
        return (
          <>
            {r.component === NOT_SURE && <BankChoice label={t("componentLabel")} options={Object.keys(COMPONENT_TEXT).map((x) => ({ id: x, label: componentName(x) }))} value={component} onSelect={(x) => set({ component: x, bagIds: [] })} error={errors.component} />}
            {!!component && (
              <>
                <BankText size="section">{t("brChooseUnits")}</BankText>
                <BankText>{t("brChooseUnitsHint")}</BankText>
                {freeBags(r.units)}
                {form.bagIds.length > 0 && form.bagIds.length < r.units && <BankText size="small">{t("brFewerThanAsked", { n: r.units })}</BankText>}
                <BankError text={errors.bags} />
              </>
            )}
            <BankText size="section">{t("brHoldUntil")}</BankText>
            <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
              <BankChip on icon="clock" label={after(minutes)} onPress={() => setTiming(true)} />
              <BankChip label={t("brChangeTime")} onPress={() => setTiming(true)} />
            </View>
            {minutes === data.holdMinutes && <BankText size="small" color={c.muted}>{t("brUsualHold")}</BankText>}
            <BankError text={errors.minutes} />
            {form.bagIds.length > 0 && <BankNote tone="good" icon="shield" text={t(form.bagIds.length === 1 ? "brLeavesStockOne" : "brLeavesStock", { n: form.bagIds.length })} />}
            {timing && <BankSheetPick title={t("brHoldFor")} options={spans(holdChoices(data.holdMinutes, data.maxHoldMinutes))} value={String(minutes)} onSelect={(m) => set({ minutes: Number(m) })} onClose={() => setTiming(false)} />}
          </>
        );
      case "ready":
        return heldBags.map((b) => <BagCard key={b.id} bag={b} />);
      case "change":
        return (
          <>
            <BankText size="section">{t("brTakeOutWhich")}</BankText>
            <BagPicker bags={heldBags} chosen={form.outIds} onChange={(outIds) => set({ outIds, bagIds: form.bagIds.slice(0, Math.max(0, r.units - (heldBags.length - outIds.length))) })} />
            {form.outIds.length > 0 && (
              <>
                <BankChoice label={t("brWhereTo")} options={[{ id: "free", label: t("brBackToStock") }, { id: "testing", label: t("backToTesting") }, { id: "discarded", label: t("takeOut") }]} value={form.outTo} onSelect={(outTo) => set({ outTo, reason: "" })} />
                {form.outTo === "discarded" && <BankChoice label={t("takeOutReason")} options={Object.keys(DISCARD_REASON_KEY).map((x) => ({ id: x, label: t(DISCARD_REASON_KEY[x]) }))} value={form.reason} onSelect={(reason) => set({ reason })} error={errors.reason} />}
              </>
            )}
            <BankText size="section">{t("brAddWhich", { n: room })}</BankText>
            {room > 0 || form.bagIds.length > 0 ? freeBags(room) : <BankText>{t("brNoRoom")}</BankText>}
            <BankError text={errors.bags} />
            <BankField label={optional("noteLabel")} value={form.text} onChangeText={(text) => set({ text })} maxLength={300} />
          </>
        );
      case "extend": {
        const list = extendChoices(r, data.maxHoldMinutes);
        if (!list.length) return <BankText color={c.ink}>{t("brNoLonger")}</BankText>;
        return (
          <>
            <BankChoice label={t("brFromNow")} options={spans(list)} value={String(minutes)} onSelect={(m) => set({ minutes: Number(m) })} error={errors.minutes} />
            {!!minutes && <BankNote icon="clock" text={t("brCollectBy", { time: after(minutes) })} />}
          </>
        );
      }
      case "handover":
        return (
          <>
            {form.noCode ? (
              <BankField label={t("brHowChecked")} value={form.text} onChangeText={(text) => set({ text })} maxLength={300} error={errors.note} />
            ) : (
              <BankField label={t("brCode")} value={form.code} onChangeText={(x) => set({ code: x.replace(/[^0-9]/g, "") })} keyboardType="number-pad" maxLength={4} error={errors.code} />
            )}
            <BankText size="section">{t("brCheckBags")}</BankText>
            <BankText>{t("brCheckBagsHint")}</BankText>
            <BagPicker
              bags={heldBags}
              what={(b) => (b.bagNumber ? `${whole(groupSign(r.bloodGroup))} ${componentName(b.component).toLowerCase()}` : undefined)}
              chosen={heldBags.filter((b) => !form.outIds.includes(b.id)).map((b) => b.id)}
              onChange={(on) => set({ outIds: heldBags.filter((b) => !on.includes(b.id)).map((b) => b.id) })}
              onReport={r.actions.includes("change") ? (b) => begin("change", { outIds: [b.id], outTo: "discarded" }) : undefined}
            />
            <BankError text={errors.bags} />
            {form.outIds.length > 0 && <BankField label={t("brWhyNotGiven")} value={form.reason} onChangeText={(reason) => set({ reason })} maxLength={100} error={errors.reason} />}
            {given > 0 && <BankNote tone="warn" icon="warning" text={t(given === 1 ? "brCannotUndoOne" : "brCannotUndo", { n: given })} />}
            <BankButton kind="plain" label={t(form.noCode ? "brUseCode" : "brNoCode")} onPress={() => set({ noCode: !form.noCode, text: "", code: "" })} />
          </>
        );
      case "decline":
        return (
          <>
            <BankChoice label={t("brDeclineReason")} options={data.declineReasons.map((x) => ({ id: x, label: t(BLOOD_DECLINE_KEY[x] ?? "discardOther") }))} value={form.reason} onSelect={(reason) => set({ reason })} error={errors.reason} />
            <BankField label={form.reason === "other" ? t("brNoteForPerson") : optional("brNoteForPerson")} value={form.text} onChangeText={(text) => set({ text })} maxLength={300} error={errors.note} />
          </>
        );
      default:
        return null;
    }
  };

  const mainLabel = action === "hold" ? t(form.bagIds.length === 1 ? "brHoldOne" : form.bagIds.length ? "brHoldMany" : "brHold", { n: form.bagIds.length }) : action === "handover" ? t(given === 1 ? "brHandOverOne" : given ? "brHandOverMany" : "brHandOver", { n: given }) : action ? t(TEXT[action].button) : "";
  const next = opened ? null : (["ready", "handover"] as const).find((a) => r.actions.includes(a));
  const small = (["open", "ask", "change", "extend"] as const).filter((a) => r.actions.includes(a));

  const details = (
    <>
      {manages && (
        <BankCard style={{ gap: 6 }}>
          <BankText size="small">{t("brRequestedBy")}</BankText>
          <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
            <BankText size="card" style={{ flex: 1 }}>{name}</BankText>
            <HeaderButton icon="chat" maroon label={t("brMessagePerson")} onPress={message} />
            {!!r.contactPhone && <HeaderButton icon="phone" maroon label={t("callRequester")} onPress={() => callNumber(r.contactPhone!)} />}
          </View>
          <BankText>{r.contactPhone ? `${t("brPhoneGiven")}: ${whole(r.contactPhone.replace(/ /g, "\u00a0"))}` : t("brPhoneRemoved")}</BankText>
        </BankCard>
      )}
      {!r.open && (
        <BankCard>
          <Fact label={t("brClosedOn")} value={moment(r.closedAt)} />
          <Fact label={t("brReasonLabel")} value={why} />
          <Fact label={t("noteLabel")} value={r.closedNote} />
          {r.status === "collected" && <Fact label={t("brPersonChecked")} value={t(r.collectedBy === "code" ? "brCheckedCode" : "brCheckedOther")} />}
        </BankCard>
      )}
      {r.stage === "reservation" && (
        <BankCard style={{ gap: 4 }}>
          <BankText size="small">{t("brHeldUntil")}</BankText>
          <BankText size="card">{moment(r.holdUntil)}</BankText>
          <TimeLeft until={r.holdUntil} textKey="brToCollectBy" />
        </BankCard>
      )}
      {!!small.length && (
        <View style={{ flexDirection: row, flexWrap: "wrap", gap: 10 }}>
          {small.map((a) => <BankButton key={a} label={t(TEXT[a].button)} loading={busy === a} disabled={!!busy && busy !== a} onPress={() => (a === "open" ? send("open", {}) : begin(a))} style={styles.half} />)}
        </View>
      )}
      {!!r.questions?.length && (
        <>
          <BankText size="section">{t("brQuestions")}</BankText>
          <BankCard>
            {r.questions.map((q, i) => (
              <View key={i} style={{ gap: 2 }}>
                <BankText>{q.text}</BankText>
                <BankText size="place" color={q.answer ? c.ink : c.muted}>{q.answer || t(r.open && i === r.questions!.length - 1 ? "brNoAnswerYet" : "brNoAnswer")}</BankText>
              </View>
            ))}
          </BankCard>
        </>
      )}
      {r.open && !r.actions.length && <BankNote icon="shield" text={t(manages ? "brStopped" : "brReadOnly")} />}
      {heldBags.length > 0 && (
        <>
          <BankText size="section">{t("brHeldBags")}</BankText>
          {heldBags.map((b) => <BagCard key={b.id} bag={b} />)}
        </>
      )}
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader
        title={opened ? t(TEXT[opened].title) : t("brRequestNumber", { n: r.number })}
        subtitle={opened ? t("brRequestNumber", { n: r.number }) : sent ? t("brSentAgo", { ago: t(sent.key, { n: sent.n }) }) : undefined}
        onBack={opened ? close : goBack}
        right={<View style={styles.mark}><BankPill tone={mark.tone} icon={mark.tone === "amber" ? "clock" : undefined} label={t(mark.labelKey)} /></View>}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          key={opened ?? "request"}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        >
          <BagBox
            group={r.bloodGroup}
            title={componentName(r.heldComponent || r.component)}
            line={opened === "handover" ? t("brCollectedBy", { name }) : [needed, r.hospital].filter(Boolean).join(isRTL ? "، " : ", ")}
            pill={<BankPill tone="maroon" label={bagCount(bagged)} />}
          />
          {r.stage === "request" && !opened && <TimeLeft until={r.dueAt} textKey={r.status === "needs_info" ? "brToReply" : "brToAnswer"} />}
          {opened ? !!TEXT[opened].body && <BankText>{t(TEXT[opened].body!)}</BankText> : details}
          {step()}
          {!opened && !!r.history?.length && (
            <>
              <BankText size="section">{t("brHistory")}</BankText>
              <BankCard>
                <Steps steps={r.history} />
              </BankCard>
            </>
          )}
        </ScrollView>
        {(!!action || !!next) && !(action === "extend" && !minutes) && (
          <BankFooter>
            <View style={{ flexDirection: row, gap: 12 }}>
              {!opened && r.actions.includes("decline") && <BankButton kind="plain" label={t("brDecline")} disabled={!!busy} onPress={() => begin("decline")} />}
              {action ? (
                <BankButton kind="primary" label={mainLabel} loading={busy === action} disabled={!!busy && busy !== action} onPress={save} style={{ flex: 1 }} />
              ) : (
                <BankButton kind="primary" label={t(TEXT[next!].button)} disabled={!!busy} onPress={() => begin(next!)} style={{ flex: 1 }} />
              )}
            </View>
          </BankFooter>
        )}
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
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 20 },
  half: { flexGrow: 1, flexBasis: "45%" },
  mark: { maxWidth: 150, paddingHorizontal: 4 },
});
