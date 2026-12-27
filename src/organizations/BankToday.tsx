// What a blood bank's staff see first: the requests waiting for an answer, what else needs
// attention, the blood they can promise, and how today went.
import React, { useCallback, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import type { DashboardAlert } from "../api/organizations";
import { bloodStockApi, type StockOverview } from "../api/bloodStock";
import { staffBloodRequestApi, type RequestTab, type StaffRequestList } from "../api/bloodRequests";
import { F } from "../theme/fonts";
import { BankButton, BankCard, BankRow, BankText, useBankLook, whole } from "./BankKit";
import { BankSheetPick } from "./BankFormParts";
import { useStockText } from "./BloodStockParts";
import { useLive } from "./BloodRequestParts";
import { useOptionNames } from "./BloodBankFields";
import { expiringLines, groupBars, groupStock } from "./bloodStock";
import { oldestWaiting, waitedFor } from "./bloodRequests";
import { groupSign } from "./finder";
import { bankAlert, can } from "./workspace";

export default function BankToday({ orgId, branchId, branches, permissions, alerts, reload, attentionRef, opening, onAlert }: {
  orgId: string;
  branchId: string | null;
  branches: { id: string; name: string }[];
  permissions: string[];
  alerts: DashboardAlert[];
  /** Changes when the page is pulled down, to load again. */
  reload: number;
  attentionRef: React.RefObject<View | null>;
  /** A licence renewal is being started. */
  opening: boolean;
  /** What pressing an alert does, or nothing when this member can't act on it. */
  onAlert: (a: DashboardAlert) => (() => void) | undefined;
}) {
  const { c, row, align, start, isRTL } = useBankLook();
  const { t } = useStockText();
  const names = useOptionNames();
  const router = useRouter();
  const seesRequests = can({ permissions }, "reservations.view");
  const seesStock = can({ permissions }, "inventory.view");
  const [requests, setRequests] = useState<StaffRequestList | null>(null);
  const [stock, setStock] = useState<StockOverview | null>(null);
  const [failed, setFailed] = useState(false);
  const [component, setComponent] = useState("red_cells");
  const [choosing, setChoosing] = useState(false);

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
  const waiting = requests?.counts.waiting ?? 0;
  const oldest = requests && !requests.hasMore ? waitedFor(oldestWaiting(requests.items)) : null;
  const shown = (stock?.branches ?? []).filter((b) => !branchId || b.id === branchId);
  const bars = stock ? groupBars(shown, component) : null;
  const most = Math.max(1, ...(bars ?? []).map((b) => b.free + b.held));
  const count = t(waiting === 1 ? "oneWaiting" : "manyWaiting", { n: waiting });

  // Some lines name the blood itself, which only the stock knows.
  const alertText = (a: DashboardAlert, v: ReturnType<typeof bankAlert>) => {
    const of = stock ? stock.branches.filter((b) => b.id === a.branchId) : [];
    if (a.code === "STOCK_EXPIRING") {
      const lines = expiringLines(of);
      const rest = lines.slice(3).reduce((n, x) => n + x.n, 0);
      return [...lines.slice(0, 3).map((x) => `${whole(`${x.n} ${groupSign(x.group)}`)} ${names.component(x.component).toLowerCase()}`), rest ? t("attMore", { n: rest }) : ""].filter(Boolean).join(isRTL ? "، " : ", ");
    }
    if (v.textKey === "attGroupStock") return of.length ? t("attGroupStock", groupStock(of, String(v.vars.group))) : "";
    return v.textKey ? t(v.textKey, signs(v.vars)) : "";
  };
  const signs = (vars: Record<string, string | number>) => Object.fromEntries(Object.entries(vars).map(([k, x]) => [k, typeof x === "string" ? whole(x.replace(/-/g, "\u2212")) : x]));

  return (
    <>
      {failed && (
        <BankCard>
          <BankText color={c.ink}>{t("couldntLoadToday")}</BankText>
          <BankButton label={t("tryAgain")} onPress={load} />
        </BankCard>
      )}
      {requests && (
        <View style={[styles.hero, { backgroundColor: waiting ? c.maroon : c.surface, borderColor: waiting ? c.maroon : c.line }]}>
          {!!waiting && !!oldest && <BankText size="link" color="#FFFFFF" style={{ fontFamily: F.sansSemi }}>{count}</BankText>}
          <BankText size="page" color={waiting ? "#FFFFFF" : c.ink} style={{ fontSize: 21 }}>{!waiting ? t("noneWaitingToday") : oldest ? t("oldestWaited", { time: t(oldest.key, { n: oldest.n }) }) : count}</BankText>
          <BankButton kind={waiting ? "light" : "outline"} label={t("brOpenList")} onPress={() => openRequests("waiting")} style={[styles.heroButton, { alignSelf: start }]} />
        </View>
      )}

      {alerts.length > 0 && (
        <View ref={attentionRef} collapsable={false} style={{ gap: 16 }}>
          <BankText size="section">{t("needsAttention")}</BankText>
          <BankCard style={{ gap: 14 }}>
            {alerts.map((a, i) => {
              const v = bankAlert(a, can({ permissions }, "licence.renew"));
              const where = a.branchId && branches.length > 1 && !branchId ? branches.find((b) => b.id === a.branchId)?.name : "";
              return <BankRow key={`${a.code}-${a.branchId ?? i}`} icon={v.icon} tone={v.tone} title={t(v.titleKey, signs(v.vars))} text={[where, alertText(a, v)].filter(Boolean).join(": ")} loading={opening && v.action === "renew"} onPress={onAlert(a)} />;
            })}
          </BankCard>
        </View>
      )}

      {bars && stock && (
        <>
          <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
            <BankText size="section" style={{ flex: 1 }}>{t("stockToPromise")}</BankText>
            <Pressable onPress={() => setChoosing(true)} accessibilityRole="button" accessibilityLabel={`${t("componentLabel")}, ${names.component(component)}`} hitSlop={12} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
              <BankText size="link" color={c.maroonInk}>{names.component(component)}</BankText>
            </Pressable>
          </View>
          <Pressable onPress={() => router.push({ pathname: "/organization/stock/[orgId]", params: at })} accessibilityRole="button" accessibilityLabel={t("bloodStockTitle")} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
            <BankCard style={{ gap: 14 }}>
              {bars.map((b) => (
                <View key={b.group} style={[styles.bar, { flexDirection: row }]} accessible accessibilityLabel={`${b.group}: ${t("freeAndHeld", { free: b.free, held: b.held })}`}>
                  <BankText size="strong" style={{ width: 40 }}>{groupSign(b.group)}</BankText>
                  <View style={[styles.track, { flexDirection: row, backgroundColor: c.plainTint }]}>
                    <View style={{ width: `${(100 * b.free) / most}%`, backgroundColor: c.maroon }} />
                    <View style={{ width: `${(100 * b.held) / most}%`, backgroundColor: "#D79AAC" }} />
                  </View>
                  <BankText size="small" style={{ width: isRTL ? 128 : 104, textAlign: align === "right" ? "left" : "right" }}>{t("freeAndHeld", { free: b.free, held: b.held })}</BankText>
                </View>
              ))}
            </BankCard>
          </Pressable>
          {choosing && <BankSheetPick title={t("componentLabel")} options={stock.components.map((x) => ({ id: x, label: names.component(x) }))} value={component} onSelect={setComponent} onClose={() => setChoosing(false)} />}
        </>
      )}

      {requests && (
        <>
          <BankText size="section">{t("barToday")}</BankText>
          <View style={{ flexDirection: row, gap: 8 }}>
            {([["ready", "brToCollect", requests.counts.ready], ["closed", "brCollected", requests.today.collected], ["closed", "brDeclined", requests.today.declined]] as const).map(([tab, label, n]) => (
              <Pressable key={label} onPress={() => openRequests(tab)} accessibilityRole="button" accessibilityLabel={`${t(label)}, ${n}`} style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.8 : 1 })}>
                <BankCard style={styles.tile}>
                  <BankText size="page" style={{ fontSize: 22 }}>{n}</BankText>
                  <BankText size="small">{t(label)}</BankText>
                </BankCard>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 5, borderRadius: 18, borderWidth: 1, padding: 18 },
  heroButton: { minHeight: 46, marginTop: 9 },
  bar: { alignItems: "center", gap: 12, minHeight: 20 },
  track: { flex: 1, height: 12, borderRadius: 6, overflow: "hidden", gap: 2 },
  tile: { padding: 12, gap: 2, flex: 1 },
});
