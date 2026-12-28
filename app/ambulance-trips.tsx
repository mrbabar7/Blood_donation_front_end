import React, { useCallback, useState } from "react";
import { View, Text, ScrollView, Pressable, RefreshControl, StyleSheet } from "react-native";
import { BottomInset } from "../src/components/StickyFooter";
import { useFocusEffect, useRouter } from "expo-router";
import RequireAuth from "../src/components/RequireAuth";
import { Card, DetailHeader, LargeButton, SmallButton, StatusPill } from "../src/components/DesignKit";
import Skeleton from "../src/components/Skeleton";
import { useDesign } from "../src/theme/redesign";
import { textStyle } from "../src/theme/typography";
import { useOrgText, OrgTextKey } from "../src/i18n/organizationTranslations";
import { ambulanceTripsApi, MyTrip } from "../src/api/ambulance";
import { agoView } from "../src/organizations/workspace";
import { conditionKey, tripMeta, tripStatusKey } from "../src/organizations/ambulance";

// The person's ambulance requests, newest first.
function TripsScreen() {
  const d = useDesign();
  const { t: tk, isRTL } = useOrgText();
  const t = (k: string, vars?: Record<string, string | number>) => tk(k as OrgTextKey, vars);
  const router = useRouter();
  const [trips, setTrips] = useState<MyTrip[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  const load = useCallback(async () => {
    try {
      setTrips(await ambulanceTripsApi.mine());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  const ago = (iso: string | null) => {
    const a = agoView(iso);
    return a ? t(a.key, { n: a.n }) : "";
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("ambulanceRequestsTitle")} onBack={() => (router.canGoBack() ? router.back() : router.replace("/directory/ambulances"))} />
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        {failed && !trips ? (
          <Card style={styles.card}>
            <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{t("couldntLoadTrips")}</Text>
            <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12 }} />
          </Card>
        ) : !trips ? (
          <Card style={styles.card}>
            <Skeleton width="60%" height={16} />
          </Card>
        ) : trips.length === 0 ? (
          <Card style={styles.card}>
            <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t("noAmbulanceRequests")}</Text>
            <LargeButton label={t("findAnotherAmbulance")} variant="outline" onPress={() => router.replace("/directory/ambulances")} style={{ marginTop: 12 }} />
          </Card>
        ) : (
          trips.map((trip) => {
            const m = tripMeta(trip.status);
            return (
              <Pressable key={trip.id} onPress={() => router.push({ pathname: "/ambulance-trip/[id]", params: { id: trip.id } })} accessibilityRole="button">
                <Card style={styles.card}>
                  <View style={[styles.row, { flexDirection: rowDir }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.title, { color: d.ink, textAlign: align }]} numberOfLines={1}>{trip.serviceName}</Text>
                      <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{t(conditionKey(trip.condition))} · {ago(trip.createdAt)}</Text>
                    </View>
                    <StatusPill kind={m.kind} icon={m.icon} label={t(tripStatusKey(trip.status))} />
                  </View>
                </Card>
              </Pressable>
            );
          })
        )}
        <BottomInset />
      </ScrollView>
    </View>
  );
}

export default function AmbulanceTripsRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <TripsScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  card: { marginBottom: 12, padding: 18 },
  row: { alignItems: "center", gap: 12 },
  title: { ...textStyle("h4") },
  body: { ...textStyle("body") },
  meta: { ...textStyle("bodySmall"), marginTop: 4 },
});
