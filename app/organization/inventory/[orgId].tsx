import React, { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, Pressable, RefreshControl, StyleSheet } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../src/components/RequireAuth";
import { Card, DetailHeader, FormField, LargeButton, SectionLabel, SmallButton, StatusPill } from "../../../src/components/DesignKit";
import Icon from "../../../src/components/Icon";
import Skeleton from "../../../src/components/Skeleton";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useAlert } from "../../../src/context/AlertContext";
import { useOrgText, OrgTextKey } from "../../../src/i18n/organizationTranslations";
import { workspaceApi, InventoryLot, InventoryMovement, InventorySummary, StockLevel } from "../../../src/api/organizations";
import { errorCode, errorMessage, fieldErrors, isoToDisplayDate } from "../../../src/organizations/wizard";
import {
  BLOOD_GROUPS,
  COMPONENTS,
  COMPONENT_KEY,
  DISCARD_REASONS,
  DISCARD_REASON_KEY,
  MOVEMENT_KEY,
  SOURCES,
  SOURCE_KEY,
  STOCK_LEVEL_KEY,
  LotForm,
  emptyLotForm,
  groupTotal,
  lotExpiryView,
  lotPayload,
  pktToday,
  agoView,
} from "../../../src/organizations/workspace";

type LotAction = "issue" | "discard" | "count" | "transfer";
const LEVELS: StockLevel[] = ["none", "low", "medium", "high"];

// Blood inventory of a verified blood bank (F6): units per blood group and component at
// each branch, batches with their expiry, and every change with who made it. Branches
// that don't count units can set the public level of each blood group instead.
function InventoryScreen() {
  const d = useDesign();
  const { t: tk, isRTL } = useOrgText();
  // Keys here are often built from server values (components, reasons), so not literal.
  const t = (k: string, vars?: Record<string, string | number>) => tk(k as OrgTextKey, vars);
  const router = useRouter();
  const alert = useAlert();
  const params = useLocalSearchParams<{ orgId: string; branchId?: string }>();
  const orgId = String(params.orgId);
  const [summary, setSummary] = useState<InventorySummary | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [branchId, setBranchId] = useState<string | null>(params.branchId ? String(params.branchId) : null);
  const [tab, setTab] = useState<"stock" | "history">("stock");
  const [group, setGroup] = useState<string | null>(null);
  const [lots, setLots] = useState<InventoryLot[] | null>(null);
  const [lotTotal, setLotTotal] = useState(0);
  const [moves, setMoves] = useState<InventoryMovement[] | null>(null);
  const [movesMore, setMovesMore] = useState(false);
  const [busy, setBusy] = useState("");
  const [receiving, setReceiving] = useState(false);
  const [form, setForm] = useState<LotForm>(emptyLotForm());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [action, setAction] = useState<{ lot: InventoryLot; kind: LotAction } | null>(null);
  const [act, setAct] = useState({ units: "", reason: "", note: "", toBranchId: "" });
  const [actErrors, setActErrors] = useState<Record<string, string>>({});
  const [levels, setLevels] = useState<Record<string, StockLevel> | null>(null);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  const start = isRTL ? "flex-end" : "flex-start";

  const branch = summary?.branches.find((b) => b.id === branchId) ?? summary?.branches[0] ?? null;
  const canUpdate = !!summary?.canUpdate;

  const loadSummary = useCallback(async () => {
    try {
      const s = await workspaceApi.inventory(orgId);
      setSummary(s);
      setFailed(false);
      setBranchId((cur) => (cur && s.branches.some((b) => b.id === cur) ? cur : s.branches[0]?.id ?? null));
    } catch {
      setFailed(true);
    }
  }, [orgId]);

  const loadLots = useCallback(async () => {
    if (!branch || branch.mode !== "units") {
      setLots([]);
      return;
    }
    try {
      const r = await workspaceApi.lots(orgId, { branchId: branch.id, ...(group ? { bloodGroup: group } : {}) });
      setLots(r.items);
      setLotTotal(r.total);
    } catch {
      setLots(null);
    }
  }, [orgId, branch?.id, branch?.mode, group]);

  const loadMoves = useCallback(
    async (more = false) => {
      if (!branch) return;
      try {
        const before = more && moves?.length ? moves[moves.length - 1].id : undefined;
        const r = await workspaceApi.movements(orgId, { branchId: branch.id, before, limit: 30 });
        setMoves(more && moves ? [...moves, ...r.items] : r.items);
        setMovesMore(r.hasMore);
      } catch {
        if (!more) setMoves(null);
      }
    },
    [orgId, branch?.id, moves],
  );

  useFocusEffect(
    useCallback(() => {
      loadSummary();
    }, [loadSummary]),
  );
  useEffect(() => {
    loadLots();
  }, [loadLots]);
  useEffect(() => {
    if (tab === "history") loadMoves(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, branch?.id]);
  useEffect(() => {
    setLevels(branch && branch.mode === "levels" ? Object.fromEntries(branch.publicStock.map((s) => [s.bloodGroup, s.level])) : null);
  }, [branch?.id, branch?.mode, branch?.stockUpdatedAt]);

  const refreshAll = async () => {
    await loadSummary();
    await loadLots();
    if (tab === "history") await loadMoves(false);
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/organization/org/[orgId]", params: { orgId } }));
  const ago = (iso: string | null) => {
    const a = agoView(iso);
    return a ? t(a.key, { n: a.n }) : "";
  };
  const localError = (k?: string) => (k ? (k.includes(" ") ? k : t(k)) : undefined);

  const receive = async () => {
    if (!branch || busy) return;
    const { payload, errors: local } = lotPayload(form, pktToday());
    if (Object.keys(local).length) {
      setErrors(local);
      return;
    }
    setBusy("receive");
    try {
      await workspaceApi.receiveLot(orgId, { ...payload, branchId: branch.id });
      setReceiving(false);
      setForm(emptyLotForm());
      setErrors({});
      await refreshAll();
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(fields);
      if (!Object.keys(fields).length) alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
    } finally {
      setBusy("");
    }
  };

  const openAction = (lot: InventoryLot, kind: LotAction) => {
    setAction({ lot, kind });
    setAct({ units: kind === "count" ? String(lot.units) : "", reason: lot.daysLeft <= 0 ? "expired" : "", note: "", toBranchId: "" });
    setActErrors({});
  };

  const runAction = async () => {
    if (!action || busy) return;
    const { lot, kind } = action;
    const n = Number(act.units.trim());
    const local: Record<string, string> = {};
    if (!/^\d+$/.test(act.units.trim()) || (kind !== "count" && n < 1)) local.units = "unitsRange";
    if (kind === "discard" && !act.reason) local.reason = "chooseReason";
    if (kind === "count" && act.note.trim().length < 5) local.note = "countReasonNeeded";
    if (kind === "transfer" && !act.toBranchId) local.toBranchId = "chooseBranch";
    if (Object.keys(local).length) {
      setActErrors(local);
      return;
    }
    const body: Record<string, unknown> = { units: n, note: act.note.trim() };
    if (kind === "discard") body.reason = act.reason;
    if (kind === "count") body.revision = lot.revision;
    if (kind === "transfer") body.toBranchId = act.toBranchId;
    setBusy(`act:${lot.id}`);
    try {
      await workspaceApi.lotAction(orgId, lot.id, kind, body);
      setAction(null);
      await refreshAll();
    } catch (err) {
      const fields = fieldErrors(err);
      setActErrors(fields);
      const code = errorCode(err);
      if (code === "STALE" || code === "NOT_ENOUGH_UNITS" || code === "LOT_EXPIRED") {
        alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
        setAction(null);
        refreshAll();
      } else if (!Object.keys(fields).length) alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
    } finally {
      setBusy("");
    }
  };

  const saveLevels = async () => {
    if (!branch || !levels || busy) return;
    setBusy("levels");
    try {
      await workspaceApi.setLevels(orgId, branch.id, BLOOD_GROUPS.map((g) => ({ bloodGroup: g, level: levels[g] ?? "none" })));
      await loadSummary();
    } catch (err) {
      alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
    } finally {
      setBusy("");
    }
  };

  const levelColor = (level: string) =>
    level === "high" ? { bg: d.okBg, fg: d.okText } : level === "medium" ? { bg: d.tealTint, fg: d.teal } : level === "low" ? { bg: d.warnBg, fg: "#7A4E06" } : { bg: d.redTint, fg: d.red };

  const Chips = ({ options, value, onSelect, label }: { options: { id: string; label: string }[]; value: string | null; onSelect: (id: string) => void; label?: string }) => (
    <View style={{ marginTop: 10 }}>
      {label ? <Text style={[styles.label, { color: d.text2, textAlign: align }]}>{label}</Text> : null}
      <View style={[styles.chips, { flexDirection: rowDir }]}>
        {options.map((o) => {
          const on = value === o.id;
          return (
            <Pressable
              key={o.id}
              onPress={() => onSelect(o.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={[styles.chip, { backgroundColor: on ? d.ink : d.surface, borderColor: on ? d.ink : d.border }]}
            >
              <Text style={[styles.meta, { marginTop: 0, color: on ? d.surface : d.ink }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
  const ErrorText = ({ k }: { k?: string }) => (k ? <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{localError(k)}</Text> : null);

  if (failed && !summary)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("inventoryTitle")} onBack={goBack} />
        <Card style={styles.card}>
          <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t("couldntLoadInventory")}</Text>
          <SmallButton label={t("tryAgain")} onPress={loadSummary} style={{ marginTop: 12, alignSelf: start }} />
        </Card>
      </View>
    );

  const otherBranches = summary ? summary.branches.filter((b) => b.id !== branch?.id) : [];

  const lotCard = (lot: InventoryLot) => {
    const exp = lotExpiryView(lot.daysLeft);
    const open = action?.lot.id === lot.id ? action.kind : null;
    return (
      <Card key={lot.id} style={styles.card}>
        <View style={[styles.row, { flexDirection: rowDir }]}>
          <View style={[styles.groupBadge, { backgroundColor: d.redTint }]}>
            <Text style={[styles.groupText, { color: d.red }]}>{lot.bloodGroup}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>
              {t("unitsOf", { n: lot.units, component: t(COMPONENT_KEY[lot.component]) })}
            </Text>
            <Text style={[styles.meta, { color: exp.urgent ? d.red : d.text2, textAlign: align }]}>
              {t(exp.key, { n: exp.n })} · {isoToDisplayDate(lot.expiresOn)}
            </Text>
            <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>
              {t("collectedOn", { date: isoToDisplayDate(lot.collectedOn) })}
              {lot.reference ? ` · ${lot.reference}` : ""} · {t(SOURCE_KEY[lot.source] ?? "sourceOther")}
            </Text>
          </View>
        </View>
        {canUpdate && !open && (
          <View style={[styles.actions, { flexDirection: rowDir }]}>
            {lot.daysLeft > 0 && <SmallButton label={t("issueUnits")} height={34} variant="primary" onPress={() => openAction(lot, "issue")} />}
            <SmallButton label={t("discardUnits")} height={34} variant="dangerOutline" onPress={() => openAction(lot, "discard")} />
            <SmallButton label={t("countUnits")} height={34} onPress={() => openAction(lot, "count")} />
            {lot.daysLeft > 0 && otherBranches.length > 0 && <SmallButton label={t("transferUnits")} height={34} onPress={() => openAction(lot, "transfer")} />}
          </View>
        )}
        {open && (
          <View style={{ marginTop: 12 }}>
            <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t(`${open}Title`)}</Text>
            <FormField
              label={open === "count" ? t("countedUnits") : t("unitsLabel")}
              value={act.units}
              onChangeText={(x: string) => setAct({ ...act, units: x.replace(/[^0-9]/g, "") })}
              keyboardType="number-pad"
              maxLength={3}
              error={localError(actErrors.units)}
            />
            {open === "discard" && (
              <>
                <Chips label={t("discardReason")} options={DISCARD_REASONS.map((r) => ({ id: r, label: t(DISCARD_REASON_KEY[r]) }))} value={act.reason} onSelect={(r) => setAct({ ...act, reason: r })} />
                <ErrorText k={actErrors.reason} />
              </>
            )}
            {open === "transfer" && (
              <>
                <Chips label={t("transferTo")} options={otherBranches.map((b) => ({ id: b.id, label: b.name }))} value={act.toBranchId} onSelect={(id) => setAct({ ...act, toBranchId: id })} />
                <ErrorText k={actErrors.toBranchId} />
              </>
            )}
            <FormField
              label={open === "count" ? t("countReason") : t("noteOptional")}
              value={act.note}
              onChangeText={(x: string) => setAct({ ...act, note: x })}
              maxLength={300}
              error={localError(actErrors.note)}
            />
            <View style={[styles.actions, { flexDirection: rowDir }]}>
              <SmallButton label={t("cancel")} onPress={() => setAction(null)} />
              <SmallButton label={t(`${open}Confirm`)} variant={open === "discard" ? "red" : "primary"} loading={busy === `act:${lot.id}`} onPress={runAction} />
            </View>
          </View>
        )}
      </Card>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("inventoryTitle")} subtitle={branch?.name} onBack={goBack} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await refreshAll(); setRefreshing(false); }} />}
      >
        {!summary ? (
          [0, 1].map((i) => (
            <Card key={i} style={styles.card}>
              <Skeleton width="50%" height={16} style={{ marginBottom: 8 }} />
              <Skeleton width="80%" height={12} />
            </Card>
          ))
        ) : !branch ? (
          <Card style={styles.card}>
            <Text style={[styles.body, { color: d.text2, textAlign: align, marginTop: 0 }]}>{t("inventoryNoBranches")}</Text>
          </Card>
        ) : (
          <>
            {summary.branches.length > 1 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: rowDir, gap: 8, paddingBottom: 12 }}>
                {summary.branches.map((b) => {
                  const on = b.id === branch.id;
                  return (
                    <Pressable
                      key={b.id}
                      onPress={() => { setBranchId(b.id); setGroup(null); setAction(null); setReceiving(false); }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      style={[styles.chip, { backgroundColor: on ? d.ink : d.surface, borderColor: on ? d.ink : d.border }]}
                    >
                      <Text style={[styles.meta, { marginTop: 0, color: on ? d.surface : d.ink }]}>{b.name}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            <View style={[styles.tabs, { flexDirection: rowDir, borderColor: d.border }]}>
              {(["stock", "history"] as const).map((k) => (
                <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} style={[styles.tab, tab === k ? { backgroundColor: d.surface } : null]}>
                  <Text style={[styles.label, { color: tab === k ? d.ink : d.text2, marginBottom: 0 }]}>{t(k === "stock" ? "tabStock" : "tabHistory")}</Text>
                </Pressable>
              ))}
            </View>

            {!canUpdate && (
              <View style={[styles.banner, { backgroundColor: d.tealTint, flexDirection: rowDir }]}>
                <Icon symbol="info" size={18} color={d.teal} />
                <Text style={[styles.meta, { color: d.ink, flex: 1, marginTop: 0, marginHorizontal: 8, textAlign: align }]}>{t("inventoryReadOnly")}</Text>
              </View>
            )}

            {tab === "stock" && branch.mode === "units" && (
              <>
                {branch.expiringSoon.units > 0 && (
                  <View style={[styles.banner, { backgroundColor: d.warnBg, flexDirection: rowDir }]}>
                    <Icon symbol="hourglass" size={18} color="#7A4E06" />
                    <Text style={[styles.meta, { color: d.ink, flex: 1, marginTop: 0, marginHorizontal: 8, textAlign: align }]}>
                      {t("expiringBanner", { n: branch.expiringSoon.units, days: summary.expiringDays })}
                    </Text>
                  </View>
                )}
                <Card style={styles.card}>
                  <View style={[styles.row, { flexDirection: rowDir }]}>
                    <Text style={[styles.label, { color: d.ink, flex: 1, marginBottom: 0, textAlign: align }]}>{t("unitsInStock", { n: branch.totalUnits })}</Text>
                    <StatusPill kind={branch.listed ? "ok" : "neutral"} icon={branch.listed ? "verified" : "visibilityOff"} label={t(branch.listed ? "branchListed" : "branchHidden")} />
                  </View>
                  <View style={[styles.grid, { flexDirection: rowDir }]}>
                    {branch.counts.map((c) => {
                      const on = group === c.bloodGroup;
                      const col = levelColor(c.level);
                      return (
                        <Pressable
                          key={c.bloodGroup}
                          onPress={() => setGroup(on ? null : c.bloodGroup)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: on }}
                          accessibilityLabel={`${c.bloodGroup} ${groupTotal(c.byComponent)} ${t(STOCK_LEVEL_KEY[c.level])}`}
                          style={[styles.cell, { backgroundColor: col.bg, borderColor: on ? d.ink : "transparent" }]}
                        >
                          <Text style={[styles.groupText, { color: d.ink }]}>{c.bloodGroup}</Text>
                          <Text style={[styles.cellCount, { color: d.ink }]}>{groupTotal(c.byComponent)}</Text>
                          <Text style={[styles.meta, { color: col.fg, marginTop: 0 }]}>{t(STOCK_LEVEL_KEY[c.level])}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t("levelsExplain", { low: summary.levels.low, medium: summary.levels.medium, high: summary.levels.high })}</Text>
                </Card>
              </>
            )}

            {tab === "stock" && branch.mode === "levels" && levels && (
              <Card style={styles.card}>
                <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t("levelsTitle")}</Text>
                <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
                  {branch.stockUpdatedAt ? t("updatedTemplate", { ago: ago(branch.stockUpdatedAt) }) : t("stockNotSet")}
                </Text>
                {BLOOD_GROUPS.map((g) => (
                  <View key={g} style={[styles.levelRow, { flexDirection: rowDir }]}>
                    <Text style={[styles.groupText, { color: d.ink, width: 44, textAlign: align }]}>{g}</Text>
                    <View style={[styles.chips, { flexDirection: rowDir, flex: 1 }]}>
                      {LEVELS.map((l) => {
                        const on = levels[g] === l;
                        const col = levelColor(l);
                        return (
                          <Pressable
                            key={l}
                            disabled={!canUpdate}
                            onPress={() => setLevels({ ...levels, [g]: l })}
                            accessibilityRole="button"
                            accessibilityState={{ selected: on, disabled: !canUpdate }}
                            accessibilityLabel={`${g} ${t(STOCK_LEVEL_KEY[l])}`}
                            style={[styles.chip, { paddingHorizontal: 10, backgroundColor: on ? col.bg : d.surface, borderColor: on ? col.fg : d.border }]}
                          >
                            <Text style={[styles.meta, { marginTop: 0, color: on ? col.fg : d.text2 }]}>{t(STOCK_LEVEL_KEY[l])}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ))}
                {canUpdate && <SmallButton label={t("saveLevels")} variant="primary" loading={busy === "levels"} onPress={saveLevels} style={{ marginTop: 14, alignSelf: start }} />}
                <Text style={[styles.meta, { color: d.muted, textAlign: align, marginTop: 12 }]}>{t("levelsModeExplain")}</Text>
              </Card>
            )}

            {tab === "stock" && canUpdate && (
              <>
                {!receiving ? (
                  <LargeButton label={t("receiveUnits")} onPress={() => { setReceiving(true); setErrors({}); setForm({ ...emptyLotForm(), bloodGroup: group ?? "" }); }} />
                ) : (
                  <Card style={styles.card}>
                    <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t("receiveTitle")}</Text>
                    <Chips label={t("bloodGroupLabel")} options={BLOOD_GROUPS.map((g) => ({ id: g, label: g }))} value={form.bloodGroup} onSelect={(g) => setForm({ ...form, bloodGroup: g })} />
                    <ErrorText k={errors.bloodGroup} />
                    <Chips label={t("componentLabel")} options={COMPONENTS.map((c) => ({ id: c, label: t(COMPONENT_KEY[c]) }))} value={form.component} onSelect={(c) => setForm({ ...form, component: c })} />
                    <ErrorText k={errors.component} />
                    <FormField label={t("unitsLabel")} value={form.units} onChangeText={(x: string) => setForm({ ...form, units: x.replace(/[^0-9]/g, "") })} keyboardType="number-pad" maxLength={3} error={localError(errors.units)} />
                    <FormField label={t("collectedOnLabel")} placeholder="DD/MM/YYYY" value={form.collectedOn} onChangeText={(x: string) => setForm({ ...form, collectedOn: x })} maxLength={10} error={localError(errors.collectedOn)} />
                    <FormField label={t("expiresOnLabel")} placeholder="DD/MM/YYYY" value={form.expiresOn} onChangeText={(x: string) => setForm({ ...form, expiresOn: x })} maxLength={10} error={localError(errors.expiresOn)} />
                    <FormField label={t("bagReference")} value={form.reference} onChangeText={(x: string) => setForm({ ...form, reference: x })} maxLength={60} error={localError(errors.reference)} />
                    <Chips label={t("sourceLabel")} options={SOURCES.map((s) => ({ id: s, label: t(SOURCE_KEY[s]) }))} value={form.source} onSelect={(s) => setForm({ ...form, source: s })} />
                    {branch.mode === "levels" && <Text style={[styles.meta, { color: d.muted, textAlign: align, marginTop: 10 }]}>{t("switchToUnitsNote")}</Text>}
                    <View style={[styles.actions, { flexDirection: rowDir }]}>
                      <SmallButton label={t("cancel")} onPress={() => setReceiving(false)} />
                      <SmallButton label={t("addToStock")} variant="primary" loading={busy === "receive"} onPress={receive} />
                    </View>
                  </Card>
                )}
              </>
            )}

            {tab === "stock" && branch.mode === "units" && (
              <>
                <SectionLabel style={styles.section}>{group ? t("batchesOfGroup", { group, n: lotTotal }) : t("batchesTemplate", { n: lotTotal })}</SectionLabel>
                {lots === null ? (
                  <Card style={styles.card}>
                    <Text style={[styles.body, { color: d.text2, textAlign: align, marginTop: 0 }]}>{t("couldntLoadInventory")}</Text>
                    <SmallButton label={t("tryAgain")} onPress={loadLots} style={{ marginTop: 12, alignSelf: start }} />
                  </Card>
                ) : lots.length === 0 ? (
                  <Text style={[styles.body, { color: d.muted, textAlign: align }]}>{t("noBatches")}</Text>
                ) : (
                  lots.map(lotCard)
                )}
                {lots && lotTotal > lots.length && <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t("moreBatchesHint", { n: lotTotal - lots.length })}</Text>}
              </>
            )}

            {tab === "history" &&
              (moves === null ? (
                <Card style={styles.card}>
                  <Text style={[styles.body, { color: d.text2, textAlign: align, marginTop: 0 }]}>{t("couldntLoadInventory")}</Text>
                  <SmallButton label={t("tryAgain")} onPress={() => loadMoves(false)} style={{ marginTop: 12, alignSelf: start }} />
                </Card>
              ) : moves.length === 0 ? (
                <Text style={[styles.body, { color: d.muted, textAlign: align }]}>{t("noMovements")}</Text>
              ) : (
                <Card style={styles.card}>
                  {moves.map((m, i) => (
                    <View key={m.id} style={[styles.moveRow, { flexDirection: rowDir, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: d.border }]}>
                      <Text style={[styles.groupText, { color: d.ink, width: 44, textAlign: align }]}>{m.bloodGroup}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.body, { color: d.ink, marginTop: 0, textAlign: align }]}>
                          {t(MOVEMENT_KEY[m.type] ?? "moveOther")} · {t(COMPONENT_KEY[m.component])}
                        </Text>
                        <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>
                          {[m.actorName || t("systemActor"), ago(m.at), m.reason && DISCARD_REASON_KEY[m.reason] && m.type === "discarded" ? t(DISCARD_REASON_KEY[m.reason]) : "", m.note]
                            .filter(Boolean)
                            .join(" · ")}
                        </Text>
                      </View>
                      <Text style={[styles.label, { color: m.units < 0 ? d.red : d.okText, marginBottom: 0 }]}>{m.units > 0 ? `+${m.units}` : m.units}</Text>
                    </View>
                  ))}
                  {movesMore && <SmallButton label={t("showMore")} onPress={() => loadMoves(true)} style={{ marginTop: 12, alignSelf: start }} />}
                </Card>
              ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

export default function InventoryRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <InventoryScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  section: { marginTop: 12, marginBottom: 6 },
  card: { marginBottom: 12, padding: 18 },
  row: { alignItems: "center", gap: 12 },
  cardTitle: { ...textStyle("h4") },
  body: { ...textStyle("body"), marginTop: 8 },
  meta: { ...textStyle("bodySmall"), marginTop: 4 },
  label: { ...textStyle("label", "semibold"), marginBottom: 6 },
  actions: { justifyContent: "flex-end", gap: 8, marginTop: 12, flexWrap: "wrap" },
  chips: { flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 7 },
  tabs: { borderWidth: 1, borderRadius: 12, padding: 4, marginBottom: 12, gap: 4 },
  tab: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 9 },
  banner: { borderRadius: 12, padding: 12, marginBottom: 12, alignItems: "flex-start" },
  grid: { flexWrap: "wrap", gap: 8, marginTop: 12, marginBottom: 6 },
  cell: { width: "22%", flexGrow: 1, borderRadius: 12, paddingVertical: 10, alignItems: "center", borderWidth: 2 },
  cellCount: { ...textStyle("h4") },
  groupText: { ...textStyle("label", "semibold") },
  groupBadge: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  levelRow: { alignItems: "center", gap: 8, marginTop: 10 },
  moveRow: { alignItems: "center", gap: 10, paddingVertical: 10 },
});
