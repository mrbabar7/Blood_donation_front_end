import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../../src/components/RequireAuth";
import { Card, DetailHeader, LargeButton, SectionLabel, SmallButton } from "../../../../src/components/DesignKit";
import Icon from "../../../../src/components/Icon";
import Skeleton from "../../../../src/components/Skeleton";
import { useDesign } from "../../../../src/theme/redesign";
import { textStyle } from "../../../../src/theme/typography";
import { bloodStockApi, type Batch, type StockOperation, type StockOverview } from "../../../../src/api/bloodStock";
import { formatWhen, isoToDisplayDate } from "../../../../src/organizations/wizard";
import { agoView } from "../../../../src/organizations/workspace";
import { DISCARD_REASON_KEY, OPERATION_KEY, expiryView, groupTotals } from "../../../../src/organizations/bloodStock";
import { Chips, GroupBag, useStockText } from "../../../../src/organizations/BloodStockParts";
import BankBar from "../../../../src/organizations/BankBar";
import { useOptionNames } from "../../../../src/organizations/BloodBankFields";

type List<T> = { items: T[]; hasMore: boolean; page: number };

// The stock of a blood bank: every blood group at one branch, the batches behind it and
// everything that happened to them. Counts come from the bags themselves.
function StockScreen() {
  const d = useDesign();
  const { t, align, row, start } = useStockText();
  const names = useOptionNames();
  const router = useRouter();
  const params = useLocalSearchParams<{ orgId: string; branchId?: string }>();
  const orgId = String(params.orgId);
  const [data, setData] = useState<StockOverview | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [branchId, setBranchId] = useState<string | null>(params.branchId ? String(params.branchId) : null);
  const [tab, setTab] = useState<"current" | "all" | "history">("current");
  const [component, setComponent] = useState("");
  const [group, setGroup] = useState("");
  const [batches, setBatches] = useState<List<Batch> | null>(null);
  const [steps, setSteps] = useState<List<StockOperation> | null>(null);
  const [listFailed, setListFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const wanted = useRef(0);

  const branch = data?.branches.find((b) => b.id === branchId) ?? data?.branches[0] ?? null;
  const shownBranch = branch?.id ?? null;

  const loadOverview = useCallback(async () => {
    try {
      setData(await bloodStockApi.overview(orgId));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [orgId]);

  // `after`: the list so far, when more is added to it.
  const loadList = useCallback(
    async (after?: { batches?: List<Batch> | null; steps?: List<StockOperation> | null }) => {
      if (!shownBranch) return;
      const mine = (wanted.current += 1);
      try {
        if (tab === "history") {
          const old = after?.steps?.items ?? [];
          const r = await bloodStockApi.history(orgId, { branchId: shownBranch, ...(old.length ? { before: old[old.length - 1].id } : {}) });
          if (mine === wanted.current) setSteps({ items: [...old, ...r.items], hasMore: r.hasMore, page: 1 });
        } else {
          const old = after?.batches;
          const r = await bloodStockApi.batches(orgId, {
            branchId: shownBranch, show: tab, page: old ? old.page + 1 : 1, ...(group ? { bloodGroup: group } : {}), ...(component ? { component } : {}),
          });
          if (mine === wanted.current) setBatches({ items: [...(old?.items ?? []).filter((b) => !r.items.some((x) => x.id === b.id)), ...r.items], hasMore: r.hasMore, page: r.page });
        }
        if (mine === wanted.current) setListFailed(false);
      } catch {
        if (mine === wanted.current) setListFailed(true);
      }
    },
    [orgId, shownBranch, tab, group, component],
  );

  useFocusEffect(
    useCallback(() => {
      loadOverview();
    }, [loadOverview]),
  );
  useFocusEffect(
    useCallback(() => {
      loadList();
    }, [loadList]),
  );
  // A list of another branch or filter must never be read as this one.
  useEffect(() => {
    setBatches(null);
    setSteps(null);
    setListFailed(false);
  }, [shownBranch, tab, group, component]);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([loadOverview(), loadList()]);
    setRefreshing(false);
  };
  const more = async () => {
    setLoadingMore(true);
    await loadList({ batches, steps });
    setLoadingMore(false);
  };
  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/organization/org/[orgId]", params: { orgId } }));
  const openBatch = (id: string) => router.push({ pathname: "/organization/stock/[orgId]/[batchId]", params: { orgId, batchId: id } });
  const add = () => router.push({ pathname: "/organization/stock/[orgId]/add", params: { orgId, branchId: shownBranch ?? "", ...(group ? { bloodGroup: group } : {}), ...(component ? { component } : {}) } });
  const branchName = (id: string | null) => data?.branches.find((b) => b.id === id)?.name ?? t("anotherBranch");
  const ago = agoView(branch?.lastChangeAt);

  const problem = (title: string, retry: () => void) => (
    <Card style={styles.card}>
      <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{title}</Text>
      <SmallButton label={t("tryAgain")} onPress={retry} style={{ marginTop: 12, alignSelf: start }} />
    </Card>
  );
  const banner = (text: string, warn = true) => (
    <View style={[styles.banner, { flexDirection: row, backgroundColor: warn ? d.warnBg : d.segment }]}>
      <Icon symbol={warn ? "warning" : "info"} size={18} color={warn ? d.warnIcon : d.text2} />
      <Text style={[styles.meta, { flex: 1, marginTop: 0, color: d.ink, textAlign: align }]}>{text}</Text>
    </View>
  );

  const total = (label: string, value: number) => (
    <View style={{ flex: 1 }}>
      <Text style={[styles.total, { color: d.ink, textAlign: align }]}>{value}</Text>
      <Text style={[styles.meta, { color: d.text2, marginTop: 0, textAlign: align }]}>{label}</Text>
    </View>
  );

  const batchCard = (b: Batch) => {
    const exp = expiryView(b.expiresAt);
    const usable = b.counts.free + b.counts.testing + b.counts.held;
    const parts = (["free", "held", "testing"] as const).filter((k) => b.counts[k]).map((k) => t({ free: "bagsReadyCount", held: "bagsHeldCount", testing: "bagsTestingCount" }[k], { n: b.counts[k] }));
    return (
      <Pressable key={b.id} onPress={() => openBatch(b.id)} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}>
        <Card style={styles.card}>
          <View style={[styles.line, { flexDirection: row }]}>
            <View style={[styles.badge, { backgroundColor: usable ? d.garnet : d.segment }]}>
              <Text style={[styles.badgeText, { color: usable ? "#FFFFFF" : d.text2 }]}>{b.bloodGroup}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{names.component(b.component)}</Text>
              <Text style={[styles.meta, { color: d.ink, textAlign: align }]}>{parts.length ? parts.join(" · ") : t("noUsableBags")}</Text>
              <Text style={[styles.meta, { color: exp.urgent && usable ? d.red : d.text2, textAlign: align }]}>
                {t(exp.key, { n: exp.n })} · {isoToDisplayDate(b.expiresOn)}
                {b.reference ? ` · ${b.reference}` : ""}
              </Text>
            </View>
            <View style={align === "right" ? { transform: [{ scaleX: -1 }] } : undefined}>
              <Icon symbol="chevronRight" size={20} color={d.muted} />
            </View>
          </View>
        </Card>
      </Pressable>
    );
  };

  const stepRow = (o: StockOperation, i: number) => (
    <Pressable key={o.id} disabled={!o.batchId} onPress={() => o.batchId && openBatch(o.batchId)} accessibilityRole={o.batchId ? "button" : undefined} style={[styles.step, { borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: d.divider }]}>
      <Text style={[styles.body, { color: d.ink, textAlign: align }]}>
        {t(OPERATION_KEY[o.type] ?? "stockChanged")}: {t("bagsCount", { n: o.units })}
        {o.bloodGroup ? ` ${o.bloodGroup} ${names.component(o.component)}` : ""}
      </Text>
      <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
        {formatWhen(o.at)} · {o.byStaff ? o.by || t("someone") : t("automatic")}
        {o.otherBranchId ? ` · ${branchName(o.otherBranchId)}` : ""}
        {DISCARD_REASON_KEY[o.reason] ? ` · ${t(DISCARD_REASON_KEY[o.reason])}` : ""}
      </Text>
      {!!o.note && <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{o.note}</Text>}
    </Pressable>
  );

  const list = tab === "history" ? steps : batches;

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("bloodStockTitle")} subtitle={data && data.branches.length > 1 ? branch?.name : undefined} onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
        {failed && !data && problem(t("couldntLoadStock"), loadOverview)}
        {!failed && !data && [0, 1].map((i) => (
          <Card key={i} style={styles.card}>
            <Skeleton width="50%" height={18} style={{ marginBottom: 10 }} />
            <Skeleton width="90%" height={60} />
          </Card>
        ))}
        {data && !branch && (
          <Card style={styles.card}>
            <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t("stockNoBranches")}</Text>
          </Card>
        )}
        {data && branch && (
          <>
            {data.branches.length > 1 && (
              <View style={{ marginBottom: 16 }}>
                <Chips options={data.branches.map((b) => ({ id: b.id, label: b.name }))} value={branch.id} onSelect={setBranchId} />
              </View>
            )}
            {!!branch.lastCheck?.problems && banner(t("stockCheckProblems", { n: branch.lastCheck.problems }))}
            {branch.totals.expiringSoon > 0 && banner(t("stockExpiringSoon", { n: branch.totals.expiringSoon, days: data.expiringDays }))}
            {!branch.canUpdate && banner(t("stockReadOnly"), false)}

            <Card style={styles.card}>
              <View style={[styles.line, { flexDirection: row, alignItems: "flex-start" }]}>
                {total(t("bagFree"), branch.totals.free)}
                {total(t("bagHeld"), branch.totals.held)}
                {total(t("bagTesting"), branch.totals.testing)}
              </View>
              <Text style={[styles.meta, { color: d.muted, textAlign: align, marginTop: 10 }]}>{ago ? t("lastStockChange", { ago: t(ago.key, { n: ago.n }) }) : t("stockEmpty")}</Text>
            </Card>

            {branch.canUpdate && <LargeButton label={t("addBags")} onPress={add} style={{ marginBottom: 20 }} />}

            <SectionLabel style={styles.section}>{t("byBloodGroup")}</SectionLabel>
            <Chips options={[{ id: "", label: t("allComponents") }, ...data.components.map((c) => ({ id: c, label: names.component(c) }))]} value={component} onSelect={setComponent} />
            <View style={[styles.grid, { flexDirection: row }]}>
              {data.bloodGroups.map((g) => {
                const n = groupTotals(branch.stock, g, component || null);
                const detail = [n.held ? t("heldShort", { n: n.held }) : "", n.testing ? t("testingShort", { n: n.testing }) : ""].filter(Boolean).join("\n");
                return <GroupBag key={g} group={g} free={n.free} detail={detail} selected={group === g} onPress={() => setGroup(group === g ? "" : g)} />;
              })}
            </View>

            <View style={[styles.tabs, { flexDirection: row, borderColor: d.border }]}>
              {(["current", "all", "history"] as const).map((k) => (
                <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} style={[styles.tab, tab === k ? { backgroundColor: d.surface } : null]}>
                  <Text style={[styles.tabText, { color: tab === k ? d.ink : d.text2 }]}>{t({ current: "tabInStock", all: "tabAllBatches", history: "tabHistory" }[k])}</Text>
                </Pressable>
              ))}
            </View>
            {tab !== "history" && (group || component) ? (
              <View style={[styles.line, { flexDirection: row, marginBottom: 12 }]}>
                <Text style={[styles.meta, { flex: 1, marginTop: 0, color: d.text2, textAlign: align }]}>{t("showingOnly", { what: [group, component ? names.component(component) : ""].filter(Boolean).join(" ") })}</Text>
                <SmallButton label={t("showAll")} height={36} onPress={() => { setGroup(""); setComponent(""); }} />
              </View>
            ) : null}

            {listFailed && !list ? (
              problem(t("couldntLoadStock"), () => loadList())
            ) : !list ? (
              <Card style={styles.card}>
                <Skeleton width="60%" height={16} style={{ marginBottom: 8 }} />
                <Skeleton width="80%" height={12} />
              </Card>
            ) : list.items.length === 0 ? (
              <Card style={styles.card}>
                <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t(tab === "history" ? "noStockChanges" : tab === "all" ? "noBatchesYet" : "noBatchesInStock")}</Text>
              </Card>
            ) : tab === "history" ? (
              <Card style={[styles.card, { paddingVertical: 6 }]}>{steps?.items.map(stepRow)}</Card>
            ) : (
              batches?.items.map(batchCard)
            )}
            {list?.hasMore && <SmallButton label={t("showMore")} loading={loadingMore} onPress={more} style={{ alignSelf: start }} />}
          </>
        )}
      </ScrollView>
      <BankBar orgId={orgId} active="stock" branchId={shownBranch} />
    </View>
  );
}

export default function StockRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <StockScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  section: { marginBottom: 2 },
  card: { marginBottom: 12, padding: 18 },
  line: { alignItems: "center", gap: 12 },
  cardTitle: { ...textStyle("h4") },
  body: { ...textStyle("body") },
  meta: { ...textStyle("bodySmall"), marginTop: 4 },
  total: { ...textStyle("h2") },
  banner: { alignItems: "center", gap: 10, borderRadius: 14, padding: 14, marginBottom: 12 },
  grid: { flexWrap: "wrap", gap: 8, marginTop: 14, marginBottom: 20 },
  badge: { width: 52, height: 52, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  badgeText: { ...textStyle("label", "bold") },
  tabs: { borderWidth: 1, borderRadius: 14, padding: 4, marginBottom: 12 },
  tab: { flex: 1, minHeight: 44, borderRadius: 11, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  tabText: { ...textStyle("label", "semibold"), textAlign: "center" },
  step: { paddingVertical: 12 },
});
