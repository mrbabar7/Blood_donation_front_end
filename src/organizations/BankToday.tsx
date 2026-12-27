// What a blood bank's staff see first: the requests waiting for an answer, then what else
// needs attention (passed in), the blood they can promise, and what is held.
import React, { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Card, SectionLabel, SmallButton } from "../components/DesignKit";
import { useDesign } from "../theme/redesign";
import { textStyle } from "../theme/typography";
import { bloodStockApi, type StockOverview } from "../api/bloodStock";
import { staffBloodRequestApi, type RequestTab, type StaffRequestList } from "../api/bloodRequests";
import { Chips, useStockText } from "./BloodStockParts";
import { useLive } from "./BloodRequestParts";
import { useOptionNames } from "./BloodBankFields";
import { groupBars } from "./bloodStock";
import { oldestWaiting } from "./bloodRequests";
import { agoView, can } from "./workspace";

export default function BankToday({ orgId, branchId, permissions, reload, children }: {
  orgId: string;
  branchId: string | null;
  permissions: string[];
  /** Changes when the page is pulled down, to load again. */
  reload: number;
  children?: React.ReactNode;
}) {
  const d = useDesign();
  const { t, align, row } = useStockText();
  const names = useOptionNames();
  const router = useRouter();
  const seesRequests = can({ permissions }, "reservations.view");
  const seesStock = can({ permissions }, "inventory.view");
  const [requests, setRequests] = useState<StaffRequestList | null>(null);
  const [stock, setStock] = useState<StockOverview | null>(null);
  const [failed, setFailed] = useState(false);
  const [component, setComponent] = useState("red_cells");

  const load = useCallback(async () => {
    const [r, s] = await Promise.all([
      seesRequests ? staffBloodRequestApi.list(orgId, { branchId }).catch(() => null) : null,
      seesStock ? bloodStockApi.overview(orgId).catch(() => null) : null,
    ]);
    // Numbers that couldn't be loaded again are not left standing as if they were current.
    setRequests(r);
    setStock(s);
    setFailed((seesRequests && !r) || (seesStock && !s));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, branchId, seesRequests, seesStock, reload]);
  useLive(load);

  const at = { orgId, ...(branchId ? { branchId } : {}) };
  const openRequests = (tab: RequestTab) => router.push({ pathname: "/organization/blood-requests/[orgId]", params: { ...at, tab } });
  const openStock = () => router.push({ pathname: "/organization/stock/[orgId]", params: at });
  const waiting = requests?.counts.waiting ?? 0;
  const oldest = requests && !requests.hasMore ? agoView(oldestWaiting(requests.items)) : null;
  const bars = stock ? groupBars(stock.branches.filter((b) => !branchId || b.id === branchId), component) : null;
  const most = Math.max(1, ...(bars ?? []).map((b) => b.free + b.held));

  return (
    <>
      {failed && (
        <Card style={styles.card}>
          <Text style={[styles.body, { color: d.ink, textAlign: align }]}>{t("couldntLoadToday")}</Text>
          <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12, alignSelf: align === "right" ? "flex-end" : "flex-start" }} />
        </Card>
      )}
      {requests && (
        <View style={[styles.hero, { backgroundColor: waiting ? d.garnet : d.surface, borderColor: waiting ? d.garnet : d.border }]}>
          <Text style={[styles.heroTitle, { color: waiting ? "#FFFFFF" : d.ink, textAlign: align }]}>{waiting ? t(waiting === 1 ? "oneWaiting" : "manyWaiting", { n: waiting }) : t("noneWaitingToday")}</Text>
          {!!waiting && oldest && <Text style={[styles.body, { color: "#FBE3EA", textAlign: align, marginTop: 4 }]}>{t("oldestSent", { ago: t(oldest.key, { n: oldest.n }) })}</Text>}
          <Pressable onPress={() => openRequests("waiting")} accessibilityRole="button" style={({ pressed }) => [styles.heroButton, { alignSelf: align === "right" ? "flex-end" : "flex-start", backgroundColor: waiting ? "#FFFFFF" : d.garnetTint, opacity: pressed ? 0.85 : 1 }]}>
            <Text style={[styles.heroButtonText, { color: waiting ? "#8A1C3B" : d.garnetInk }]}>{t("brOpenList")}</Text>
          </Pressable>
        </View>
      )}

      {children}

      {bars && stock && (
        <>
          <SectionLabel style={styles.section}>{t("stockToPromise")}</SectionLabel>
          <Chips options={stock.components.map((c) => ({ id: c, label: names.component(c) }))} value={component} onSelect={setComponent} />
          <Pressable onPress={openStock} accessibilityRole="button" accessibilityLabel={t("bloodStockTitle")} style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1, marginTop: 12 })}>
            <Card style={styles.card}>
              {bars.map((b) => (
                <View key={b.group} style={[styles.bar, { flexDirection: row }]} accessible accessibilityLabel={`${b.group}: ${t("freeAndHeld", { free: b.free, held: b.held })}`}>
                  <Text style={[styles.group, { color: d.ink, textAlign: align }]}>{b.group}</Text>
                  <View style={[styles.track, { flexDirection: row, backgroundColor: d.track }]}>
                    <View style={{ width: `${(100 * b.free) / most}%`, backgroundColor: d.garnet }} />
                    <View style={{ width: `${(100 * b.held) / most}%`, backgroundColor: "#D68FA5" }} />
                  </View>
                  <Text style={[styles.count, { color: b.free ? d.ink : d.red, textAlign: align === "right" ? "left" : "right" }]}>{t("freeAndHeld", { free: b.free, held: b.held })}</Text>
                </View>
              ))}
            </Card>
          </Pressable>
        </>
      )}

      {requests && (
        <View style={[styles.tiles, { flexDirection: row }]}>
          {([["ready", "brReady"], ["held", "brHeldNotReady"], ["needs_info", "brWaitingReply"]] as const).map(([tab, label]) => (
            <Pressable key={tab} onPress={() => openRequests(tab)} accessibilityRole="button" style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.85 : 1 })}>
              <Card style={styles.tile}>
                <Text style={[styles.tileValue, { color: d.ink, textAlign: align }]}>{requests.counts[tab]}</Text>
                <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{t(label)}</Text>
              </Card>
            </Pressable>
          ))}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 14, padding: 16 },
  section: { marginTop: 8, marginBottom: 4 },
  hero: { borderRadius: 20, borderWidth: 1, padding: 18, marginBottom: 14 },
  heroTitle: { ...textStyle("h3") },
  heroButton: { minHeight: 44, borderRadius: 14, paddingHorizontal: 18, justifyContent: "center", marginTop: 14 },
  heroButtonText: { ...textStyle("label", "semibold") },
  body: { ...textStyle("body") },
  meta: { ...textStyle("bodySmall"), marginTop: 2 },
  bar: { alignItems: "center", gap: 10, minHeight: 32 },
  group: { ...textStyle("label", "bold"), width: 38 },
  track: { flex: 1, height: 12, borderRadius: 6, overflow: "hidden", gap: 1 },
  count: { ...textStyle("bodySmall"), width: 112 },
  tiles: { gap: 10, marginBottom: 12 },
  tile: { padding: 14, flex: 1 },
  tileValue: { ...textStyle("h2") },
});
