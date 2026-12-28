import React, { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, RefreshControl, StyleSheet, Linking, Platform } from "react-native";
import { BottomInset } from "../../src/components/StickyFooter";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../src/components/RequireAuth";
import { Card, DetailHeader, LargeButton, SmallButton, StatusPill } from "../../src/components/DesignKit";
import Skeleton from "../../src/components/Skeleton";
import { useDesign } from "../../src/theme/redesign";
import { textStyle } from "../../src/theme/typography";
import { openConversation } from "../../src/chat/openConversation";
import { useAlert } from "../../src/context/AlertContext";
import { useOrgText, OrgTextKey } from "../../src/i18n/organizationTranslations";
import { careRequestsApi, MyCareRequest } from "../../src/api/hospital";
import { errorMessage, formatWhen } from "../../src/organizations/wizard";
import { agoView } from "../../src/organizations/workspace";
import { CANCEL_REASONS, bedKey, careCancelKey, careDeclineKey, careHistoryKey, careMeta, careStatusKey, serviceKey, windowKey } from "../../src/organizations/hospital";

const POLL_MS = 30000;

// One hospital request as the patient sees it: where it stands, what the hospital said,
// and what to do next. The branch's phone and address show once the hospital accepts.
function RequestScreen() {
  const d = useDesign();
  const { t: tk, isRTL } = useOrgText();
  const t = (k: string, vars?: Record<string, string | number>) => tk(k as OrgTextKey, vars);
  const router = useRouter();
  const alert = useAlert();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [req, setReq] = useState<MyCareRequest | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [busy, setBusy] = useState(false);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  const start = isRTL ? "flex-end" : "flex-start";

  const load = useCallback(async () => {
    try {
      setReq(await careRequestsApi.get(String(id)));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useEffect(() => {
    if (!req || !["pending", "accepted"].includes(req.status)) return;
    const poll = setInterval(load, POLL_MS);
    return () => clearInterval(poll);
  }, [req?.status, load]);

  const cancel = async (reason: string) => {
    if (!req || busy) return;
    setBusy(true);
    try {
      setReq(await careRequestsApi.cancel(req.id, reason));
      setCancelling(false);
    } catch (err) {
      alert(t("couldntCancel"), errorMessage(err, t("tryAgain")));
      load();
    } finally {
      setBusy(false);
    }
  };
  const ago = (iso: string | null) => {
    const a = agoView(iso);
    return a ? t(a.key, { n: a.n }) : "";
  };
  const hoursLeft = (iso: string | null) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 3600000)) : 0);

  const headline = (r: MyCareRequest): string => {
    switch (r.status) {
      case "pending":
        return t("careWaitingBody", { hospital: r.hospitalName, hours: hoursLeft(r.expiresAt) });
      case "accepted":
        return r.mode === "bed" ? t("careAcceptedBedBody", { when: formatWhen(r.holdUntil) }) : t("careAcceptedApptBody", { when: formatWhen(r.scheduledAt) });
      case "answered":
        return t("careAnsweredBody", { hospital: r.hospitalName });
      case "declined":
        return t("careDeclinedBody", { hospital: r.hospitalName, reason: t(careDeclineKey(r.declineReason)) });
      case "expired":
        return t(r.cancelReason === "hold_ended" ? "careHoldEndedBody" : r.cancelReason === "not_closed" ? "careClosedBody" : "careExpiredBody");
      case "cancelled":
        return t(r.cancelledBy === "staff" ? "careCancelledByHospital" : r.cancelledBy === "system" ? "careClosedBySystem" : "careCancelledBody");
      case "completed":
        return t("careCompletedBody");
      default:
        return t("careNoShowBody");
    }
  };
  const directions = (r: MyCareRequest) => {
    const loc = r.branch?.location;
    if (!loc) return;
    const q = `${loc.latitude},${loc.longitude}`;
    Linking.openURL(Platform.OS === "ios" ? `maps:0,0?q=${q}` : `geo:0,0?q=${q}`).catch(() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`));
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("careRequestTitle")} subtitle={req?.hospitalName} onBack={() => (router.canGoBack() ? router.back() : router.replace("/hospital-requests"))} />
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        {failed && !req ? (
          <Card style={styles.card}>
            <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{t("couldntLoadRequest")}</Text>
            <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12 }} />
          </Card>
        ) : !req ? (
          <Card style={styles.card}>
            <Skeleton width="70%" height={16} />
          </Card>
        ) : (
          <>
            <Card style={styles.card}>
              <View style={[styles.row, { flexDirection: rowDir }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{serviceKey(req.serviceKey) ? t(serviceKey(req.serviceKey) as string) : req.serviceName}</Text>
                  <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{[req.departmentName, req.branch?.name].filter(Boolean).join(" · ")}</Text>
                </View>
                <StatusPill kind={careMeta(req.status).kind} icon={careMeta(req.status).icon} label={t(careStatusKey(req.status))} />
              </View>
              <Text style={[styles.body, { color: d.ink, textAlign: align, marginTop: 12 }]}>{headline(req)}</Text>
              {req.answer ? <Text style={[styles.answer, { color: d.ink, borderColor: d.border, textAlign: align }]}>{req.answer}</Text> : null}
              {req.instructions ? <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{t("hospitalSays", { text: req.instructions })}</Text> : null}
              {req.staffNote ? <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{t("hospitalSays", { text: req.staffNote })}</Text> : null}
              {req.branch?.phone ? (
                <View style={[styles.actions, { flexDirection: rowDir }]}>
                  <SmallButton label={t("callHospital")} icon="phone" variant="primary" onPress={() => Linking.openURL(`tel:${req.branch!.phone.replace(/[^\d+]/g, "")}`)} />
                  {req.branch.location ? <SmallButton label={t("directions")} icon="locationOn" onPress={() => directions(req)} /> : null}
                </View>
              ) : null}
              <SmallButton label={t("convMessageHospital" as OrgTextKey)} icon="forum" height={34} style={{ alignSelf: start, marginTop: 10 }} onPress={() => openConversation(router, "hospital_request", req.id, null, (m) => alert(t("convCouldntOpen" as OrgTextKey), m), t("tryAgain"))} />
              {req.branch?.address ? <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{req.branch.address}</Text> : null}
            </Card>

            <Card style={styles.card}>
              <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("yourRequest")}</Text>
              <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
                {[req.patient.name, req.patient.age != null ? t("ageYears", { age: req.patient.age }) : "", req.mode === "bed" && req.bedKind ? t(bedKey(req.bedKind)) : ""].filter(Boolean).join(" · ")}
              </Text>
              {req.preferredDate ? <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{t("preferredLabel", { date: req.preferredDate, window: t(windowKey(req.preferredWindow)) })}</Text> : null}
              {req.note ? <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{req.note}</Text> : null}
              {req.history.map((h, i) => (
                <Text key={i} style={[styles.meta, { color: d.muted, textAlign: align }]}>
                  {t(careHistoryKey(h))} · {ago(h.at)}
                </Text>
              ))}
            </Card>

            {req.canCancel ? (
              cancelling ? (
                <Card style={styles.card}>
                  <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("whyCancel")}</Text>
                  <View style={[styles.actions, { flexDirection: rowDir, flexWrap: "wrap" }]}>
                    {CANCEL_REASONS.map((r) => (
                      <SmallButton key={r} label={t(careCancelKey(r))} height={34} loading={busy} onPress={() => cancel(r)} />
                    ))}
                  </View>
                  <SmallButton label={t("keepRequest")} height={34} onPress={() => setCancelling(false)} style={{ alignSelf: start, marginTop: 6 }} />
                </Card>
              ) : (
                <LargeButton label={t("cancelCareRequest")} variant="outline" onPress={() => setCancelling(true)} />
              )
            ) : null}
            {["declined", "expired", "cancelled", "no_show"].includes(req.status) ? (
              <LargeButton label={t("findAnotherHospital")} onPress={() => router.replace("/directory/hospitals")} style={{ marginTop: 12 }} />
            ) : null}
          </>
        )}
        <BottomInset />
      </ScrollView>
    </View>
  );
}

export default function HospitalRequestRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <RequestScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  card: { marginBottom: 12, padding: 18 },
  row: { alignItems: "center", gap: 10 },
  actions: { gap: 8, marginTop: 12 },
  title: { ...textStyle("h4") },
  label: { ...textStyle("label", "semibold"), marginBottom: 4 },
  body: { ...textStyle("body") },
  meta: { ...textStyle("bodySmall"), marginTop: 4 },
  answer: { ...textStyle("body"), borderWidth: 1, borderRadius: 12, padding: 12, marginTop: 10 },
});
