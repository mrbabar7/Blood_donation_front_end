import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, ScrollView, Pressable, RefreshControl, StyleSheet, Linking } from "react-native";
import { BottomInset } from "../../src/components/StickyFooter";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import MapView, { Marker, PROVIDER_DEFAULT } from "react-native-maps";
import RequireAuth from "../../src/components/RequireAuth";
import { Card, DetailHeader, LargeButton, SmallButton, StatusPill } from "../../src/components/DesignKit";
import Icon from "../../src/components/Icon";
import Skeleton from "../../src/components/Skeleton";
import { useDesign } from "../../src/theme/redesign";
import { textStyle } from "../../src/theme/typography";
import { openConversation } from "../../src/chat/openConversation";
import { useAlert } from "../../src/context/AlertContext";
import { useOrgText, OrgTextKey } from "../../src/i18n/organizationTranslations";
import { ambulanceTripsApi, MyTrip } from "../../src/api/ambulance";
import { errorCode, errorMessage } from "../../src/organizations/wizard";
import { agoView } from "../../src/organizations/workspace";
import {
  CANCEL_REASONS,
  OPEN_TRIP,
  cancelReasonKey,
  clock,
  conditionKey,
  distanceKm,
  kindKey,
  secondsLeft,
  tripDeclineKey,
  tripHistoryKey,
  tripMeta,
  tripStatusKey,
} from "../../src/organizations/ambulance";

const POLL_MS = 10000;
const STEPS = ["requested", "assigned", "en_route", "at_pickup", "transporting", "completed"] as const;

// The requester's view of an ambulance request: waiting for the service (with the time
// left), then the vehicle and driver on their way with the ambulance's position on a
// map, and the end of the trip. If the service declines or doesn't answer, it offers
// another service and Rescue 1122 at once.
function TripScreen() {
  const d = useDesign();
  const { t: tk, isRTL } = useOrgText();
  const t = (k: string, vars?: Record<string, string | number>) => tk(k as OrgTextKey, vars);
  const router = useRouter();
  const alert = useAlert();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [trip, setTrip] = useState<MyTrip | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed" | "gone">("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);
  const mapRef = useRef<MapView>(null);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  const start = isRTL ? "flex-end" : "flex-start";

  const load = useCallback(async () => {
    try {
      setTrip(await ambulanceTripsApi.get(String(id)));
      setState("ready");
    } catch (err) {
      setState(errorCode(err) === "NOT_FOUND" ? "gone" : "failed");
    }
  }, [id]);

  const open = !!trip && OPEN_TRIP.includes(trip.status);
  useFocusEffect(
    useCallback(() => {
      load();
      const tick = setInterval(() => setTick((x) => x + 1), 1000);
      return () => clearInterval(tick);
    }, [load]),
  );
  useEffect(() => {
    if (!open) return;
    const poll = setInterval(load, POLL_MS);
    return () => clearInterval(poll);
  }, [open, load]);

  // Keep the ambulance and the pickup point in view as the ambulance moves.
  useEffect(() => {
    if (!trip?.track || typeof trip.pickup.lat !== "number" || typeof trip.pickup.lng !== "number") return;
    mapRef.current?.fitToCoordinates(
      [
        { latitude: trip.track.lat, longitude: trip.track.lng },
        { latitude: trip.pickup.lat, longitude: trip.pickup.lng },
      ],
      { edgePadding: { top: 60, right: 60, bottom: 60, left: 60 }, animated: true },
    );
  }, [trip?.track?.lat, trip?.track?.lng, trip?.pickup.lat, trip?.pickup.lng]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/directory/ambulances"));
  const ago = (iso: string | null) => {
    const a = agoView(iso);
    return a ? t(a.key, { n: a.n }) : "";
  };

  const cancel = async (reason: string) => {
    if (!trip || busy) return;
    setBusy(true);
    try {
      setTrip(await ambulanceTripsApi.cancel(trip.id, reason));
      setCancelling(false);
    } catch (err) {
      alert(t("couldntCancel"), errorMessage(err, t("tryAgain")));
      load();
    } finally {
      setBusy(false);
    }
  };

  if (state === "failed" || state === "gone")
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("ambulanceRequestTitle")} onBack={goBack} />
        <Card style={styles.card}>
          <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{state === "gone" ? t("requestNotFound") : t("couldntLoadTrip")}</Text>
          {state === "failed" && <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12, alignSelf: start }} />}
        </Card>
      </View>
    );

  if (!trip)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("ambulanceRequestTitle")} onBack={goBack} />
        <View style={styles.content}>
          <Card style={styles.card}>
            <Skeleton width="60%" height={18} style={{ marginBottom: 10 }} />
            <Skeleton width="85%" height={12} />
          </Card>
        </View>
      </View>
    );

  const meta = tripMeta(trip.status);
  const left = trip.status === "requested" ? secondsLeft(trip.expiresAt) : 0;
  const step = STEPS.indexOf(trip.status as (typeof STEPS)[number]);
  const missed = trip.status === "declined" || trip.status === "expired" || (trip.status === "cancelled" && trip.cancelledBy !== "requester");
  const hasPickup = typeof trip.pickup.lat === "number" && typeof trip.pickup.lng === "number";
  const km = trip.track && hasPickup ? distanceKm(trip.track, { lat: trip.pickup.lat!, lng: trip.pickup.lng! }) : null;
  const headline: Record<string, string> = {
    requested: t("headWaiting", { name: trip.serviceName }),
    assigned: t("headAssigned", { n: trip.etaMinutes ?? 0 }),
    en_route: t("headEnRoute"),
    at_pickup: t("headAtPickup"),
    transporting: t("headTransporting"),
    completed: t("headCompleted"),
    declined: t("headDeclined", { name: trip.serviceName }),
    expired: t("headExpired", { name: trip.serviceName }),
    cancelled: trip.cancelledBy === "requester" ? t("headCancelledByYou") : t("headCancelledByService"),
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("ambulanceRequestTitle")} subtitle={trip.serviceName} onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <Card style={[styles.card, open ? { borderColor: d.red, borderWidth: 1 } : null]}>
          <View style={[styles.row, { flexDirection: rowDir }]}>
            <Text style={[styles.cardTitle, { color: d.ink, flex: 1, textAlign: align }]}>{headline[trip.status]}</Text>
            <StatusPill kind={meta.kind} icon={meta.icon} label={t(tripStatusKey(trip.status))} />
          </View>
          {trip.status === "requested" && (
            <Text style={[styles.label, { color: d.red, textAlign: align, marginTop: 8 }]}>{left > 0 ? t("serviceAnswersWithin", { time: clock(left) }) : t("checkingAnswer")}</Text>
          )}
          {trip.vehicle && open && (
            <Text style={[styles.body, { color: d.ink, textAlign: align }]}>
              {t("vehicleLine", { plate: trip.vehicle.plate, kind: t(kindKey(trip.vehicle.kind)), driver: trip.driverName || t("theDriver") })}
            </Text>
          )}
          {km !== null && open && <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{t("kmAway", { km: km.toFixed(1), ago: ago(trip.track!.at) })}</Text>}
          {trip.status === "declined" && trip.declineReason ? <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{t(tripDeclineKey(trip.declineReason))}</Text> : null}
          {!!trip.staffNote && <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>“{trip.staffNote}”</Text>}

          {step >= 0 && (
            <View style={[styles.steps, { flexDirection: rowDir }]}>
              {STEPS.map((s, i) => (
                <View key={s} style={[styles.stepBar, { backgroundColor: i <= step ? d.teal : d.border }]} />
              ))}
            </View>
          )}

          <View style={[styles.actions, { flexDirection: rowDir }]}>
            <SmallButton label={t("convMessageService" as OrgTextKey)} icon="forum" height={34} variant="primary" onPress={() => openConversation(router, "ambulance_trip", trip.id, null, (m) => alert(t("convCouldntOpen" as OrgTextKey), m), t("tryAgain"))} />
            {trip.station?.phone && trip.status !== "completed" ? <SmallButton label={t("callService")} height={34} onPress={() => Linking.openURL(`tel:${trip.station!.phone}`)} /> : null}
            {trip.canCancel && !cancelling && <SmallButton label={t("cancelRequest")} height={34} variant="dangerOutline" onPress={() => setCancelling(true)} />}
          </View>
          {cancelling && (
            <View style={{ marginTop: 12 }}>
              <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("whyCancel")}</Text>
              <View style={[styles.chips, { flexDirection: rowDir }]}>
                {CANCEL_REASONS.map((r) => (
                  <SmallButton key={r} label={t(cancelReasonKey(r))} height={34} variant="outline" loading={busy} onPress={() => cancel(r)} />
                ))}
              </View>
              <SmallButton label={t("keepRequest")} height={34} onPress={() => setCancelling(false)} style={{ alignSelf: start, marginTop: 6 }} />
            </View>
          )}
        </Card>

        {missed && (
          <Card style={styles.card}>
            <Text style={[styles.body, { color: d.ink, textAlign: align, marginTop: 0 }]}>{t("tryAnotherBody")}</Text>
            <LargeButton label={t("call1122")} onPress={() => Linking.openURL("tel:1122")} style={{ marginTop: 12 }} />
            <LargeButton label={t("findAnotherAmbulance")} variant="outline" onPress={() => router.replace("/directory/ambulances")} style={{ marginTop: 8 }} />
          </Card>
        )}

        {open && hasPickup && (
          <View style={[styles.mapWrap, { borderColor: d.border }]}>
            <MapView
              ref={mapRef}
              style={{ flex: 1 }}
              provider={PROVIDER_DEFAULT}
              initialRegion={{ latitude: trip.pickup.lat!, longitude: trip.pickup.lng!, latitudeDelta: 0.04, longitudeDelta: 0.04 }}
            >
              <Marker coordinate={{ latitude: trip.pickup.lat!, longitude: trip.pickup.lng! }} title={t("pickupLabel")} pinColor="red" />
              {trip.track && <Marker coordinate={{ latitude: trip.track.lat, longitude: trip.track.lng }} title={trip.vehicle?.plate ?? t("ambulance")} pinColor="teal" />}
            </MapView>
          </View>
        )}

        <Card style={styles.card}>
          <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("yourRequest")}</Text>
          <Text style={[styles.body, { color: d.ink, textAlign: align, marginTop: 0 }]}>{t(conditionKey(trip.condition))}{trip.patientName ? ` · ${trip.patientName}` : ""}</Text>
          <View style={[styles.place, { flexDirection: rowDir }]}>
            <Icon symbol="locationOn" size={16} color={d.teal} />
            <Text style={[styles.meta, { color: d.text2, flex: 1, marginTop: 0, textAlign: align }]}>{trip.pickup.address}</Text>
          </View>
          {trip.destination ? (
            <View style={[styles.place, { flexDirection: rowDir }]}>
              <Icon name="flag-outline" size={16} color={d.muted} />
              <Text style={[styles.meta, { color: d.text2, flex: 1, marginTop: 0, textAlign: align }]}>{trip.destination.address}</Text>
            </View>
          ) : null}
          <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t("sentAgo", { ago: ago(trip.createdAt) })}</Text>
          {trip.history.length > 1 && (
            <View style={{ marginTop: 10 }}>
              {trip.history.map((h, i) => (
                <View key={i} style={[styles.histRow, { flexDirection: rowDir }]}>
                  <Icon symbol="history" size={14} color={d.muted} />
                  <Text style={[styles.meta, { color: d.text2, flex: 1, marginTop: 0, textAlign: align }]}>{t(tripHistoryKey(h))} · {ago(h.at)}</Text>
                </View>
              ))}
            </View>
          )}
        </Card>

        <Pressable onPress={() => router.push("/ambulance-trips")} accessibilityRole="button" style={{ alignSelf: start }}>
          <Text style={[styles.meta, { color: d.teal }]}>{t("pastAmbulanceRequests")}</Text>
        </Pressable>
        <BottomInset />
      </ScrollView>
    </View>
  );
}

export default function AmbulanceTripRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <TripScreen />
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
  chips: { flexWrap: "wrap", gap: 8 },
  steps: { gap: 4, marginTop: 14 },
  stepBar: { flex: 1, height: 4, borderRadius: 2 },
  mapWrap: { height: 260, borderRadius: 16, overflow: "hidden", borderWidth: 1, marginBottom: 12 },
  place: { alignItems: "flex-start", gap: 6, marginTop: 8 },
  histRow: { alignItems: "center", gap: 6, marginTop: 6 },
});
