import React, { useCallback, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { BottomInset } from "../../../src/components/StickyFooter";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../src/components/RequireAuth";
import { workspaceApi } from "../../../src/api/organizations";
import { staffBloodRequestApi, type BankReport } from "../../../src/api/bloodRequests";
import { errorCode } from "../../../src/organizations/wizard";
import { REPORT_DAYS, REPORT_REASON_KEY, spanText } from "../../../src/organizations/bloodRequests";
import { BankSheetPick } from "../../../src/organizations/BankFormParts";
import { BankCard, BankHeader, BankText, HeaderButton, useBankLook, PAGE_END } from "../../../src/organizations/BankKit";
import { BankChoice } from "../../../src/organizations/BankParts";
import { groupSign } from "../../../src/organizations/finder";
import { useStockText } from "../../../src/organizations/BloodStockParts";
import { Fact, LoadCard } from "../../../src/organizations/BloodRequestParts";

// How the bank did over the last days: requests and how they ended, and the bags.
function ReportScreen() {
  const { c, row } = useBankLook();
  const { t } = useStockText();
  const router = useRouter();
  const params = useLocalSearchParams<{ orgId: string; branchId?: string }>();
  const orgId = String(params.orgId);
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const [branchId, setBranchId] = useState(params.branchId ? String(params.branchId) : "");
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<BankReport | null>(null);
  const [state, setState] = useState<"loading" | "failed" | "gone">("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const wanted = useRef("");

  const load = useCallback(async () => {
    const mine = (wanted.current = `${branchId}|${days}`);
    try {
      const next = await staffBloodRequestApi.report(orgId, { branchId, days });
      if (wanted.current === mine) setData(next);
    } catch (e) {
      if (wanted.current !== mine) return;
      setData(null);
      setState(["NOT_FOUND", "NOT_ALLOWED", "NOT_YOUR_BRANCH"].includes(errorCode(e) ?? "") ? "gone" : "failed");
    }
  }, [orgId, branchId, days]);
  useFocusEffect(
    useCallback(() => {
      load();
      workspaceApi.branches(orgId).then((r) => setBranches(r.branches.map((b) => ({ id: b.id, name: b.name })))).catch(() => {});
    }, [load, orgId]),
  );
  const pick = (set: () => void) => {
    setData(null);
    setState("loading");
    set();
  };
  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/organization/org/[orgId]", params: { orgId, view: "more" } }));

  const r = data?.requests;
  const most = Math.max(1, ...(r?.groups ?? []).map((g) => g.n));
  const facts = (lines: [string, string | number, boolean?][]) => (
    <BankCard>
      {lines.map(([label, value, bad]) => <Fact key={label} label={label} value={String(value)} tone={bad ? c.maroonInk : undefined} />)}
    </BankCard>
  );
  const tile = (label: string, value: string) => (
    <BankCard style={styles.tile}>
      <BankText size="page" style={{ fontSize: 22 }}>{value}</BankText>
      <BankText size="small">{label}</BankText>
    </BankCard>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader title={t("reportTitle")} subtitle={branches.length > 1 ? branches.find((b) => b.id === branchId)?.name ?? t("allBranches") : undefined} onBack={goBack} right={branches.length > 1 && <HeaderButton icon="down" label={t("switchBranch")} onPress={() => setChoosing(true)} />} />
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <BankChoice options={REPORT_DAYS.map((n) => ({ id: String(n), label: t("lastDays", { n }) }))} value={String(days)} onSelect={(n) => Number(n) !== days && pick(() => setDays(Number(n)))} />
        {!data || !r ? (
          <LoadCard state={state} gone={t("brNotYours")} failed={t("couldntLoadReport")} onRetry={() => { setState("loading"); load(); }} />
        ) : (
          <>
            <BankText size="section">{t("barRequests")}</BankText>
            <View style={{ flexDirection: row, gap: 8 }}>
              {tile(t("reportReceived"), String(r.received))}
              {tile(t("reportAnswerTime"), r.medianAnswerMinutes === null ? "\u2013" : spanText(r.medianAnswerMinutes, t))}
            </View>
            <BankText size="small">{t(r.medianAnswerMinutes === null ? "reportNoAnswers" : "reportAnswerHint")}</BankText>
            {facts([
              [t("brCollected"), r.collected],
              [t("brNotProvided"), r.notProvided],
              [t("brNotAnswered"), r.notAnswered, r.notAnswered > 0],
              [t("brNotCollected"), r.notCollected],
              [t("brCancelled"), r.cancelled],
              [t("reportOpen"), r.open],
            ])}
            {r.notProvidedReasons.length > 0 && (
              <>
                <BankText size="section">{t("reportWhyNot")}</BankText>
                {facts(r.notProvidedReasons.map((x) => [t(REPORT_REASON_KEY[x.key] ?? "discardOther"), x.n]))}
              </>
            )}
            {r.groups.length > 0 && (
              <>
                <BankText size="section">{t("reportGroups")}</BankText>
                <BankCard style={{ gap: 14 }}>
                  {r.groups.map((g) => (
                    <View key={g.key} style={[styles.bar, { flexDirection: row }]} accessible accessibilityLabel={`${g.key}: ${g.n}`}>
                      <BankText size="strong" style={{ width: 40 }}>{groupSign(g.key)}</BankText>
                      <View style={[styles.track, { flexDirection: row, backgroundColor: c.plainTint }]}><View style={{ width: `${(100 * g.n) / most}%`, backgroundColor: c.maroon }} /></View>
                      <BankText size="small" style={styles.count}>{g.n}</BankText>
                    </View>
                  ))}
                </BankCard>
              </>
            )}
            <BankText size="section">{t("reportBags")}</BankText>
            {facts([
              [t("reportBagsIn"), data.bags.received],
              [t("reportBagsOut"), data.bags.issued],
              [t("reportBagsDiscarded"), data.bags.discarded],
              [t("reportBagsExpired"), data.bags.expired, data.bags.expired > 0],
            ])}
          </>
        )}
        <BottomInset />
      </ScrollView>
      {choosing && <BankSheetPick title={t("switchBranch")} options={[{ id: "", label: t("allBranches") }, ...branches.map((b) => ({ id: b.id, label: b.name }))]} value={branchId} onSelect={(id) => pick(() => setBranchId(id))} onClose={() => setChoosing(false)} />}
    </View>
  );
}

export default function BankReportRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <ReportScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: PAGE_END },
  tile: { flex: 1, gap: 2, padding: 14 },
  bar: { alignItems: "center", gap: 12, minHeight: 20 },
  track: { flex: 1, height: 12, borderRadius: 6, overflow: "hidden" },
  count: { width: 30, textAlign: "center" },
});
