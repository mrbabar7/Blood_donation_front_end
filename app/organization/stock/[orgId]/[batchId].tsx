import React, { useCallback, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../../src/components/RequireAuth";
import { Card, DetailHeader, FormField, SectionLabel, SmallButton } from "../../../../src/components/DesignKit";
import Icon from "../../../../src/components/Icon";
import Skeleton from "../../../../src/components/Skeleton";
import { useDesign } from "../../../../src/theme/redesign";
import { textStyle } from "../../../../src/theme/typography";
import { useAlert } from "../../../../src/context/AlertContext";
import { bloodStockApi, type Bag, type BagState, type BagStep, type Batch, type BatchAction, type StockOverview } from "../../../../src/api/bloodStock";
import { newIdempotencyKey } from "../../../../src/api/requests";
import { errorCode, errorMessage, fieldErrors, formatWhen, isoToDisplayDate } from "../../../../src/organizations/wizard";
import { BAG_STATE_KEY, DISCARD_REASON_KEY, SOURCE_KEY, actionKeys, expiryView } from "../../../../src/organizations/bloodStock";
import { Chips, ErrorText, useStockText } from "../../../../src/organizations/BloodStockParts";
import { useOptionNames } from "../../../../src/organizations/BloodBankFields";

// Which bags each action can take.
const TAKES: Record<BatchAction, BagState[]> = { clear: ["testing"], "back-to-testing": ["free"], discard: ["testing", "free"], transfer: ["testing", "free"] };
const TEXT: Record<BatchAction, { button: string; title: string; body: string }> = {
  clear: { button: "clearBags", title: "clearTitle", body: "clearBody" },
  "back-to-testing": { button: "backToTesting", title: "backToTestingTitle", body: "backToTestingBody" },
  discard: { button: "takeOut", title: "takeOutTitle", body: "takeOutBody" },
  transfer: { button: "moveToBranch", title: "moveTitle", body: "moveBody" },
};

// One batch, bag by bag. Staff tick the bags they mean and choose what happened to them.
function BatchScreen() {
  const d = useDesign();
  const { t, align, row, start } = useStockText();
  const names = useOptionNames();
  const router = useRouter();
  const alert = useAlert();
  const params = useLocalSearchParams<{ orgId: string; batchId: string; added?: string }>();
  const orgId = String(params.orgId);
  const batchId = String(params.batchId);
  const [data, setData] = useState<{ batch: Batch; units: Bag[] } | null>(null);
  const [stock, setStock] = useState<StockOverview | null>(null);
  const [state, setState] = useState<"loading" | "failed" | "gone">("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [action, setAction] = useState<BatchAction | null>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [toBranchId, setToBranchId] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<{ id: string; steps: BagStep[] | null; failed?: boolean } | null>(null);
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
  const bagLabel = (u: Bag) => u.bagNumber || t("bagNumberShort", { n: u.number });
  // An action is offered only when it fits every chosen bag.
  const offered = (Object.keys(TAKES) as BatchAction[]).filter((a) => picked.length > 0 && picked.every((u) => TAKES[a].includes(u.state)) && (a !== "transfer" || others.length > 0));

  const begin = (a: BatchAction) => {
    setAction(a);
    setReason("");
    setNote("");
    setErrors({});
    setToBranchId(others.length === 1 ? others[0].id : "");
  };
  const toggle = (u: Bag) => {
    setAction(null);
    setChosen((ids) => (ids.includes(u.id) ? ids.filter((x) => x !== u.id) : [...ids, u.id]));
  };
  const chooseAll = (s: BagState) => {
    setAction(null);
    const ids = bags.filter((u) => u.state === s).map((u) => u.id);
    setChosen(picked.length === ids.length && picked.every((u) => u.state === s) ? [] : ids);
  };
  const openHistory = async (u: Bag) => {
    if (history?.id === u.id && !history.failed) return setHistory(null);
    setHistory({ id: u.id, steps: null });
    try {
      const steps = await bloodStockApi.bagHistory(orgId, u.id);
      setHistory((h) => (h?.id === u.id ? { id: u.id, steps } : h));
    } catch {
      setHistory((h) => (h?.id === u.id ? { id: u.id, steps: null, failed: true } : h));
    }
  };

  const save = async () => {
    if (!action || busy || !picked.length) return;
    const local: Record<string, string> = {};
    if (action === "discard" && !reason) local.reason = "chooseReason";
    if (action === "discard" && reason === "other" && !note.trim()) local.note = t("writeWhatHappened");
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
      setHistory(null);
      await load();
    } catch (e) {
      const fields = fieldErrors(e);
      setErrors(fields);
      if (!fields.reason && !fields.note && !fields.toBranchId) {
        alert(t("couldntSave"), errorMessage(e, t("tryAgain")));
        await load(); // someone else may have changed these bags
      }
    } finally {
      setBusy(false);
    }
  };

  if (!data || !batch)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("batchTitle")} onBack={goBack} />
        <View style={styles.content}>
          <Card style={styles.card}>
            {state === "loading" ? (
              <>
                <Skeleton width="50%" height={18} style={{ marginBottom: 10 }} />
                <Skeleton width="90%" height={60} />
              </>
            ) : (
              <>
                <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{t(state === "gone" ? "batchGone" : "couldntLoadStock")}</Text>
                {state === "failed" && <SmallButton label={t("tryAgain")} onPress={() => { setState("loading"); load(); }} style={{ marginTop: 12, alignSelf: start }} />}
              </>
            )}
          </Card>
        </View>
      </View>
    );

  const exp = expiryView(batch.expiresAt);
  const fact = (label: string, value: string, tone?: string) =>
    value ? (
      <View style={[styles.fact, { flexDirection: row }]}>
        <Text style={[styles.meta, { color: d.text2, marginTop: 0, flex: 1, textAlign: align }]}>{label}</Text>
        <Text style={[styles.factValue, { color: tone ?? d.ink, flex: 1.4, textAlign: align }]}>{value}</Text>
      </View>
    ) : null;
  const stateColor: Record<BagState, string> = { free: d.okText, testing: "#B26A00", held: d.garnetInk, issued: d.text2, expired: d.red, discarded: d.text2, transferred: d.text2 };
  const groups = (["testing", "free"] as const).filter((s) => bags.some((u) => u.state === s));

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={`${batch.bloodGroup} · ${names.component(batch.component)}`} subtitle={branchName(batch.branchId)} onBack={goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        >
          {params.added === "1" && canUpdate && batch.counts.testing === batch.unitsReceived && (
            <View style={[styles.banner, { flexDirection: row, backgroundColor: d.okBg }]}>
              <Icon symbol="checkCircle" size={18} color={d.okIcon} />
              <Text style={[styles.meta, { flex: 1, marginTop: 0, color: d.ink, textAlign: align }]}>{t("batchAdded")}</Text>
            </View>
          )}
          <Card style={styles.card}>
            {fact(t("expiresOnShort"), `${isoToDisplayDate(batch.expiresOn)}${batch.expiresTime ? `, ${batch.expiresTime}` : ""} (${t(exp.key, { n: exp.n })})`, exp.urgent ? d.red : undefined)}
            {fact(t("collectedOnLabel"), isoToDisplayDate(batch.collectedOn))}
            {fact(t("numberOfBags"), String(batch.unitsReceived))}
            {fact(t("sourceLabel"), `${t(SOURCE_KEY[batch.source] ?? "sourceOther")}${batch.sourceName ? `: ${batch.sourceName}` : ""}`)}
            {fact(t("batchReference"), batch.reference)}
            {fact(t("noteLabel"), batch.note)}
            {fact(t("addedOn"), formatWhen(batch.receivedAt))}
          </Card>

          <SectionLabel style={styles.section}>{t("bagsTitle")}</SectionLabel>
          {canUpdate && movable.length > 0 && (
            <>
              <Text style={[styles.meta, { color: d.text2, textAlign: align, marginTop: 0, marginBottom: 10 }]}>{t("chooseBagsHint")}</Text>
              <View style={[styles.buttons, { flexDirection: row }]}>
                {groups.map((s) => (
                  <SmallButton key={s} label={t(s === "testing" ? "chooseAllTesting" : "chooseAllReady", { n: bags.filter((u) => u.state === s).length })} onPress={() => chooseAll(s)} />
                ))}
              </View>
            </>
          )}

          {picked.length > 0 && (
            <Card style={[styles.card, { borderColor: d.garnetInk }]}>
              <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{action ? t(TEXT[action].title, { n: picked.length }) : t("bagsChosen", { n: picked.length })}</Text>
              {!action ? (
                <View style={[styles.buttons, { flexDirection: row, marginTop: 12, marginBottom: 0 }]}>
                  {offered.map((a) => (
                    <SmallButton key={a} label={t(TEXT[a].button)} variant={a === "clear" ? "primary" : a === "discard" ? "dangerOutline" : "outline"} onPress={() => begin(a)} />
                  ))}
                  <SmallButton label={t("chooseNone")} onPress={() => setChosen([])} />
                </View>
              ) : (
                <>
                  <Text style={[styles.body, { color: d.text2, textAlign: align, marginTop: 6 }]}>{t(TEXT[action].body)}</Text>
                  {action === "discard" && (
                    <View style={{ marginTop: 14 }}>
                      <Chips label={t("takeOutReason")} options={(stock?.discardReasons ?? []).map((r) => ({ id: r, label: t(DISCARD_REASON_KEY[r] ?? "discardOther") }))} value={reason} onSelect={(r) => { setReason(r); setErrors({}); }} error={errors.reason} />
                    </View>
                  )}
                  {action === "transfer" && (
                    <View style={{ marginTop: 14 }}>
                      <Chips label={t("transferTo")} options={others.map((b) => ({ id: b.id, label: b.name }))} value={toBranchId} onSelect={(id) => { setToBranchId(id); setErrors({}); }} error={errors.toBranchId} />
                    </View>
                  )}
                  <View style={{ height: 14 }} />
                  <FormField label={action === "discard" && reason === "other" ? t("whatHappened") : `${t("noteLabel")} (${t("optional")})`} value={note} onChangeText={setNote} maxLength={300} error={errors.note} />
                  <View style={[styles.buttons, { flexDirection: row, marginTop: 16, marginBottom: 0 }]}>
                    <SmallButton label={t("cancel")} disabled={busy} onPress={() => setAction(null)} />
                    <SmallButton label={t(TEXT[action].button)} variant={action === "discard" ? "red" : "primary"} loading={busy} onPress={save} />
                  </View>
                </>
              )}
            </Card>
          )}

          <Card style={[styles.card, { paddingVertical: 4 }]}>
            {bags.map((u, i) => {
              const may = canUpdate && (u.state === "testing" || u.state === "free");
              const on = chosen.includes(u.id);
              const open = history?.id === u.id;
              return (
                <View key={u.id} style={{ borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: d.divider }}>
                  <View style={[styles.bagRow, { flexDirection: row }]}>
                    <Pressable
                      onPress={() => toggle(u)}
                      disabled={!may}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on, disabled: !may }}
                      accessibilityLabel={`${bagLabel(u)}, ${t(BAG_STATE_KEY[u.state])}`}
                      style={[styles.pick, { flexDirection: row }]}
                    >
                      {may && (
                        <View style={[styles.box, { borderColor: on ? d.garnetInk : d.muted, backgroundColor: on ? d.garnet : "transparent" }]}>
                          {on && <Icon symbol="check" size={14} color="#FFFFFF" />}
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.bagName, { color: d.ink, textAlign: align }]}>{bagLabel(u)}</Text>
                        <Text style={[styles.meta, { color: stateColor[u.state], marginTop: 0, textAlign: align }]}>
                          {t(BAG_STATE_KEY[u.state])}
                          {u.state === "discarded" && DISCARD_REASON_KEY[u.reason] ? `: ${t(DISCARD_REASON_KEY[u.reason])}` : ""}
                        </Text>
                      </View>
                    </Pressable>
                    <Pressable onPress={() => openHistory(u)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${t("bagHistory")}, ${bagLabel(u)}`} style={styles.historyButton}>
                      <Icon symbol="history" size={20} color={open ? d.garnetInk : d.text2} />
                    </Pressable>
                  </View>
                  {open && (
                    <View style={{ paddingBottom: 12 }}>
                      {history.failed ? (
                        <>
                          <ErrorText text={t("couldntLoadStock")} />
                          <SmallButton label={t("tryAgain")} height={36} onPress={() => openHistory(u)} style={{ marginTop: 8, alignSelf: start }} />
                        </>
                      ) : !history.steps ? (
                        <Skeleton width="70%" height={12} />
                      ) : (
                        history.steps.map((s, k) => (
                          <Text key={k} style={[styles.meta, { color: d.text2, textAlign: align }]}>
                            {formatWhen(s.at)} · {t(BAG_STATE_KEY[s.to] ?? "stockChanged")} · {s.byStaff ? s.by || t("someone") : t("automatic")}
                            {s.branchId !== batch.branchId ? ` · ${branchName(s.branchId)}` : ""}
                            {DISCARD_REASON_KEY[s.reason] ? ` · ${t(DISCARD_REASON_KEY[s.reason])}` : ""}
                            {s.note ? ` · ${s.note}` : ""}
                          </Text>
                        ))
                      )}
                    </View>
                  )}
                </View>
              );
            })}
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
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
  content: { padding: 20, paddingBottom: 48 },
  section: { marginTop: 8, marginBottom: 8 },
  card: { marginBottom: 12, padding: 18 },
  title: { ...textStyle("h4") },
  body: { ...textStyle("body") },
  meta: { ...textStyle("bodySmall"), marginTop: 4 },
  fact: { gap: 10, paddingVertical: 5, alignItems: "flex-start" },
  factValue: { ...textStyle("body", "semibold") },
  banner: { alignItems: "center", gap: 10, borderRadius: 14, padding: 14, marginBottom: 12 },
  buttons: { flexWrap: "wrap", gap: 8, marginBottom: 12 },
  bagRow: { alignItems: "center" },
  pick: { flex: 1, alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 8 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  bagName: { ...textStyle("body", "semibold") },
  historyButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
