import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../../src/components/RequireAuth";
import LifecycleSheet from "../../../../src/components/LifecycleSheet";
import Skeleton from "../../../../src/components/Skeleton";
import { useLanguage } from "../../../../src/context/LanguageContext";
import { F } from "../../../../src/theme/fonts";
import { bloodStockApi, type Batch, type StockOperation, type StockOverview } from "../../../../src/api/bloodStock";
import { dayMonth, lang } from "../../../../src/utils/lifecycleTime";
import BankBar from "../../../../src/organizations/BankBar";
import { BankSheetPick } from "../../../../src/organizations/BankFormParts";
import { BankButton, BankCard, BankHeader, BankPill, BankRow, BankText, HeaderButton, useBankLook, whole, PAGE_END } from "../../../../src/organizations/BankKit";
import { BankChip, BankField, BankNote, useMoment } from "../../../../src/organizations/BankParts";
import { useOptionNames } from "../../../../src/organizations/BloodBankFields";
import { useBatchText, useBloodText } from "../../../../src/organizations/BloodRequestParts";
import { useStockText } from "../../../../src/organizations/BloodStockParts";
import { DISCARD_REASON_KEY, OPERATION_KEY, batchMark, groupTotals } from "../../../../src/organizations/bloodStock";
import { groupSign } from "../../../../src/organizations/finder";
import { useBackStep } from "../../../../src/organizations/useBackStep";
import { useMyOrg } from "../../../../src/organizations/useMyOrg";
import { agoView, can, permissionsAnywhere } from "../../../../src/organizations/workspace";

type List<T> = { items: T[]; hasMore: boolean; page: number };
type Tab = "batches" | "groups" | "history";
const TABS: { id: Tab; label: string }[] = [
  { id: "batches", label: "tabBatches" },
  { id: "groups", label: "tabByGroup" },
  { id: "history", label: "tabHistory" },
];
const TYPING_MS = 350;

// The stock of one branch: its batches, the free bags of every blood group, and everything that
// happened to them. Counts come from the bags themselves.
function StockScreen() {
  const { c, row, isRTL } = useBankLook();
  const { t } = useStockText();
  const { language } = useLanguage();
  const names = useOptionNames();
  const { bags } = useBloodText();
  const batchText = useBatchText();
  const moment = useMoment();
  const router = useRouter();
  const params = useLocalSearchParams<{ orgId: string; branchId?: string }>();
  const orgId = String(params.orgId);
  const org = useMyOrg(orgId);
  const [data, setData] = useState<StockOverview | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [branchId, setBranchId] = useState<string | null>(params.branchId ? String(params.branchId) : null);
  const [tab, setTab] = useState<Tab>("batches");
  const [component, setComponent] = useState("");
  const [group, setGroup] = useState("");
  const [expiring, setExpiring] = useState(false);
  // What is typed in the search, or null while it is closed. `words` follows once typing stops.
  const [typed, setTyped] = useState<string | null>(null);
  const [words, setWords] = useState("");
  const [sheet, setSheet] = useState<"branch" | "component" | "adjust" | null>(null);
  const [batches, setBatches] = useState<List<Batch> | null>(null);
  const [steps, setSteps] = useState<List<StockOperation> | null>(null);
  const [listFailed, setListFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const wanted = useRef(0);

  const searching = typed !== null;
  const branch = data?.branches.find((b) => b.id === branchId) ?? data?.branches[0] ?? null;
  const shownBranch = branch?.id ?? null;

  useEffect(() => {
    if (typed === null) return setWords("");
    const timer = setTimeout(() => setWords(typed.trim()), TYPING_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  const closeSearch = () => setTyped(null);
  useBackStep(searching, closeSearch);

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
    async (after?: { batches: List<Batch> | null; steps: List<StockOperation> | null }) => {
      if (!shownBranch || (tab === "groups" && !searching)) return;
      const mine = (wanted.current += 1);
      try {
        if (tab === "history" && !searching) {
          const old = after?.steps?.items ?? [];
          const r = await bloodStockApi.history(orgId, { branchId: shownBranch, ...(old.length ? { before: old[old.length - 1].id } : {}) });
          if (mine === wanted.current) setSteps({ items: [...old, ...r.items], hasMore: r.hasMore, page: 1 });
        } else {
          const old = after?.batches;
          const what = searching ? { show: "all" as const, q: words } : { show: expiring ? ("expiring" as const) : ("current" as const), ...(group ? { bloodGroup: group } : {}), ...(component ? { component } : {}) };
          const r = await bloodStockApi.batches(orgId, { branchId: shownBranch, page: old ? old.page + 1 : 1, ...what });
          if (mine === wanted.current) setBatches({ items: [...(old?.items ?? []).filter((b) => !r.items.some((x) => x.id === b.id)), ...r.items], hasMore: r.hasMore, page: r.page });
        }
        if (mine === wanted.current) setListFailed(false);
      } catch {
        if (mine === wanted.current) setListFailed(true);
      }
    },
    [orgId, shownBranch, tab, group, component, expiring, searching, words],
  );

  useFocusEffect(
    useCallback(() => {
      loadOverview();
    }, [loadOverview]),
  );
  // A list of another branch or filter must never be read as this one.
  useEffect(() => {
    setBatches(null);
    setSteps(null);
    setListFailed(false);
  }, [shownBranch, tab, group, component, expiring, searching, words]);
  useFocusEffect(
    useCallback(() => {
      loadList();
    }, [loadList]),
  );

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
  const goBack = () => (searching ? closeSearch() : router.canGoBack() ? router.back() : router.replace({ pathname: "/organization/org/[orgId]", params: { orgId } }));
  const openBatch = (id: string) => router.push({ pathname: "/organization/stock/[orgId]/[batchId]", params: { orgId, batchId: id } });
  const add = () => router.push({ pathname: "/organization/stock/[orgId]/add", params: { orgId, branchId: shownBranch ?? "", ...(group ? { bloodGroup: group } : {}), ...(component ? { component } : {}) } });
  const adjust = () => {
    setTab("batches");
    setSheet("adjust");
  };
  const branchName = (id: string | null) => data?.branches.find((b) => b.id === id)?.name ?? t("anotherBranch");
  const ago = agoView(branch?.lastChangeAt);
  const several = (data?.branches.length ?? 0) > 1;
  const answersRequests = !!org && can({ permissions: permissionsAnywhere(org) }, "reservations.manage");

  const problem = (retry: () => void) => (
    <BankCard>
      <BankText color={c.ink}>{t("couldntLoadStock")}</BankText>
      <BankButton label={t("tryAgain")} onPress={retry} />
    </BankCard>
  );
  const loading = (
    <BankCard>
      <Skeleton width="60%" height={18} />
      <Skeleton width="90%" height={14} />
    </BankCard>
  );

  const batchCard = (b: Batch) => {
    const mark = batchMark(b);
    const { free, held, testing } = b.counts;
    const date = dayMonth(b.expiresOn, lang(language));
    const over = mark.key === "stockExpired";
    const line = over ? t("batchExpiredOn", { date }) : testing && !free && !held ? t("notOffered") : t("brExpires", { date });
    const count = testing && !free && !held ? t("testingShort", { n: testing }) : [t("freeAndHeld", { free, held }), testing ? t("testingShort", { n: testing }) : ""].filter(Boolean).join(isRTL ? "، " : ", ");
    const pill = t(mark.key, { n: mark.n });
    return (
      <Pressable key={b.id} onPress={() => openBatch(b.id)} accessibilityRole="button" accessibilityLabel={[b.bloodGroup, names.component(b.component), batchText(b), pill, line, count].filter(Boolean).join(", ")} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
        <BankCard style={{ gap: 10 }}>
          <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
            <BankText maxFontSizeMultiplier={1.1} style={styles.group} color={c.ink}>{groupSign(b.bloodGroup)}</BankText>
            <View style={{ flex: 1 }}>
              <BankText size="strong">{names.component(b.component)}</BankText>
              <BankText size="small">{batchText(b)}</BankText>
            </View>
            <BankPill tone={mark.tone} icon={mark.icon} label={pill} />
          </View>
          <View style={{ flexDirection: row, flexWrap: "wrap", justifyContent: "space-between", columnGap: 12 }}>
            <BankText style={{ fontFamily: F.sansSemi }}>{line}</BankText>
            <BankText size="link">{count}</BankText>
          </View>
        </BankCard>
      </Pressable>
    );
  };

  const stepRow = (o: StockOperation) => (
    <Pressable key={o.id} disabled={!o.batchId} onPress={() => o.batchId && openBatch(o.batchId)} accessibilityRole={o.batchId ? "button" : undefined} style={({ pressed }) => ({ gap: 1, opacity: pressed ? 0.7 : 1 })}>
      <BankText size="place">{[`${t(OPERATION_KEY[o.type] ?? "stockChanged")}: ${bags(o.units)}`, o.bloodGroup ? `${whole(groupSign(o.bloodGroup))} ${names.component(o.component).toLowerCase()}` : ""].filter(Boolean).join(isRTL ? "، " : ", ")}</BankText>
      <BankText size="small" color={c.muted}>
        {[moment(o.at), o.byStaff ? o.by || t("someone") : t("automatic"), o.otherBranchId ? branchName(o.otherBranchId) : "", DISCARD_REASON_KEY[o.reason] ? t(DISCARD_REASON_KEY[o.reason]) : "", o.note].filter(Boolean).join(" · ")}
      </BankText>
    </Pressable>
  );

  const groups = data && branch && (
    <>
      <View style={[styles.grid, { flexDirection: row }]}>
        {data.bloodGroups.map((g) => {
          const n = groupTotals(branch.stock, g, component || null);
          const lines = [t("heldShort", { n: n.held }), n.testing ? t("testingShort", { n: n.testing }) : ""].filter(Boolean).join(isRTL ? "، " : ", ");
          return (
            <Pressable key={g} onPress={() => { setGroup(g); setExpiring(false); setTab("batches"); }} accessibilityRole="button" accessibilityLabel={`${g}, ${t("freeShort", { n: n.free })}, ${lines}`} style={({ pressed }) => [styles.tile, { opacity: pressed ? 0.8 : 1 }]}>
              <BankCard style={styles.tileCard}>
                <View style={{ flexDirection: row, alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <BankText maxFontSizeMultiplier={1.1} style={[styles.group, { width: undefined }]} color={c.ink}>{groupSign(g)}</BankText>
                  <BankPill tone={n.free ? "good" : "plain"} label={t("freeShort", { n: n.free })} />
                </View>
                <BankText size="small">{lines}</BankText>
              </BankCard>
            </Pressable>
          );
        })}
      </View>
      <BankText size="small" color={c.muted}>{ago ? t("lastStockChange", { ago: t(ago.key, { n: ago.n }) }) : t("stockEmpty")}</BankText>
    </>
  );

  const list = tab === "history" && !searching ? steps : batches;
  const empty = searching ? "noBatchFound" : tab === "history" ? "noStockChanges" : expiring ? "noneExpiring" : group || component ? "noBatchesLikeThis" : "noBatchesInStock";
  const filters = (
    <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
      <BankChip icon="down" on={!!component} label={component ? names.component(component) : t("allComponents")} accessibilityLabel={`${t("componentLabel")}, ${component ? names.component(component) : t("allComponents")}`} onPress={() => setSheet("component")} />
      {tab === "batches" && <BankChip label={t("filterExpiring")} on={expiring} onPress={() => setExpiring((v) => !v)} />}
      {tab === "batches" && !!group && <BankChip on icon="close" label={whole(groupSign(group))} accessibilityLabel={t("clearFilter", { what: group })} onPress={() => setGroup("")} />}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader
        title={t(searching ? "searchBatches" : "barStock")}
        subtitle={branch?.name}
        onBack={goBack}
        right={
          !!branch && !searching && (
            <>
              {several && <HeaderButton icon="down" label={t("switchBranch")} onPress={() => setSheet("branch")} />}
              <HeaderButton icon="search" label={t("searchBatches")} onPress={() => setTyped("")} />
            </>
          )
        }
      />
      <ScrollView key={searching ? "search" : "stock"} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
        {!data ? (
          failed ? problem(loadOverview) : loading
        ) : !branch ? (
          <BankCard><BankText>{t("stockNoBranches")}</BankText></BankCard>
        ) : (
          <>
            {searching ? (
              <BankField label={t("searchBatchesLabel")} icon="search" value={typed} onChangeText={setTyped} autoFocus autoCapitalize="characters" autoCorrect={false} maxLength={60} />
            ) : (
              <>
                <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
                  {TABS.map((x) => <BankChip key={x.id} label={t(x.label)} on={tab === x.id} onPress={() => setTab(x.id)} />)}
                </View>
                {!!branch.lastCheck?.problems && <BankNote tone="warn" icon="warning" text={t("stockCheckProblems", { n: branch.lastCheck.problems })} />}
                {!branch.canUpdate && <BankNote icon="shield" text={t("stockReadOnly")} />}
                {tab !== "history" && filters}
              </>
            )}
            {tab === "groups" && !searching ? (
              groups
            ) : listFailed && !list ? (
              problem(() => loadList())
            ) : !list ? (
              loading
            ) : !list.items.length ? (
              <BankCard><BankText>{t(empty)}</BankText></BankCard>
            ) : list === steps ? (
              <BankCard>{steps.items.map(stepRow)}</BankCard>
            ) : (
              batches?.items.map(batchCard)
            )}
            {list?.hasMore && !(tab === "groups" && !searching) && <BankButton label={t("showMore")} loading={loadingMore} onPress={more} />}
          </>
        )}
      </ScrollView>
      {!!branch?.canUpdate && !searching && (
        <View style={[styles.actions, { flexDirection: row }]}>
          <BankButton label={t("issueOrAdjust")} onPress={adjust} style={styles.action} />
          <BankButton kind="primary" icon="plus" label={t("addBatch")} onPress={add} style={styles.action} />
        </View>
      )}
      {!searching && <BankBar orgId={orgId} active="stock" branchId={shownBranch} />}
      {sheet === "branch" && <BankSheetPick title={t("switchBranch")} options={(data?.branches ?? []).map((b) => ({ id: b.id, label: b.name }))} value={shownBranch ?? ""} onSelect={setBranchId} onClose={() => setSheet(null)} />}
      {sheet === "component" && <BankSheetPick title={t("componentLabel")} options={[{ id: "", label: t("allComponents") }, ...(data?.components ?? []).map((x) => ({ id: x, label: names.component(x) }))]} value={component} onSelect={setComponent} onClose={() => setSheet(null)} />}
      {sheet === "adjust" && (
        <LifecycleSheet visible onClose={() => setSheet(null)} testID="stock-adjust">
          <BankText size="header">{t("issueOrAdjust")}</BankText>
          {answersRequests && (
            <BankCard>
              <BankRow icon="list" tone="maroon" title={t("issueForRequest")} text={t("issueForRequestText")} onPress={() => { setSheet(null); router.replace({ pathname: "/organization/blood-requests/[orgId]", params: { orgId, ...(shownBranch ? { branchId: shownBranch } : {}) } }); }} />
            </BankCard>
          )}
          <BankText size="section">{t("adjustBatch")}</BankText>
          <BankText>{t("adjustBatchText")}</BankText>
          {!batches && !listFailed ? (
            loading
          ) : (
            <>
              {!!batches?.items.length && (
                <BankCard style={{ gap: 14 }}>
                  {batches.items.map((b) => <BankRow key={b.id} icon="stock" tone={batchMark(b).tone} title={`${whole(groupSign(b.bloodGroup))} ${names.component(b.component)}`} text={batchText(b)} onPress={() => { setSheet(null); openBatch(b.id); }} />)}
                </BankCard>
              )}
              <BankButton kind="plain" icon="search" label={t("searchBatches")} onPress={() => { setSheet(null); setTyped(""); }} />
            </>
          )}
        </LifecycleSheet>
      )}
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
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: PAGE_END },
  group: { width: 50, fontFamily: F.display, fontSize: 22, lineHeight: 30 },
  grid: { flexWrap: "wrap", gap: 12 },
  tile: { flexBasis: "45%", flexGrow: 1 },
  tileCard: { gap: 6, padding: 14 },
  actions: { gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16 },
  action: { flex: 1, paddingHorizontal: 8 },
});
