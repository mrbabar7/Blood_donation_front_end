import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../../src/components/RequireAuth";
import { Card, DetailHeader, SmallButton, StatusPill } from "../../../../src/components/DesignKit";
import { useDesign } from "../../../../src/theme/redesign";
import { textStyle } from "../../../../src/theme/typography";
import { workspaceApi } from "../../../../src/api/organizations";
import { staffBloodRequestApi, type RequestTab, type StaffBloodRequest, type StaffRequestList } from "../../../../src/api/bloodRequests";
import { errorCode, isoToDisplayDate } from "../../../../src/organizations/wizard";
import { agoView } from "../../../../src/organizations/workspace";
import { statusPill } from "../../../../src/organizations/bloodRequests";
import { Chips, useStockText } from "../../../../src/organizations/BloodStockParts";
import BankBar from "../../../../src/organizations/BankBar";
import { GroupLabel, LoadCard, TimeLeft, useBloodText, useLive } from "../../../../src/organizations/BloodRequestParts";

const TABS: { id: RequestTab; label: string; empty: string }[] = [
  { id: "waiting", label: "brTabWaiting", empty: "brNoneWaiting" },
  { id: "needs_info", label: "brTabAsked", empty: "brNoneAsked" },
  { id: "held", label: "brTabHeld", empty: "brNoneHeld" },
  { id: "ready", label: "brTabReady", empty: "brNoneReady" },
  { id: "closed", label: "brTabClosed", empty: "brNoneClosed" },
];

// The requests a blood bank receives, the most urgent first.
function RequestsScreen() {
  const d = useDesign();
  const { t, align, row, start } = useStockText();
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
  const when = (r: StaffBloodRequest) => {
    if (r.urgency === "planned") return t("brNeededOn", { date: isoToDisplayDate(r.neededOn) });
    return t("brUrgent");
  };
  const ago = (iso: string | null) => {
    const a = agoView(iso);
    return a ? t(a.key, { n: a.n }) : "";
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("brTitle")} onBack={goBack} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        {branches.length > 1 && (
          <View style={{ marginBottom: 6 }}>
            <Chips options={[{ id: "", label: t("allBranches") }, ...branches.map((b) => ({ id: b.id, label: b.name }))]} value={branchId} onSelect={(id) => show({ branchId: id })} />
          </View>
        )}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.tabs, { flexDirection: row }]}>
          {TABS.map((x) => {
            const on = tab === x.id;
            const n = x.id === "closed" ? 0 : data?.counts[x.id] ?? 0;
            return (
              <Pressable
                key={x.id}
                onPress={() => !on && show({ tab: x.id })}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[styles.tab, { backgroundColor: on ? d.ink : d.surface, borderColor: on ? d.ink : d.border }]}
              >
                <Text style={[styles.tabText, { color: on ? d.surface : d.ink }]}>{n ? `${t(x.label)} ${n}` : t(x.label)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {data && !data.canManage && <Text style={[styles.meta, { color: d.text2, textAlign: align, marginBottom: 10 }]}>{t("brReadOnly")}</Text>}
        {!items ? (
          <LoadCard state={state} gone={t("brNotYours")} onRetry={() => { setState("loading"); load(); }} />
        ) : !items.length ? (
          <Card style={styles.card}>
            <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t(now.empty)}</Text>
          </Card>
        ) : (
          items.map((r) => {
            const pill = statusPill("staff", r.status);
            const branch = branches.length > 1 ? branches.find((b) => b.id === r.branchId)?.name : "";
            return (
              <Pressable key={r.id} onPress={() => openOne(r)} accessibilityRole="button" accessibilityLabel={`${r.bloodGroup}, ${what(r)}, ${when(r)}, ${t(pill.labelKey)}`} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
                <Card style={styles.card}>
                  <View style={[styles.line, { flexDirection: row }]}>
                    <GroupLabel group={r.bloodGroup} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{what(r)}</Text>
                      <Text style={[styles.meta, { marginTop: 0, textAlign: align, color: r.urgency === "urgent" && r.open ? d.red : d.text2 }]}>{when(r)}</Text>
                    </View>
                  </View>
                  {!!(r.contactName || r.hospital) && <Text style={[styles.body, { color: d.ink, textAlign: align, marginTop: 8 }]} numberOfLines={1}>{[r.contactName, r.hospital].filter(Boolean).join(" · ")}</Text>}
                  <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{[r.number, branch, ago(r.open ? r.sentAt : r.closedAt)].filter(Boolean).join(" · ")}</Text>
                  {r.stage === "reservation" ? <TimeLeft until={r.holdUntil} prefix={t("brCollectWithin")} /> : r.stage === "request" && r.status !== "needs_info" ? <TimeLeft until={r.dueAt} prefix={t("brAnswerWithin")} /> : null}
                  <View style={{ alignSelf: start, marginTop: 10 }}>
                    <StatusPill kind={pill.kind} icon={pill.icon} label={t(pill.labelKey)} />
                  </View>
                </Card>
              </Pressable>
            );
          })
        )}
        {items && data.hasMore && <SmallButton label={t("brShowMore")} loading={loadingMore} onPress={more} style={{ alignSelf: "center" }} />}
      </ScrollView>
      <BankBar orgId={orgId} active="requests" branchId={branchId} />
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
  content: { padding: 20, paddingBottom: 48 },
  tabs: { gap: 8, paddingBottom: 14, paddingTop: 4 },
  tab: { minHeight: 44, justifyContent: "center", borderWidth: 1, borderRadius: 22, paddingHorizontal: 16 },
  tabText: { ...textStyle("label", "semibold") },
  card: { marginBottom: 12, padding: 16 },
  line: { alignItems: "center", gap: 12 },
  title: { ...textStyle("body", "semibold") },
  body: { ...textStyle("body") },
  meta: { ...textStyle("bodySmall"), marginTop: 4 },
});
