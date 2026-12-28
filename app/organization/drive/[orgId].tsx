import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, RefreshControl, StyleSheet, Linking, Platform } from "react-native";
import KeyboardFormView from "../../../src/components/KeyboardFormView";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as Location from "expo-location";
import MessageProviderButton from "../../../src/components/chat/MessageProviderButton";
import RequireAuth from "../../../src/components/RequireAuth";
import { Card, DetailHeader, FormField, LargeButton, SectionLabel, SmallButton, StatusPill, Toggle } from "../../../src/components/DesignKit";
import Icon from "../../../src/components/Icon";
import Skeleton from "../../../src/components/Skeleton";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useAlert } from "../../../src/context/AlertContext";
import { useAuth } from "../../../src/context/AuthContext";
import { useOrgText, OrgTextKey } from "../../../src/i18n/organizationTranslations";
import { dispatchApi, fleetApi, DriverTrips, StaffTrip } from "../../../src/api/ambulance";
import { errorCode, errorMessage, isoToDisplayDate } from "../../../src/organizations/wizard";
import { agoView } from "../../../src/organizations/workspace";
import { conditionKey, driverBlockKey, kindKey, nextActionKey, shouldTrack, tripMeta, tripStatusKey } from "../../../src/organizations/ambulance";
import { useShownName } from "../../../src/hooks/useShownName";

const POLL_MS = 15000;

// The driver's screen: go on and off duty, see the trip a dispatcher gave you, call the
// requester, open directions, and move the trip on step by step. While the ambulance is
// on its way or carrying the patient, the app shares its position with the requester
// (only while this screen is open; it stops when the trip ends).
function DriveScreen() {
  const d = useDesign();
  const { t: tk, isRTL } = useOrgText();
  const shown = useShownName();
  const t = (k: string, vars?: Record<string, string | number>) => tk(k as OrgTextKey, vars);
  const router = useRouter();
  const alert = useAlert();
  const { user } = useAuth() as any;
  const { orgId: rawOrg } = useLocalSearchParams<{ orgId: string }>();
  const orgId = String(rawOrg);
  const [data, setData] = useState<DriverTrips | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [askNote, setAskNote] = useState(false);
  const [sharing, setSharing] = useState<"off" | "on" | "denied">("off");
  const watcher = useRef<Location.LocationSubscription | null>(null);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  const start = isRTL ? "flex-end" : "flex-start";

  const load = useCallback(async () => {
    try {
      setData(await dispatchApi.driver(orgId));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [orgId]);

  useFocusEffect(
    useCallback(() => {
      load();
      const poll = setInterval(load, POLL_MS);
      return () => clearInterval(poll);
    }, [load]),
  );

  const current = data?.current ?? null;
  const trackingFor = current && shouldTrack(current.status) ? current.id : null;

  // Share the position while the trip needs it; stop as soon as it doesn't.
  useEffect(() => {
    let cancelled = false;
    const stop = () => {
      watcher.current?.remove();
      watcher.current = null;
    };
    if (!trackingFor) {
      stop();
      setSharing("off");
      return;
    }
    (async () => {
      const perm = await Location.requestForegroundPermissionsAsync().catch(() => ({ status: "denied" }) as any);
      if (cancelled) return;
      if (perm.status !== "granted") return setSharing("denied");
      stop();
      watcher.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 10000, distanceInterval: 30 },
        (pos) => {
          dispatchApi.location(orgId, trackingFor, { lat: pos.coords.latitude, lng: pos.coords.longitude }).catch((err) => {
            if (errorCode(err) === "NOT_TRACKING") load();
          });
        },
      );
      if (!cancelled) setSharing("on");
    })();
    return () => {
      cancelled = true;
      stop();
    };
  }, [trackingFor, orgId, load]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/organization/org/[orgId]", params: { orgId } }));
  const ago = (iso: string | null) => {
    const a = agoView(iso);
    return a ? t(a.key, { n: a.n }) : "";
  };

  const setDuty = async (onDuty: boolean) => {
    if (busy || !user) return;
    setBusy("duty");
    try {
      await fleetApi.setDuty(orgId, String(user.userId ?? user._id ?? user.id), onDuty);
      await load();
    } catch (err) {
      alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
    } finally {
      setBusy("");
    }
  };

  const advance = async (trip: StaffTrip, status: StaffTrip["next"][number]) => {
    if (busy) return;
    if (trip.status === "at_pickup" && status === "completed" && note.trim().length < 3) {
      setAskNote(true);
      return;
    }
    setBusy(status);
    try {
      await dispatchApi.advance(orgId, trip.id, { status, note: note.trim(), revision: trip.revision });
      setNote("");
      setAskNote(false);
      await load();
    } catch (err) {
      alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
      load();
    } finally {
      setBusy("");
    }
  };

  const directions = (p: { lat?: number; lng?: number; address: string }) => {
    const dest = typeof p.lat === "number" && typeof p.lng === "number" ? `${p.lat},${p.lng}` : encodeURIComponent(p.address);
    const url = Platform.OS === "ios" ? `http://maps.apple.com/?daddr=${dest}` : `https://www.google.com/maps/dir/?api=1&destination=${dest}`;
    Linking.openURL(url);
  };

  const you = data?.you;
  const block = you ? driverBlockKey(you.block) : null;

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("driveTitle")} onBack={goBack} />
      <KeyboardFormView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        {failed && !data ? (
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t("couldntLoadTrips")}</Text>
            <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12, alignSelf: start }} />
          </Card>
        ) : !data ? (
          <Card style={styles.card}>
            <Skeleton width="50%" height={16} style={{ marginBottom: 8 }} />
            <Skeleton width="80%" height={12} />
          </Card>
        ) : (
          <>
            <Card style={styles.card}>
              <View style={[styles.row, { flexDirection: rowDir }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t("onDuty")}</Text>
                  <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
                    {you?.licence ? t("licenceValidUntil", { date: isoToDisplayDate(you.licence.expiryDate) }) : t("noLicenceRecorded")}
                  </Text>
                </View>
                <Toggle value={!!you?.onDuty} onChange={setDuty} disabled={!!current || busy === "duty"} />
              </View>
              {block && block !== "vehOnTrip" ? <Text style={[styles.meta, { color: "#B26A00", textAlign: align }]}>{t(block)}</Text> : null}
              {!current && you?.onDuty ? <Text style={[styles.meta, { color: d.okText, textAlign: align }]}>{t("waitingForTrip")}</Text> : null}
            </Card>

            {current ? (
              <Card style={[styles.card, { borderColor: d.red, borderWidth: 1 }]}>
                <View style={[styles.row, { flexDirection: rowDir }]}>
                  <Text style={[styles.cardTitle, { color: d.ink, flex: 1, textAlign: align }]}>{t(conditionKey(current.condition))}</Text>
                  <StatusPill {...tripMeta(current.status)} label={t(tripStatusKey(current.status))} />
                </View>
                {current.vehicle && <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{current.vehicle.plate} · {t(kindKey(current.vehicle.kind))}</Text>}
                <Text style={[styles.label, { color: d.ink, textAlign: align, marginTop: 12 }]}>{t("pickupLabel")}</Text>
                <Text style={[styles.body, { color: d.ink, textAlign: align, marginTop: 0 }]}>{current.pickup.address}</Text>
                {current.destination ? (
                  <>
                    <Text style={[styles.label, { color: d.ink, textAlign: align, marginTop: 10 }]}>{t("destinationLabel")}</Text>
                    <Text style={[styles.body, { color: d.ink, textAlign: align, marginTop: 0 }]}>{current.destination.address}</Text>
                  </>
                ) : null}
                <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
                  {shown(current.requesterName) || t("theRequester")}
                  {current.patientName ? ` · ${t("patientLine", { name: shown(current.patientName) })}` : ""}
                </Text>
                {!!current.note && <Text style={[styles.body, { color: d.ink, textAlign: align }]}>“{current.note}”</Text>}
                {!!current.staffNote && <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t("fromDispatch", { note: current.staffNote })}</Text>}

                <View style={[styles.actions, { flexDirection: rowDir }]}>
                  <SmallButton label={t("callRequester")} height={34} onPress={() => Linking.openURL(`tel:${current.contactPhone}`)} />
                  <MessageProviderButton kind="ambulance_trip" refId={current.id} as="org" height={34} />
                  <SmallButton
                    label={t("directions")}
                    height={34}
                    onPress={() => directions(current.status === "transporting" && current.destination ? current.destination : current.pickup)}
                  />
                </View>

                {sharing === "on" && (
                  <View style={[styles.banner, { backgroundColor: d.okBg, flexDirection: rowDir }]}>
                    <Icon symbol="locationOn" size={16} color={d.okText} />
                    <Text style={[styles.meta, { color: d.ink, flex: 1, marginTop: 0, marginHorizontal: 8, textAlign: align }]}>{t("sharingLocation")}</Text>
                  </View>
                )}
                {sharing === "denied" && (
                  <View style={[styles.banner, { backgroundColor: d.warnBg, flexDirection: rowDir }]}>
                    <Icon symbol="warning" size={16} color="#7A4E06" />
                    <Text style={[styles.meta, { color: d.ink, flex: 1, marginTop: 0, marginHorizontal: 8, textAlign: align }]}>{t("locationDenied")}</Text>
                  </View>
                )}

                {askNote && <FormField label={t("completeAtPickupWhy")} value={note} onChangeText={setNote} maxLength={300} />}
                {current.next.map((n) => (
                  <LargeButton
                    key={n}
                    label={t(nextActionKey(n))}
                    variant={n === "completed" && current.status === "at_pickup" ? "outline" : "primary"}
                    loading={busy === n}
                    onPress={() => advance(current, n)}
                    style={{ marginTop: 10 }}
                  />
                ))}
              </Card>
            ) : null}

            {data.recent.length > 0 && (
              <>
                <SectionLabel style={{ marginBottom: 10 }}>{t("recentTrips")}</SectionLabel>
                {data.recent.map((trip) => (
                  <Card key={trip.id} style={styles.card}>
                    <View style={[styles.row, { flexDirection: rowDir }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.body, { color: d.ink, marginTop: 0, textAlign: align }]} numberOfLines={1}>{trip.pickup.address || t("addressRemoved")}</Text>
                        <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{ago(trip.createdAt)}</Text>
                      </View>
                      <StatusPill {...tripMeta(trip.status)} label={t(tripStatusKey(trip.status))} />
                    </View>
                  </Card>
                ))}
              </>
            )}
          </>
        )}
      </KeyboardFormView>
    </View>
  );
}

export default function DriveRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <DriveScreen />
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
  label: { ...textStyle("label", "semibold"), marginBottom: 4 },
  actions: { justifyContent: "flex-end", gap: 8, marginTop: 12, flexWrap: "wrap" },
  banner: { borderRadius: 12, padding: 10, marginTop: 12, alignItems: "center" },
});
