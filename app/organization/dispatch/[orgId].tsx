import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, ScrollView, Pressable, RefreshControl, StyleSheet, Linking } from "react-native";
import KeyboardFormView from "../../../src/components/KeyboardFormView";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import MessageProviderButton from "../../../src/components/chat/MessageProviderButton";
import RequireAuth from "../../../src/components/RequireAuth";
import { Card, DetailHeader, FormField, SmallButton, StatusPill } from "../../../src/components/DesignKit";
import Icon from "../../../src/components/Icon";
import Skeleton from "../../../src/components/Skeleton";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useAlert } from "../../../src/context/AlertContext";
import { useOrgText, OrgTextKey } from "../../../src/i18n/organizationTranslations";
import { dispatchApi, fleetApi, DispatchOptions, StaffTrip, TripList } from "../../../src/api/ambulance";
import { errorCode, errorMessage, fieldErrors } from "../../../src/organizations/wizard";
import { agoView } from "../../../src/organizations/workspace";
import {
  ETA_OPTIONS,
  clock,
  conditionKey,
  driverBlockKey,
  kindKey,
  needKey,
  nextActionKey,
  secondsLeft,
  tripDeclineKey,
  tripHistoryKey,
  tripMeta,
  tripStatusKey,
  vehicleBlockKey,
} from "../../../src/organizations/ambulance";
import { useShownName } from "../../../src/hooks/useShownName";

type Panel = { id: string; kind: "assign" | "decline" | "cancel" } | null;
const POLL_MS = 15000;

// The dispatch board of a verified ambulance service: requests waiting for an answer
// first (with the time left before they expire), then trips under way. Dispatchers send
// a checked vehicle and an on-duty driver, decline with a reason, move a trip on for a
// driver without the app, or cancel it with a reason. Refreshes every 15 seconds.
function DispatchScreen() {
  const d = useDesign();
  const { t: tk, isRTL } = useOrgText();
  const shown = useShownName();
  const t = (k: string, vars?: Record<string, string | number>) => tk(k as OrgTextKey, vars);
  const router = useRouter();
  const alert = useAlert();
  const params = useLocalSearchParams<{ orgId: string; id?: string; branchId?: string }>();
  const orgId = String(params.orgId);
  const [tab, setTab] = useState<"open" | "closed">("open");
  const [branchId, setBranchId] = useState<string | null>(params.branchId ? String(params.branchId) : null);
  const [stations, setStations] = useState<{ id: string; name: string }[]>([]);
  const [data, setData] = useState<TripList | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [options, setOptions] = useState<DispatchOptions | null>(null);
  const [vehicleId, setVehicleId] = useState("");
  const [driverId, setDriverId] = useState("");
  const [eta, setEta] = useState(15);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [openHistory, setOpenHistory] = useState<string | null>(params.id ? String(params.id) : null);
  const [, setTick] = useState(0);
  const panelRef = useRef<Panel>(null);
  panelRef.current = panel;
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  const start = isRTL ? "flex-end" : "flex-start";

  const load = useCallback(
    async (more = false) => {
      try {
        const before = more && data?.items.length ? data.items[data.items.length - 1].id : undefined;
        const r = await dispatchApi.list(orgId, { branchId, status: tab, before });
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
      fleetApi.vehicles(orgId).then((f) => setStations(f.stations)).catch(() => setStations([]));
      // Emergency board: refresh often, but never while someone is filling in a panel.
      const poll = setInterval(() => {
        if (!panelRef.current) load(false);
      }, POLL_MS);
      const tick = setInterval(() => setTick((x) => x + 1), 1000);
      return () => {
        clearInterval(poll);
        clearInterval(tick);
      };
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

  const openPanel = async (trip: StaffTrip, kind: "assign" | "decline" | "cancel") => {
    setPanel({ id: trip.id, kind });
    setReason("");
    setNote("");
    setErrors({});
    if (kind !== "assign") return;
    setOptions(null);
    setVehicleId("");
    setDriverId("");
    setEta(15);
    try {
      const r = await dispatchApi.get(orgId, trip.id);
      setOptions(r.options);
      const v = r.options?.vehicles.find((x) => !x.block && x.fitsNeed) ?? r.options?.vehicles.find((x) => !x.block);
      const dr = r.options?.drivers.find((x) => !x.block);
      if (v) setVehicleId(v.id);
      if (dr) setDriverId(dr.userId);
    } catch (err) {
      setPanel(null);
      alert(t("couldntLoadTrip"), errorMessage(err, t("tryAgain")));
      load(false);
    }
  };

  const failed409 = (err: unknown) => {
    const code = errorCode(err);
    if (code === "STALE") {
      alert(t("tripChanged"), errorMessage(err, t("tryAgain")));
      setPanel(null);
      load(false);
      return true;
    }
    return false;
  };

  const run = async (key: string, fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(key);
    try {
      await fn();
      setPanel(null);
      await load(false);
    } catch (err) {
      if (failed409(err)) return;
      const code = errorCode(err);
      if (code === "VEHICLE_NOT_READY" || code === "DRIVER_NOT_READY") {
        alert(t("couldntSend"), errorMessage(err, t("tryAgain")));
        if (panel) openPanel(data!.items.find((x) => x.id === panel.id)!, "assign");
        return;
      }
      const fields = fieldErrors(err);
      setErrors(fields);
      if (!Object.keys(fields).length) alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
    } finally {
      setBusy("");
    }
  };

  const assign = (trip: StaffTrip) => {
    const local: Record<string, string> = {};
    if (!vehicleId) local.vehicleId = t("chooseVehicle");
    if (!driverId) local.driverUserId = t("chooseDriver");
    if (Object.keys(local).length) return setErrors(local);
    run(`assign:${trip.id}`, () => dispatchApi.assign(orgId, trip.id, { vehicleId, driverUserId: driverId, etaMinutes: eta, note: note.trim(), revision: trip.revision }));
  };
  const decline = (trip: StaffTrip) => {
    const local: Record<string, string> = {};
    if (!reason) local.reason = t("chooseReason");
    if (reason === "other" && note.trim().length < 3) local.note = t("declineTellWhy");
    if (Object.keys(local).length) return setErrors(local);
    run(`decline:${trip.id}`, () => dispatchApi.decline(orgId, trip.id, { reason, note: note.trim(), revision: trip.revision }));
  };
  const cancel = (trip: StaffTrip) => {
    if (note.trim().length < 3) return setErrors({ note: t("sayWhy") });
    run(`cancel:${trip.id}`, () => dispatchApi.cancel(orgId, trip.id, { note: note.trim(), revision: trip.revision }));
  };
  const advance = (trip: StaffTrip, status: StaffTrip["next"][number]) => {
    if (trip.status === "at_pickup" && status === "completed") {
      setPanel({ id: trip.id, kind: "cancel" });
      setReason("complete");
      setNote("");
      setErrors({});
      return;
    }
    run(`advance:${trip.id}`, () => dispatchApi.advance(orgId, trip.id, { status, revision: trip.revision }));
  };
  const completeAtPickup = (trip: StaffTrip) => {
    if (note.trim().length < 3) return setErrors({ note: t("sayWhy") });
    run(`advance:${trip.id}`, () => dispatchApi.advance(orgId, trip.id, { status: "completed", note: note.trim(), revision: trip.revision }));
  };

  const openMap = (p: { lat?: number; lng?: number; address: string }) => {
    const q = typeof p.lat === "number" && typeof p.lng === "number" ? `${p.lat},${p.lng}` : encodeURIComponent(p.address);
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`);
  };

  const Chips = ({ options: list, value, onSelect }: { options: { id: string; label: string; disabled?: boolean; sub?: string }[]; value: string; onSelect: (id: string) => void }) => (
    <View style={[styles.chips, { flexDirection: rowDir }]}>
      {list.map((o) => {
        const on = value === o.id;
        return (
          <Pressable
            key={o.id}
            onPress={() => !o.disabled && onSelect(o.id)}
            disabled={o.disabled}
            accessibilityRole="button"
            accessibilityState={{ selected: on, disabled: !!o.disabled }}
            style={[styles.chip, { backgroundColor: on ? d.ink : d.surface, borderColor: on ? d.ink : d.border, opacity: o.disabled ? 0.5 : 1 }]}
          >
            <Text style={[styles.meta, { marginTop: 0, color: on ? d.surface : d.ink }]}>{o.label}</Text>
            {o.sub ? <Text style={[styles.tiny, { color: on ? d.surface : d.muted }]}>{o.sub}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );

  const card = (trip: StaffTrip) => {
    const meta = tripMeta(trip.status);
    const p = panel?.id === trip.id ? panel.kind : null;
    const left = trip.status === "requested" ? secondsLeft(trip.expiresAt) : 0;
    const urgent = trip.status === "requested";
    return (
      <Card key={trip.id} style={[styles.card, urgent ? { borderColor: d.red, borderWidth: 1 } : null]}>
        <View style={[styles.row, { flexDirection: rowDir }]}>
          <View style={[styles.badge, { backgroundColor: d.redTint }]}>
            <Icon name="medkit-outline" size={20} color={d.red} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]} numberOfLines={1}>
              {t(conditionKey(trip.condition))}
              {trip.need !== "any" ? ` · ${t(needKey(trip.need))}` : ""}
            </Text>
            <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
              {ago(trip.createdAt)}
              {stations.length > 1 ? ` · ${trip.branchName}` : ""}
            </Text>
          </View>
          <StatusPill kind={meta.kind} icon={meta.icon} label={t(tripStatusKey(trip.status))} />
        </View>
        {urgent && (
          <Text style={[styles.label, { color: d.red, textAlign: align, marginTop: 10, marginBottom: 0 }]}>
            {left > 0 ? t("answerWithin", { time: clock(left) }) : t("expiringNow")}
          </Text>
        )}
        <Pressable onPress={() => openMap(trip.pickup)} disabled={!trip.pickup.address} accessibilityRole={trip.pickup.address ? "link" : undefined} style={[styles.place, { flexDirection: rowDir }]}>
          <Icon symbol="locationOn" size={16} color={d.teal} />
          <Text style={[styles.body, { color: d.ink, flex: 1, marginTop: 0, textAlign: align }]}>{trip.pickup.address || t("addressRemoved")}</Text>
        </Pressable>
        {trip.destination ? (
          <View style={[styles.place, { flexDirection: rowDir }]}>
            <Icon name="flag-outline" size={16} color={d.muted} />
            <Text style={[styles.body, { color: d.text2, flex: 1, marginTop: 0, textAlign: align }]}>{trip.destination.address}</Text>
          </View>
        ) : null}
        <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
          {shown(trip.requesterName) || t("theRequester")}
          {trip.patientName ? ` · ${t("patientLine", { name: shown(trip.patientName) })}` : ""}
        </Text>
        {!!trip.note && <Text style={[styles.body, { color: d.ink, textAlign: align }]}>“{trip.note}”</Text>}
        {trip.vehicle && (
          <Text style={[styles.meta, { color: d.ink, textAlign: align }]}>
            {trip.vehicle.plate} · {t(kindKey(trip.vehicle.kind))}
            {trip.driver ? ` · ${trip.driver.name}` : ""}
            {trip.etaMinutes && trip.status === "assigned" ? ` · ${t("etaMinutes", { n: trip.etaMinutes })}` : ""}
          </Text>
        )}
        {trip.track && (
          <Pressable onPress={() => openMap({ ...trip.track!, address: "" })} accessibilityRole="link">
            <Text style={[styles.meta, { color: d.teal, textAlign: align }]}>{t("lastPosition", { ago: ago(trip.track.at) })}</Text>
          </Pressable>
        )}
        {trip.status === "declined" && trip.declineReason ? <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t(tripDeclineKey(trip.declineReason))}</Text> : null}
        {trip.staffNote && ["declined", "cancelled", "assigned"].includes(trip.status) ? <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{trip.staffNote}</Text> : null}

        {!p && (
          <View style={[styles.actions, { flexDirection: rowDir }]}>
            <MessageProviderButton kind="ambulance_trip" refId={trip.id} as="org" height={34} />
            {!!trip.contactPhone && ["requested", "assigned", "en_route", "at_pickup", "transporting"].includes(trip.status) && (
              <SmallButton label={t("callRequester")} height={34} onPress={() => Linking.openURL(`tel:${trip.contactPhone}`)} />
            )}
            {trip.canManage && trip.status === "requested" && (
              <>
                <SmallButton label={t("declineAction")} height={34} variant="dangerOutline" onPress={() => openPanel(trip, "decline")} />
                <SmallButton label={t("sendAmbulance")} height={34} variant="primary" onPress={() => openPanel(trip, "assign")} />
              </>
            )}
            {trip.canCancel && <SmallButton label={t("cancelTrip")} height={34} variant="dangerOutline" onPress={() => openPanel(trip, "cancel")} />}
            {trip.next.map((n) => (
              <SmallButton key={n} label={t(nextActionKey(n))} height={34} variant="outline" loading={busy === `advance:${trip.id}`} onPress={() => advance(trip, n)} />
            ))}
          </View>
        )}

        {p === "assign" && (
          <View style={{ marginTop: 12 }}>
            {!options ? (
              <Skeleton width="80%" height={14} />
            ) : (
              <>
                <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("chooseVehicle")}</Text>
                {options.vehicles.length === 0 ? (
                  <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{t("noVehiclesYet")}</Text>
                ) : (
                  <Chips
                    options={options.vehicles.map((v) => ({
                      id: v.id,
                      label: `${v.plate} · ${t(kindKey(v.kind))}`,
                      sub: v.block ? t(vehicleBlockKey(v.block) ?? "blockNotAvailable") : !v.sameStation ? v.branchName : !v.fitsNeed ? t("notWhatWasAsked") : undefined,
                      disabled: !!v.block,
                    }))}
                    value={vehicleId}
                    onSelect={setVehicleId}
                  />
                )}
                {errors.vehicleId ? <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{t(vehicleBlockKey(errors.vehicleId) ?? "chooseVehicle")}</Text> : null}
                <Text style={[styles.label, { color: d.ink, textAlign: align, marginTop: 10 }]}>{t("chooseDriver")}</Text>
                {options.drivers.length === 0 ? (
                  <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{t("noDriversYet")}</Text>
                ) : (
                  <Chips
                    options={options.drivers.map((x) => ({ id: x.userId, label: x.name || t("theDriver"), sub: x.block ? t(driverBlockKey(x.block) ?? "blockOffDuty") : undefined, disabled: !!x.block }))}
                    value={driverId}
                    onSelect={setDriverId}
                  />
                )}
                {errors.driverUserId ? <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{t(driverBlockKey(errors.driverUserId) ?? "chooseDriver")}</Text> : null}
                <Text style={[styles.label, { color: d.ink, textAlign: align, marginTop: 10 }]}>{t("arrivesIn")}</Text>
                <Chips options={ETA_OPTIONS.map((m) => ({ id: String(m), label: t("minutesShort", { n: m }) }))} value={String(eta)} onSelect={(x) => setEta(Number(x))} />
                <FormField label={t("noteForRequester")} value={note} onChangeText={setNote} maxLength={300} />
              </>
            )}
            <View style={[styles.actions, { flexDirection: rowDir }]}>
              <SmallButton label={t("cancel")} onPress={() => setPanel(null)} />
              <SmallButton label={t("sendAmbulance")} variant="primary" disabled={!options} loading={busy === `assign:${trip.id}`} onPress={() => assign(trip)} />
            </View>
          </View>
        )}
        {p === "decline" && (
          <View style={{ marginTop: 12 }}>
            <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("whyCantYouGo")}</Text>
            <Chips options={(data?.declineReasons ?? []).map((x) => ({ id: x, label: t(tripDeclineKey(x)) }))} value={reason} onSelect={setReason} />
            {errors.reason ? <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{errors.reason}</Text> : null}
            <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t("declineTells1122")}</Text>
            <FormField label={t("noteForRequester")} value={note} onChangeText={setNote} maxLength={300} error={errors.note} />
            <View style={[styles.actions, { flexDirection: rowDir }]}>
              <SmallButton label={t("cancel")} onPress={() => setPanel(null)} />
              <SmallButton label={t("declineAction")} variant="red" loading={busy === `decline:${trip.id}`} onPress={() => decline(trip)} />
            </View>
          </View>
        )}
        {p === "cancel" && (
          <View style={{ marginTop: 12 }}>
            <Text style={[styles.body, { color: d.ink, textAlign: align, marginTop: 0 }]}>{reason === "complete" ? t("completeAtPickupWhy") : t("cancelTripWhy")}</Text>
            <FormField label={t("reasonLabel")} value={note} onChangeText={setNote} maxLength={300} error={errors.note} />
            <View style={[styles.actions, { flexDirection: rowDir }]}>
              <SmallButton label={t("back")} onPress={() => setPanel(null)} />
              {reason === "complete" ? (
                <SmallButton label={t("actComplete")} variant="primary" loading={busy === `advance:${trip.id}`} onPress={() => completeAtPickup(trip)} />
              ) : (
                <SmallButton label={t("cancelTrip")} variant="red" loading={busy === `cancel:${trip.id}`} onPress={() => cancel(trip)} />
              )}
            </View>
          </View>
        )}

        <Pressable onPress={() => setOpenHistory(openHistory === trip.id ? null : trip.id)} accessibilityRole="button" style={{ marginTop: 10, alignSelf: start }}>
          <Text style={[styles.meta, { color: d.teal }]}>{openHistory === trip.id ? t("hideHistory") : t("showHistory")}</Text>
        </Pressable>
        {openHistory === trip.id &&
          trip.history.map((h, i) => (
            <View key={i} style={[styles.histRow, { flexDirection: rowDir }]}>
              <Icon symbol="history" size={14} color={d.muted} />
              <Text style={[styles.meta, { color: d.text2, flex: 1, marginTop: 0, textAlign: align }]}>
                {t(tripHistoryKey(h))}
                {h.byName ? ` · ${h.byName}` : ""}
                {h.note ? ` · ${h.note}` : ""} · {ago(h.at)}
              </Text>
            </View>
          ))}
      </Card>
    );
  };

  const openCount = Object.values(data?.counts ?? {}).reduce((a, n) => a + (n ?? 0), 0);

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("dispatchTitle")} subtitle={branchId ? stations.find((s) => s.id === branchId)?.name : undefined} onBack={goBack} />
      <KeyboardFormView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(false); setRefreshing(false); }} />}
      >
        {stations.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: rowDir, gap: 8, paddingBottom: 12 }}>
            {[{ id: null as string | null, name: t("allStations") }, ...stations.map((b) => ({ id: b.id as string | null, name: b.name }))].map((b) => {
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
                {k === "open" ? t("tabOpenTrips", { n: openCount }) : t("tabClosedReservations")}
              </Text>
            </Pressable>
          ))}
        </View>

        {data && !data.canManage && (
          <View style={[styles.banner, { backgroundColor: d.tealTint, flexDirection: rowDir }]}>
            <Icon symbol="info" size={18} color={d.teal} />
            <Text style={[styles.meta, { color: d.ink, flex: 1, marginTop: 0, marginHorizontal: 8, textAlign: align }]}>{t("dispatchReadOnly")}</Text>
          </View>
        )}

        {failed && !data ? (
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t("couldntLoadTrips")}</Text>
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
            <Text style={[styles.body, { color: d.text2, textAlign: align, marginTop: 0 }]}>{t(tab === "open" ? "noOpenTrips" : "noClosedTrips")}</Text>
          </Card>
        ) : (
          <>
            {data.items.map(card)}
            {data.hasMore && <SmallButton label={t("showMore")} onPress={() => load(true)} style={{ alignSelf: start }} />}
          </>
        )}
      </KeyboardFormView>
    </View>
  );
}

export default function DispatchRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <DispatchScreen />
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
  tiny: { ...textStyle("caption"), marginTop: 2 },
  label: { ...textStyle("label", "semibold"), marginBottom: 6 },
  actions: { justifyContent: "flex-end", gap: 8, marginTop: 12, flexWrap: "wrap" },
  chips: { flexWrap: "wrap", gap: 8, marginBottom: 6 },
  chip: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 7 },
  tabs: { borderWidth: 1, borderRadius: 12, padding: 4, marginBottom: 12, gap: 4 },
  tab: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 9 },
  banner: { borderRadius: 12, padding: 12, marginBottom: 12, alignItems: "flex-start" },
  badge: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  place: { alignItems: "flex-start", gap: 6, marginTop: 10 },
  histRow: { alignItems: "center", gap: 6, marginTop: 6 },
});
