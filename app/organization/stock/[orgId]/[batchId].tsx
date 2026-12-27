import React, { useCallback, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../../src/components/RequireAuth";
import LifecycleSheet from "../../../../src/components/LifecycleSheet";
import Skeleton from "../../../../src/components/Skeleton";
import { useAlert } from "../../../../src/context/AlertContext";
import { bloodStockApi, type Bag, type BagState, type BagStep, type Batch, type BatchAction, type StockOverview } from "../../../../src/api/bloodStock";
import { newIdempotencyKey } from "../../../../src/api/requests";
import { errorCode, errorMessage, fieldErrors } from "../../../../src/organizations/wizard";
import { BAG_STATE_KEY, BAG_TONE, DISCARD_REASON_KEY, SOURCE_KEY, actionKeys, batchMark } from "../../../../src/organizations/bloodStock";
import { useFullDay } from "../../../../src/organizations/BankFormParts";
import { BankButton, BankCard, BankHeader, BankPill, BankText, HeaderButton, useBankLook, whole } from "../../../../src/organizations/BankKit";
import { BagBox, BankChip, BankChoice, BankField, BankFooter, BankNote, useMoment } from "../../../../src/organizations/BankParts";
import { CheckBox, Fact, LoadCard, useBatchText, useBloodText } from "../../../../src/organizations/BloodRequestParts";
import { useStockText } from "../../../../src/organizations/BloodStockParts";
import { useOptionNames } from "../../../../src/organizations/BloodBankFields";
import { useBackStep } from "../../../../src/organizations/useBackStep";

// Which bags each action can take.
const TAKES: Record<BatchAction, BagState[]> = { clear: ["testing"], "back-to-testing": ["free"], discard: ["testing", "free"], transfer: ["testing", "free"] };
const TEXT: Record<BatchAction, { button: string; title: string; body: string }> = {
  clear: { button: "clearBags", title: "clearBags", body: "clearBody" },
  "back-to-testing": { button: "backToTesting", title: "backToTesting", body: "backToTestingBody" },
  discard: { button: "takeOut", title: "takeOut", body: "takeOutBody" },
  transfer: { button: "moveToBranch", title: "moveToBranch", body: "moveBody" },
};
const SHOWN = 20;

// One batch, bag by bag. Staff tick the bags they mean and choose what happened to them.
function BatchScreen() {
  const { c, row, isRTL } = useBankLook();
  const { t } = useStockText();
  const names = useOptionNames();
  const { bags: bagCount } = useBloodText();
  const batchText = useBatchText();
  const fullDay = useFullDay();
  const moment = useMoment();
  const router = useRouter();
  const alert = useAlert();
  const params = useLocalSearchParams<{ orgId: string; batchId: string; added?: string }>();
  const orgId = String(params.orgId);
  const batchId = String(params.batchId);
  const [data, setData] = useState<{ batch: Batch; units: Bag[] } | null>(null);
  const [stock, setStock] = useState<StockOverview | null>(null);
  const [state, setState] = useState<"loading" | "failed" | "gone">("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [all, setAll] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [action, setAction] = useState<BatchAction | null>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [toBranchId, setToBranchId] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<{ bag: Bag; steps: BagStep[] | null; failed?: boolean } | null>(null);
  const keys = useRef(actionKeys(newIdempotencyKey)).current;

  const load = useCallback(async () => {
    try {
      const [next, overview] = await Promise.all([bloodStockApi.batch(orgId, batchId), bloodStockApi.overview(orgId)]);
      setData(next);
      setStock(overview);
      // A bag that changed in the meantime is no longer chosen.
      setChosen((ids) => ids.filter((id) => next.units.some((u) => u.id === id && ["testing", "free"].includes(u.state))));
    } catch (e) {
      setState(errorCode(e) === "NOT_FOUND" ? "gone" : "failed");
    }
  }, [orgId, batchId]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/organization/stock/[orgId]", params: { orgId } }));
  const batch = data?.batch;
  const bags = data?.units ?? [];
  const here = stock?.branches.find((b) => b.id === batch?.branchId);
  const canUpdate = !!here?.canUpdate;
  const others = (stock?.branches ?? []).filter((b) => b.canUpdate && b.id !== batch?.branchId);
  const branchName = (id: string) => stock?.branches.find((b) => b.id === id)?.name ?? t("anotherBranch");
  const movable = bags.filter((u) => u.state === "testing" || u.state === "free");
  const picked = movable.filter((u) => chosen.includes(u.id));
  const bagName = (u: Bag) => t("brUnitName", { n: whole(u.bagNumber || String(u.number)) });
  // An action is offered only when it fits every chosen bag.
  const offered = (Object.keys(TAKES) as BatchAction[]).filter((a) => picked.length > 0 && picked.every((u) => TAKES[a].includes(u.state)) && (a !== "transfer" || others.length > 0));

  const begin = (a: BatchAction) => {
    setAction(a);
    setReason("");
    setNote("");
    setErrors({});
    setToBranchId(others.length === 1 ? others[0].id : "");
  };
  // Going back from a step returns to the batch, not to the list.
  const close = () => !busy && setAction(null);
  useBackStep(!!action, close);

  const toggle = (u: Bag) => setChosen((ids) => (ids.includes(u.id) ? ids.filter((x) => x !== u.id) : [...ids, u.id]));
  const idsIn = (s: BagState) => bags.filter((u) => u.state === s).map((u) => u.id);
  const allOf = (s: BagState) => picked.length > 0 && picked.length === idsIn(s).length && picked.every((u) => u.state === s);
  const openHistory = async (bag: Bag) => {
    setHistory({ bag, steps: null });
    try {
      const steps = await bloodStockApi.bagHistory(orgId, bag.id);
      setHistory((h) => (h?.bag.id === bag.id ? { bag, steps } : h));
    } catch {
      setHistory((h) => (h?.bag.id === bag.id ? { bag, steps: null, failed: true } : h));
    }
  };

  const save = async () => {
    if (!action || busy || !picked.length) return;
    const local: Record<string, string> = {};
    if (action === "discard" && !reason) local.reason = "chooseReason";
    if (action === "discard" && reason === "other" && !note.trim()) local.note = "writeWhatHappened";
    if (action === "transfer" && !toBranchId) local.toBranchId = "chooseBranch";
    setErrors(local);
    if (Object.keys(local).length) return;
    const body: Record<string, unknown> = { unitIds: picked.map((u) => u.id).sort(), note: note.trim() };
    if (action === "discard") body.reason = reason;
    if (action === "transfer") body.toBranchId = toBranchId;
    setBusy(true);
    try {
      await bloodStockApi.act(orgId, batchId, action, body, keys.keyFor(action, body));
      keys.done();
      setAction(null);
      setChosen([]);
      await load();
    } catch (e) {
      const fields = fieldErrors(e);
      setErrors(fields);
      if (!fields.reason && !fields.note && !fields.toBranchId) {
        alert(t("couldntSave"), errorMessage(e, t("tryAgain")));
        setAction(null);
        await load(); // someone else may have changed these bags
      }
    } finally {
      setBusy(false);
    }
  };

  if (!data || !batch)
    return (
      <View style={{ flex: 1, backgroundColor: c.page }}>
        <BankHeader title={t("batchTitle")} onBack={goBack} />
        <View style={styles.content}>
          <LoadCard state={state} gone={t("batchGone")} failed={t("couldntLoadStock")} onRetry={() => { setState("loading"); load(); }} />
        </View>
      </View>
    );

  const mark = batchMark(batch);
  const title = batch.reference ? t("batchNamed", { batch: whole(batch.reference) }) : t("batchTitle");
  const groups = (["testing", "free"] as const).filter((s) => idsIn(s).length > 0);
  const shown = all ? bags : bags.filter((u, i) => i < SHOWN || chosen.includes(u.id));
  const comma = isRTL ? "، " : ", ";

  const bagRow = (u: Bag) => {
    const may = canUpdate && (u.state === "testing" || u.state === "free");
    const on = chosen.includes(u.id);
    const label = t(BAG_STATE_KEY[u.state]);
    return (
      <View key={u.id} style={[styles.bag, { flexDirection: row, backgroundColor: c.surface, borderColor: on ? c.maroonInk : c.line }]}>
        <Pressable onPress={() => toggle(u)} disabled={!may} accessibilityRole={may ? "checkbox" : undefined} accessibilityState={may ? { checked: on } : undefined} accessibilityLabel={`${bagName(u)}, ${label}`} style={({ pressed }) => [styles.face, { flexDirection: row, opacity: pressed ? 0.7 : 1 }]}>
          {may && <CheckBox on={on} />}
          <View style={{ flex: 1 }}>
            <BankText size="strong">{bagName(u)}</BankText>
            {u.state === "discarded" && !!DISCARD_REASON_KEY[u.reason] && <BankText size="small">{t(DISCARD_REASON_KEY[u.reason])}</BankText>}
          </View>
          <BankPill tone={BAG_TONE[u.state]} label={label} />
        </Pressable>
        <HeaderButton icon="clock" label={`${t("bagHistory")}, ${bagName(u)}`} onPress={() => openHistory(u)} />
      </View>
    );
  };

  const box = <BagBox group={batch.bloodGroup} title={names.component(batch.component)} line={action ? picked.map(bagName).slice(0, 4).join(comma) + (picked.length > 4 ? ` ${t("attMore", { n: picked.length - 4 })}` : "") : batchText(batch)} pill={action ? <BankPill tone="maroon" label={bagCount(picked.length)} /> : <BankPill tone={mark.tone} icon={mark.icon} label={t(mark.key, { n: mark.n })} />} />;

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader title={action ? t(TEXT[action].title) : title} subtitle={action ? title : branchName(batch.branchId)} onBack={action ? close : goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView key={action ?? "batch"} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
          {params.added === "1" && !action && canUpdate && batch.counts.testing === batch.unitsReceived && <BankNote tone="good" icon="check" text={t("batchAdded")} />}
          {box}
          {action ? (
            <>
              {action === "discard" ? <BankNote tone="warn" icon="warning" text={t(TEXT[action].body)} /> : <BankText>{t(TEXT[action].body)}</BankText>}
              {action === "discard" && <BankChoice label={t("takeOutReason")} options={(stock?.discardReasons ?? []).map((r) => ({ id: r, label: t(DISCARD_REASON_KEY[r] ?? "discardOther") }))} value={reason} onSelect={(r) => { setReason(r); setErrors({}); }} error={errors.reason} />}
              {action === "transfer" && <BankChoice label={t("transferTo")} options={others.map((b) => ({ id: b.id, label: b.name }))} value={toBranchId} onSelect={(id) => { setToBranchId(id); setErrors({}); }} error={errors.toBranchId} />}
              <BankField label={action === "discard" && reason === "other" ? t("whatHappened") : `${t("noteLabel")} (${t("optional")})`} value={note} onChangeText={setNote} maxLength={300} error={errors.note} />
            </>
          ) : (
            <>
              <BankCard>
                <Fact label={t("expiresOnShort")} value={`${fullDay(batch.expiresOn)}${batch.expiresTime ? `${comma}${whole(batch.expiresTime)}` : ""}`} tone={mark.tone === "amber" ? c.maroonInk : undefined} />
                <Fact label={t("collectedOnLabel")} value={fullDay(batch.collectedOn)} />
                <Fact label={t("unitsReceived")} value={String(batch.unitsReceived)} />
                <Fact label={t("sourceLabel")} value={`${t(SOURCE_KEY[batch.source] ?? "sourceOther")}${batch.sourceName ? `: ${batch.sourceName}` : ""}`} />
                <Fact label={t("noteLabel")} value={batch.note} />
              </BankCard>
              <BankText size="section">{t("unitsTitle")}</BankText>
              {canUpdate && movable.length > 0 && (
                <>
                  <BankText>{t("chooseUnitsHint")}</BankText>
                  <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
                    {groups.map((s) => <BankChip key={s} on={allOf(s)} label={t(s === "testing" ? "chooseAllTesting" : "chooseAllFree", { n: idsIn(s).length })} onPress={() => setChosen(allOf(s) ? [] : idsIn(s))} />)}
                  </View>
                </>
              )}
              {shown.map(bagRow)}
              {shown.length < bags.length && <BankButton label={t("brShowAllBags", { n: bags.length })} onPress={() => setAll(true)} />}
            </>
          )}
        </ScrollView>
        {action ? (
          <BankFooter>
            <BankButton kind="primary" label={`${t(TEXT[action].button)}: ${bagCount(picked.length)}`} loading={busy} onPress={save} />
          </BankFooter>
        ) : picked.length > 0 ? (
          <BankFooter>
            <View style={{ gap: 10 }}>
              <BankText size="strong" accessibilityLiveRegion="polite">{t("unitsChosen", { units: bagCount(picked.length) })}</BankText>
              <View style={{ flexDirection: row, flexWrap: "wrap", gap: 10 }}>
                {offered.map((a) => <BankButton key={a} kind={a === "clear" ? "primary" : "outline"} label={t(TEXT[a].button)} onPress={() => begin(a)} style={styles.half} />)}
              </View>
            </View>
          </BankFooter>
        ) : null}
      </KeyboardAvoidingView>
      {!!history && (
        <LifecycleSheet visible onClose={() => setHistory(null)} testID="bag-history">
          <BankText size="header">{bagName(history.bag)}</BankText>
          <BankCard>
            {history.failed ? (
              <>
                <BankText color={c.ink}>{t("couldntLoadStock")}</BankText>
                <BankButton label={t("tryAgain")} onPress={() => openHistory(history.bag)} />
              </>
            ) : !history.steps ? (
              <Skeleton width="70%" height={16} />
            ) : (
              [...history.steps].reverse().map((s, i) => (
                <View key={i} style={{ gap: 1 }}>
                  <BankText size="place">{t(BAG_STATE_KEY[s.to] ?? "stockChanged")}</BankText>
                  <BankText size="small" color={c.muted}>
                    {[moment(s.at), s.byStaff ? s.by || t("someone") : t("automatic"), s.branchId !== batch.branchId ? branchName(s.branchId) : "", DISCARD_REASON_KEY[s.reason] ? t(DISCARD_REASON_KEY[s.reason]) : "", s.note].filter(Boolean).join(" · ")}
                  </BankText>
                </View>
              ))
            )}
          </BankCard>
        </LifecycleSheet>
      )}
    </View>
  );
}

export default function BatchRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <BatchScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 24 },
  bag: { alignItems: "center", borderWidth: 1, borderRadius: 14, paddingHorizontal: 14 },
  face: { flex: 1, alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 8 },
  half: { flexGrow: 1, flexBasis: "45%" },
});
