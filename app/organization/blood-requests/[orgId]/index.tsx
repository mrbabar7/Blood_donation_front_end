import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../../src/components/RequireAuth";
import { useLanguage } from "../../../../src/context/LanguageContext";
import { F } from "../../../../src/theme/fonts";
import { dayMonth, lang } from "../../../../src/utils/lifecycleTime";
import { workspaceApi } from "../../../../src/api/organizations";
import { staffBloodRequestApi, type RequestTab, type StaffBloodRequest, type StaffRequestList } from "../../../../src/api/bloodRequests";
import { errorCode } from "../../../../src/organizations/wizard";
import { agoView } from "../../../../src/organizations/workspace";
import { staffMark } from "../../../../src/organizations/bloodRequests";
import { groupSign } from "../../../../src/organizations/finder";
import { useStockText } from "../../../../src/organizations/BloodStockParts";
import BankBar from "../../../../src/organizations/BankBar";
import { BankButton, BankCard, BankHeader, BankPill, BankText, HeaderButton, useBankLook, PAGE_END } from "../../../../src/organizations/BankKit";
import { BankChip, BankNote } from "../../../../src/organizations/BankParts";
import { BankSheetPick } from "../../../../src/organizations/BankFormParts";
import { LoadCard, TimeLeft, useBloodText, useLive } from "../../../../src/organizations/BloodRequestParts";

const TABS: { id: RequestTab; label: string; empty: string }[] = [
  { id: "waiting", label: "brTabWaiting", empty: "brNoneWaiting" },
  { id: "needs_info", label: "brTabAsked", empty: "brNoneAsked" },
  { id: "held", label: "brTabHeld", empty: "brNoneHeld" },
  { id: "ready", label: "brTabReady", empty: "brNoneReady" },
  { id: "closed", label: "brTabClosed", empty: "brNoneClosed" },
];

// The requests a blood bank receives, the most urgent first.
function RequestsScreen() {
  const { c, row } = useBankLook();
  const { t } = useStockText();
  const { language } = useLanguage();
  const [choosing, setChoosing] = useState(false);
  const { what } = useBloodText();
  const router = useRouter();
  const params = useLocalSearchParams<{ orgId: string; branchId?: string; tab?: string }>();
  const orgId = String(params.orgId);
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const [branchId, setBranchId] = useState(params.branchId ? String(params.branchId) : "");
  const [tab, setTab] = useState<RequestTab>(TABS.find((x) => x.id === params.tab)?.id ?? "waiting");
  // Without items while another tab or branch loads; the counts stay.
  const [data, setData] = useState<(Omit<StaffRequestList, "items"> & { items: StaffBloodRequest[] | null }) | null>(null);
  const [state, setState] = useState<"loading" | "failed" | "gone">("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const asked = useRef("");
  const pages = useRef(1);

  const load = useCallback(async () => {
    const wanted = `${branchId}|${tab}`;
    if (asked.current !== wanted) pages.current = 1;
    asked.current = wanted;
    try {
      const count = pages.current;
      const parts = await Promise.all(Array.from({ length: count }, (_, i) => staffBloodRequestApi.list(orgId, { branchId, tab, page: i + 1 })));
      // An answer for a tab or branch that was left in the meantime.
      if (asked.current !== wanted || pages.current !== count) return;
      const seen = new Set<string>();
      setData({ ...parts[parts.length - 1], items: parts.flatMap((p) => p.items).filter((r) => !seen.has(r.id) && !!seen.add(r.id)) });
    } catch (e) {
      if (asked.current === wanted) setState(["NOT_FOUND", "NOT_ALLOWED", "NOT_YOUR_BRANCH"].includes(errorCode(e) ?? "") ? "gone" : "failed");
    }
  }, [orgId, branchId, tab]);
  useLive(load);
  useEffect(() => {
    workspaceApi.branches(orgId).then((r) => setBranches(r.branches.filter((b) => b.status === "active").map((b) => ({ id: b.id, name: b.name })))).catch(() => {});
  }, [orgId]);

  const show = (next: { tab?: RequestTab; branchId?: string }) => {
    setData((x) => (x ? { ...x, items: null, hasMore: false } : x));
    setState("loading");
    asked.current = "";
    if (next.tab) setTab(next.tab);
    if (next.branchId !== undefined) setBranchId(next.branchId);
  };
  const more = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    pages.current += 1;
    await load();
    setLoadingMore(false);
  };
  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/organization/org/[orgId]", params: { orgId } }));
  const openOne = (r: StaffBloodRequest) => router.push({ pathname: "/organization/blood-requests/[orgId]/[requestId]", params: { orgId, requestId: r.id } });

  const items = data?.items;
  const now = TABS.find((x) => x.id === tab)!;
  const when = (r: StaffBloodRequest) => (r.urgency === "planned" ? t("brNeededOn", { date: dayMonth(r.neededOn, lang(language)) }) : t("brNeededAsap"));
  const ago = (iso: string | null) => {
    const a = agoView(iso);
    return a ? t(a.key, { n: a.n }) : "";
  };
  const branchName = branches.find((b) => b.id === branchId)?.name;
  const several = branches.length > 1;

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader
        title={t("brTitle")}
        subtitle={several ? branchName ?? t("allBranches") : undefined}
        onBack={goBack}
        right={several && <HeaderButton icon="down" label={t("switchBranch")} onPress={() => setChoosing(true)} />}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs} contentContainerStyle={{ flexDirection: row, gap: 8, paddingHorizontal: 16 }}>
          {TABS.map((x) => {
            const n = x.id === "closed" ? 0 : data?.counts[x.id] ?? 0;
            return <BankChip key={x.id} on={tab === x.id} label={n ? `${t(x.label)} ${n}` : t(x.label)} onPress={() => tab !== x.id && show({ tab: x.id })} />;
          })}
        </ScrollView>

        {data && !data.canManage && <BankNote icon="shield" text={t("brReadOnly")} />}
        {!items ? (
          <LoadCard state={state} gone={t("brNotYours")} onRetry={() => { setState("loading"); load(); }} />
        ) : !items.length ? (
          <BankCard>
            <BankText>{t(now.empty)}</BankText>
          </BankCard>
        ) : (
          items.map((r) => {
            const mark = staffMark(r.status);
            const who = [r.contactName, r.hospital].filter(Boolean).join(", ");
            return (
              <Pressable key={r.id} onPress={() => openOne(r)} accessibilityRole="button" accessibilityLabel={`${r.bloodGroup}, ${what(r)}, ${when(r)}, ${t(mark.labelKey)}`} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
                <BankCard>
                  <View style={{ flexDirection: row, alignItems: "flex-start", gap: 12 }}>
                    <BankText maxFontSizeMultiplier={1.1} style={styles.group} color={c.ink}>{groupSign(r.bloodGroup)}</BankText>
                    <View style={{ flex: 1, gap: 1 }}>
                      <BankText size="strong">{what(r)}</BankText>
                      <BankText>{when(r)}</BankText>
                      {!!who && <BankText>{who}</BankText>}
                    </View>
                    <BankPill tone={mark.tone} icon={mark.tone === "amber" ? "clock" : undefined} label={t(mark.labelKey)} />
                  </View>
                  <View style={[styles.foot, { flexDirection: row, borderTopColor: c.line }]}>
                    <BankText size="small" color={c.muted} style={{ flexShrink: 1 }}>{[r.number, several && !branchId ? branches.find((b) => b.id === r.branchId)?.name : "", ago(r.open ? r.sentAt : r.closedAt)].filter(Boolean).join(", ")}</BankText>
                    {r.stage === "reservation" ? <TimeLeft until={r.holdUntil} textKey="brToCollectBy" /> : r.stage === "request" ? <TimeLeft until={r.dueAt} textKey={r.status === "needs_info" ? "brToReply" : "brToAnswer"} /> : null}
                  </View>
                </BankCard>
              </Pressable>
            );
          })
        )}
        {items && data.hasMore && <BankButton label={t("brShowMore")} loading={loadingMore} onPress={more} />}
      </ScrollView>
      <BankBar orgId={orgId} active="requests" branchId={branchId} />
      {choosing && (
        <BankSheetPick title={t("switchBranch")} options={[{ id: "", label: t("allBranches") }, ...branches.map((b) => ({ id: b.id, label: b.name }))]} value={branchId} onSelect={(id) => show({ branchId: id })} onClose={() => setChoosing(false)} />
      )}
    </View>
  );
}

/** An alert or a chat names one request (?id=): go straight to it. */
function Entry() {
  const router = useRouter();
  const { orgId, id } = useLocalSearchParams<{ orgId: string; id?: string }>();
  useEffect(() => {
    if (id) router.replace({ pathname: "/organization/blood-requests/[orgId]/[requestId]", params: { orgId: String(orgId), requestId: String(id) } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, orgId]);
  return id ? null : <RequestsScreen />;
}

export default function BloodRequestsRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <Entry />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { gap: 14, paddingHorizontal: 16, paddingTop: 18, paddingBottom: PAGE_END },
  tabs: { flexGrow: 0, marginHorizontal: -16 },
  group: { width: 50, fontFamily: F.display, fontSize: 22, lineHeight: 30 },
  foot: { flexWrap: "wrap", justifyContent: "space-between", gap: 8, borderTopWidth: 1, paddingTop: 12 },
});
