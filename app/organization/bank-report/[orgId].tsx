import React, { useCallback, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../src/components/RequireAuth";
import { Card, DetailHeader, SectionLabel } from "../../../src/components/DesignKit";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { workspaceApi } from "../../../src/api/organizations";
import { staffBloodRequestApi, type BankReport } from "../../../src/api/bloodRequests";
import { errorCode } from "../../../src/organizations/wizard";
import { REPORT_DAYS, REPORT_REASON_KEY, spanText } from "../../../src/organizations/bloodRequests";
import { Chips, useStockText } from "../../../src/organizations/BloodStockParts";
import { Fact, LoadCard } from "../../../src/organizations/BloodRequestParts";

// How the bank did over the last days: requests and how they ended, and the bags.
function ReportScreen() {
  const d = useDesign();
  const { t, align, row } = useStockText();
  const router = useRouter();
  const params = useLocalSearchParams<{ orgId: string; branchId?: string }>();
  const orgId = String(params.orgId);
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const [branchId, setBranchId] = useState(params.branchId ? String(params.branchId) : "");
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<BankReport | null>(null);
  const [state, setState] = useState<"loading" | "failed" | "gone">("loading");
  const [refreshing, setRefreshing] = useState(false);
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
  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("reportTitle")} onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <Chips options={REPORT_DAYS.map((n) => ({ id: String(n), label: t("lastDays", { n }) }))} value={String(days)} onSelect={(n) => Number(n) !== days && pick(() => setDays(Number(n)))} />
        {branches.length > 1 && <Chips options={[{ id: "", label: t("allBranches") }, ...branches.map((b) => ({ id: b.id, label: b.name }))]} value={branchId} onSelect={(id) => id !== branchId && pick(() => setBranchId(id))} />}
        <View style={{ height: 18 }} />
        {!data || !r ? (
          <LoadCard state={state} gone={t("brNotYours")} failed={t("couldntLoadReport")} onRetry={() => { setState("loading"); load(); }} />
        ) : (
          <>
            <SectionLabel style={styles.section}>{t("barRequests")}</SectionLabel>
            <Card style={styles.card}>
              <Fact label={t("reportReceived")} value={String(r.received)} />
              <Fact label={t("reportAnswerTime")} value={r.medianAnswerMinutes === null ? t("reportNoAnswers") : spanText(r.medianAnswerMinutes, t)} />
              {r.medianAnswerMinutes !== null && <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{t("reportAnswerHint")}</Text>}
            </Card>
            <Card style={styles.card}>
              <Fact label={t("brCollected")} value={String(r.collected)} />
              <Fact label={t("brNotProvided")} value={String(r.notProvided)} />
              <Fact label={t("brNotAnswered")} value={String(r.notAnswered)} tone={r.notAnswered ? d.red : undefined} />
              <Fact label={t("brNotCollected")} value={String(r.notCollected)} />
              <Fact label={t("brCancelled")} value={String(r.cancelled)} />
              <Fact label={t("reportOpen")} value={String(r.open)} />
            </Card>
            {r.notProvidedReasons.length > 0 && (
              <>
                <SectionLabel style={styles.section}>{t("reportWhyNot")}</SectionLabel>
                <Card style={styles.card}>
                  {r.notProvidedReasons.map((x) => <Fact key={x.key} label={t(REPORT_REASON_KEY[x.key] ?? "discardOther")} value={String(x.n)} />)}
                </Card>
              </>
            )}
            {r.groups.length > 0 && (
              <>
                <SectionLabel style={styles.section}>{t("reportGroups")}</SectionLabel>
                <Card style={styles.card}>
                  {r.groups.map((g) => (
                    <View key={g.key} style={[styles.bar, { flexDirection: row }]} accessible accessibilityLabel={`${g.key}: ${g.n}`}>
                      <Text style={[styles.group, { color: d.ink, textAlign: align }]}>{g.key}</Text>
                      <View style={[styles.track, { flexDirection: row, backgroundColor: d.track }]}><View style={{ width: `${(100 * g.n) / most}%`, backgroundColor: d.garnet }} /></View>
                      <Text style={[styles.count, { color: d.ink }]}>{g.n}</Text>
                    </View>
                  ))}
                </Card>
              </>
            )}
            <SectionLabel style={styles.section}>{t("reportBags")}</SectionLabel>
            <Card style={styles.card}>
              <Fact label={t("reportBagsIn")} value={String(data.bags.received)} />
              <Fact label={t("reportBagsOut")} value={String(data.bags.issued)} />
              <Fact label={t("reportBagsDiscarded")} value={String(data.bags.discarded)} />
              <Fact label={t("reportBagsExpired")} value={String(data.bags.expired)} tone={data.bags.expired ? d.red : undefined} />
            </Card>
          </>
        )}
      </ScrollView>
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
  content: { padding: 20, paddingBottom: 48 },
  section: { marginTop: 8, marginBottom: 10 },
  card: { marginBottom: 12, padding: 18 },
  meta: { ...textStyle("bodySmall"), marginTop: 4 },
  bar: { alignItems: "center", gap: 10, minHeight: 32 },
  group: { ...textStyle("label", "bold"), width: 38 },
  track: { flex: 1, height: 12, borderRadius: 6, overflow: "hidden" },
  count: { ...textStyle("label", "semibold"), width: 36, textAlign: "center" },
});
