import React, { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, Pressable, RefreshControl, StyleSheet, Linking } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import MessageProviderButton from "../../../src/components/chat/MessageProviderButton";
import RequireAuth from "../../../src/components/RequireAuth";
import { Card, DetailHeader, FormField, SmallButton, StatusPill, Toggle } from "../../../src/components/DesignKit";
import Icon from "../../../src/components/Icon";
import Skeleton from "../../../src/components/Skeleton";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useAlert } from "../../../src/context/AlertContext";
import { useOrgText, OrgTextKey } from "../../../src/i18n/organizationTranslations";
import { workspaceApi, InventorySummary, StaffReservation, StaffReservationList } from "../../../src/api/organizations";
import { errorCode, errorMessage, fieldErrors, isoToDisplayDate } from "../../../src/organizations/wizard";
import { DECLINE_REASON_KEY, HOLD_OPTIONS, agoView, holdLeftView, reservationHistoryKey, reservationMeta } from "../../../src/organizations/workspace";

type Panel = { id: string; kind: "confirm" | "decline" | "fulfil" } | null;

// Blood reservations at a verified blood bank (F8): the waiting queue oldest first,
// confirm with a hold time, decline with a reason, hand over (taking the units from
// stock when the branch counts units) or mark a no-show. Closed ones keep their history.
function ReservationsScreen() {
  const d = useDesign();
  const { t: tk, isRTL } = useOrgText();
  const t = (k: string, vars?: Record<string, string | number>) => tk(k as OrgTextKey, vars);
  const router = useRouter();
  const alert = useAlert();
  const params = useLocalSearchParams<{ orgId: string; id?: string; branchId?: string }>();
  const orgId = String(params.orgId);
  const [tab, setTab] = useState<"open" | "closed">("open");
  const [branchId, setBranchId] = useState<string | null>(params.branchId ? String(params.branchId) : null);
  const [data, setData] = useState<StaffReservationList | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [inv, setInv] = useState<InventorySummary | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [hold, setHold] = useState(24);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [fromStock, setFromStock] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [openHistory, setOpenHistory] = useState<string | null>(params.id ? String(params.id) : null);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  const start = isRTL ? "flex-end" : "flex-start";

  const load = useCallback(
    async (more = false) => {
      try {
        const before = more && data?.items.length ? data.items[data.items.length - 1].id : undefined;
        const r = await workspaceApi.reservations(orgId, { branchId, status: tab, before });
        setData((cur) => (more && cur ? { ...r, items: [...cur.items, ...r.items] } : r));
        setFailed(false);
      } catch {
        if (!more) setFailed(true);
      }
    },
    [orgId, branchId, tab, data],
  );

  useFocusEffect(
    useCallback(() => {
      load(false);
      workspaceApi.inventory(orgId).then(setInv).catch(() => setInv(null));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [orgId, branchId, tab]),
  );
  useEffect(() => {
    setData(null);
    setPanel(null);
  }, [tab, branchId]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/organization/org/[orgId]", params: { orgId } }));
  const ago = (iso: string | null) => {
    const a = agoView(iso);
    return a ? t(a.key, { n: a.n }) : "";
  };
  const branchName = (id: string | null) => inv?.branches.find((b) => b.id === id)?.name ?? "";
  const countsUnits = (id: string | null) => inv?.branches.find((b) => b.id === id)?.mode === "units";

  const openPanel = (r: StaffReservation, kind: "confirm" | "decline" | "fulfil") => {
    setPanel({ id: r.id, kind });
    setHold(data?.limits.holdHoursDefault ?? 24);
    setReason("");
    setNote("");
    setErrors({});
    setFromStock(!!inv?.canUpdate && countsUnits(r.branchId));
  };

  const act = async (r: StaffReservation, action: "confirm" | "decline" | "fulfil" | "no-show", extra: Record<string, unknown> = {}) => {
    if (busy) return;
    let body: Record<string, unknown> = { revision: r.revision, ...extra };
    if (action === "confirm") body = { ...body, holdHours: hold, note: note.trim() };
    if (action === "decline") {
      const local: Record<string, string> = {};
      if (!reason) local.reason = t("chooseReason");
      if (reason === "other" && note.trim().length < 5) local.note = t("declineTellWhy");
      if (Object.keys(local).length) return setErrors(local);
      body = { ...body, reason, note: note.trim() };
    }
    if (action === "fulfil") body = { ...body, issueFromStock: fromStock };
    setBusy(`${action}:${r.id}`);
    try {
      await workspaceApi.reservationAction(orgId, r.id, action, body);
      setPanel(null);
      await load(false);
    } catch (err) {
      const code = errorCode(err);
      if (code === "LOW_STOCK") {
        alert(t("lowStockTitle"), errorMessage(err, ""), [
          { text: t("cancel"), style: "cancel" },
          { text: t("confirmAnyway"), onPress: () => act(r, "confirm", { confirmAnyway: true }) },
        ]);
      } else if (code === "STALE") {
        alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
        setPanel(null);
        load(false);
      } else {
        const fields = fieldErrors(err);
        setErrors(fields);
        if (!Object.keys(fields).length) alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
      }
    } finally {
      setBusy("");
    }
  };

  const confirmNoShow = (r: StaffReservation) =>
    alert(t("noShowTitle"), t("noShowBody", { name: r.requesterName || t("theRequester") }), [
      { text: t("cancel"), style: "cancel" },
      { text: t("markNoShow"), style: "destructive", onPress: () => act(r, "no-show") },
    ]);

  const Chips = ({ options, value, onSelect }: { options: { id: string; label: string }[]; value: string; onSelect: (id: string) => void }) => (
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
  );

  const card = (r: StaffReservation) => {
    const meta = reservationMeta(r.status);
    const left = r.status === "confirmed" ? holdLeftView(r.holdUntil) : null;
    const p = panel?.id === r.id ? panel.kind : null;
    const canManage = !!data?.canManage;
    const waitingMins = r.status === "pending" ? Math.floor((Date.now() - Date.parse(r.createdAt)) / 60000) : 0;
    return (
      <Card key={r.id} style={[styles.card, r.status === "pending" && waitingMins >= 120 ? { borderColor: d.red, borderWidth: 1 } : null]}>
        <View style={[styles.row, { flexDirection: rowDir }]}>
          <View style={[styles.groupBadge, { backgroundColor: d.redTint }]}>
            <Text style={[styles.groupText, { color: d.red }]}>{r.bloodGroup}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]} numberOfLines={1}>
              {r.requesterName || t("theRequester")}
            </Text>
            <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
              {t("unitsCount", { n: r.units })} · {ago(r.createdAt)}
              {branchName(r.branchId) && (inv?.branches.length ?? 0) > 1 ? ` · ${branchName(r.branchId)}` : ""}
            </Text>
          </View>
          <StatusPill kind={meta.kind} icon={meta.icon} label={t(meta.labelKey)} />
        </View>
        {!!r.neededBy && <Text style={[styles.body, { color: d.ink, textAlign: align }]}>{t("neededByLine", { date: isoToDisplayDate(r.neededBy) })}</Text>}
        {!!r.note && <Text style={[styles.body, { color: d.ink, textAlign: align }]}>“{r.note}”</Text>}
        {left && <Text style={[styles.meta, { color: left.key === "holdEnded" ? d.red : d.okText, textAlign: align }]}>{t(left.key, { n: left.n })}</Text>}
        {r.status === "declined" && r.declineReason ? <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t(DECLINE_REASON_KEY[r.declineReason] ?? "declineOther")}</Text> : null}
        {r.status === "fulfilled" && r.issuedUnits > 0 ? <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t("issuedFromStock", { n: r.issuedUnits })}</Text> : null}

        {canManage && !p && (r.status === "pending" || r.status === "confirmed") && (
          <View style={[styles.actions, { flexDirection: rowDir }]}>
            <MessageProviderButton kind="bloodbank_reservation" refId={r.id} as="org" height={34} />
            {!!r.requesterPhone && <SmallButton label={t("callRequester")} height={34} onPress={() => Linking.openURL(`tel:${r.requesterPhone}`)} />}
            {r.status === "pending" && (
              <>
                <SmallButton label={t("declineAction")} height={34} variant="dangerOutline" onPress={() => openPanel(r, "decline")} />
                <SmallButton label={t("confirmAction")} height={34} variant="primary" onPress={() => openPanel(r, "confirm")} />
              </>
            )}
            {r.status === "confirmed" && (
              <>
                <SmallButton label={t("markNoShow")} height={34} variant="dangerOutline" loading={busy === `no-show:${r.id}`} onPress={() => confirmNoShow(r)} />
                <SmallButton label={t("handedOver")} height={34} variant="primary" onPress={() => openPanel(r, "fulfil")} />
              </>
            )}
          </View>
        )}

        {p === "confirm" && (
          <View style={{ marginTop: 12 }}>
            <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("holdFor")}</Text>
            <Chips options={HOLD_OPTIONS.filter((h) => h <= (data?.limits.holdHoursMax ?? 72)).map((h) => ({ id: String(h), label: t("hoursShort", { n: h }) }))} value={String(hold)} onSelect={(x) => setHold(Number(x))} />
            {errors.holdHours ? <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{errors.holdHours}</Text> : null}
            <FormField label={t("noteForRequester")} value={note} onChangeText={setNote} maxLength={300} />
            <View style={[styles.actions, { flexDirection: rowDir }]}>
              <SmallButton label={t("cancel")} onPress={() => setPanel(null)} />
              <SmallButton label={t("confirmAction")} variant="primary" loading={busy === `confirm:${r.id}`} onPress={() => act(r, "confirm")} />
            </View>
          </View>
        )}
        {p === "decline" && (
          <View style={{ marginTop: 12 }}>
            <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("declineWhy")}</Text>
            <Chips options={(data?.declineReasons ?? Object.keys(DECLINE_REASON_KEY)).map((x) => ({ id: x, label: t(DECLINE_REASON_KEY[x] ?? "declineOther") }))} value={reason} onSelect={setReason} />
            {errors.reason ? <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{errors.reason}</Text> : null}
            <FormField label={t("noteForRequester")} value={note} onChangeText={setNote} maxLength={300} error={errors.note} />
            <View style={[styles.actions, { flexDirection: rowDir }]}>
              <SmallButton label={t("cancel")} onPress={() => setPanel(null)} />
              <SmallButton label={t("declineAction")} variant="red" loading={busy === `decline:${r.id}`} onPress={() => act(r, "decline")} />
            </View>
          </View>
        )}
        {p === "fulfil" && (
          <View style={{ marginTop: 12 }}>
            <Text style={[styles.body, { color: d.ink, textAlign: align, marginTop: 0 }]}>{t("handOverCheck")}</Text>
            {inv?.canUpdate && countsUnits(r.branchId) ? (
              <View style={[styles.row, { flexDirection: rowDir, marginTop: 10 }]}>
                <Text style={[styles.body, { color: d.ink, flex: 1, marginTop: 0, textAlign: align }]}>{t("takeFromStock", { n: r.units, group: r.bloodGroup })}</Text>
                <Toggle value={fromStock} onChange={setFromStock} />
              </View>
            ) : countsUnits(r.branchId) ? (
              <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t("stockRecordedSeparately")}</Text>
            ) : null}
            <View style={[styles.actions, { flexDirection: rowDir }]}>
              <SmallButton label={t("cancel")} onPress={() => setPanel(null)} />
              <SmallButton label={t("handedOver")} variant="primary" loading={busy === `fulfil:${r.id}`} onPress={() => act(r, "fulfil")} />
            </View>
          </View>
        )}

        <Pressable onPress={() => setOpenHistory(openHistory === r.id ? null : r.id)} accessibilityRole="button" style={{ marginTop: 10, alignSelf: start }}>
          <Text style={[styles.meta, { color: d.teal }]}>{openHistory === r.id ? t("hideHistory") : t("showHistory")}</Text>
        </Pressable>
        {openHistory === r.id &&
          r.history.map((h, i) => (
            <View key={i} style={[styles.histRow, { flexDirection: rowDir }]}>
              <Icon symbol="history" size={14} color={d.muted} />
              <Text style={[styles.meta, { color: d.text2, flex: 1, marginTop: 0, textAlign: align }]}>
                {t(reservationHistoryKey(h), { name: h.byName || t("theRequester") })} · {ago(h.at)}
              </Text>
            </View>
          ))}
      </Card>
    );
  };

  const branches = inv?.branches ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("reservationsTitle")} subtitle={branchId ? branchName(branchId) : undefined} onBack={goBack} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(false); setRefreshing(false); }} />}
      >
        {branches.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: rowDir, gap: 8, paddingBottom: 12 }}>
            {[{ id: null as string | null, name: t("allBranches") }, ...branches.map((b) => ({ id: b.id as string | null, name: b.name }))].map((b) => {
              const on = branchId === b.id;
              return (
                <Pressable
                  key={b.id ?? "all"}
                  onPress={() => setBranchId(b.id)}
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
          {(["open", "closed"] as const).map((k) => (
            <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} style={[styles.tab, tab === k ? { backgroundColor: d.surface } : null]}>
              <Text style={[styles.label, { color: tab === k ? d.ink : d.text2, marginBottom: 0 }]}>
                {k === "open" ? t("tabOpenReservations", { n: (data?.counts.pending ?? 0) + (data?.counts.confirmed ?? 0) }) : t("tabClosedReservations")}
              </Text>
            </Pressable>
          ))}
        </View>

        {data && !data.canManage && (
          <View style={[styles.banner, { backgroundColor: d.tealTint, flexDirection: rowDir }]}>
            <Icon symbol="info" size={18} color={d.teal} />
            <Text style={[styles.meta, { color: d.ink, flex: 1, marginTop: 0, marginHorizontal: 8, textAlign: align }]}>{t("reservationsReadOnly")}</Text>
          </View>
        )}

        {failed && !data ? (
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t("couldntLoadReservations")}</Text>
            <SmallButton label={t("tryAgain")} onPress={() => load(false)} style={{ marginTop: 12, alignSelf: start }} />
          </Card>
        ) : !data ? (
          [0, 1].map((i) => (
            <Card key={i} style={styles.card}>
              <Skeleton width="50%" height={16} style={{ marginBottom: 8 }} />
              <Skeleton width="80%" height={12} />
            </Card>
          ))
        ) : data.items.length === 0 ? (
          <Card style={styles.card}>
            <Text style={[styles.body, { color: d.text2, textAlign: align, marginTop: 0 }]}>{t(tab === "open" ? "noOpenReservations" : "noClosedReservations")}</Text>
          </Card>
        ) : (
          <>
            {data.items.map(card)}
            {data.hasMore && <SmallButton label={t("showMore")} onPress={() => load(true)} style={{ alignSelf: start }} />}
          </>
        )}
      </ScrollView>
    </View>
  );
}

export default function ReservationsRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <ReservationsScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  card: { marginBottom: 12, padding: 18 },
  row: { alignItems: "center", gap: 12 },
  cardTitle: { ...textStyle("h4") },
  body: { ...textStyle("body"), marginTop: 8 },
  meta: { ...textStyle("bodySmall"), marginTop: 4 },
  label: { ...textStyle("label", "semibold"), marginBottom: 6 },
  actions: { justifyContent: "flex-end", gap: 8, marginTop: 12, flexWrap: "wrap" },
  chips: { flexWrap: "wrap", gap: 8, marginBottom: 6 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 7 },
  tabs: { borderWidth: 1, borderRadius: 12, padding: 4, marginBottom: 12, gap: 4 },
  tab: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 9 },
  banner: { borderRadius: 12, padding: 12, marginBottom: 12, alignItems: "flex-start" },
  groupBadge: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  groupText: { ...textStyle("label", "semibold") },
  histRow: { alignItems: "center", gap: 6, marginTop: 6 },
});
