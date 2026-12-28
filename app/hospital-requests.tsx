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
import { careRequestsApi, MyCareRequest } from "../src/api/hospital";
import { agoView } from "../src/organizations/workspace";
import { careMeta, careStatusKey, serviceKey } from "../src/organizations/hospital";

// The person's hospital requests, newest first.
function RequestsScreen() {
  const d = useDesign();
  const { t: tk, isRTL } = useOrgText();
  const t = (k: string, vars?: Record<string, string | number>) => tk(k as OrgTextKey, vars);
  const router = useRouter();
  const [items, setItems] = useState<MyCareRequest[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  const load = useCallback(async () => {
    try {
      setItems(await careRequestsApi.mine());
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
      <DetailHeader title={t("myHospitalRequests")} onBack={() => (router.canGoBack() ? router.back() : router.replace("/directory/hospitals"))} />
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        {failed && !items ? (
          <Card style={styles.card}>
            <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{t("couldntLoadRequests")}</Text>
            <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12 }} />
          </Card>
        ) : !items ? (
          <Card style={styles.card}>
            <Skeleton width="60%" height={16} />
          </Card>
        ) : items.length === 0 ? (
          <Card style={styles.card}>
            <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t("noHospitalRequests")}</Text>
            <LargeButton label={t("findHospital")} variant="outline" onPress={() => router.replace("/directory/hospitals")} style={{ marginTop: 12 }} />
          </Card>
        ) : (
          items.map((r) => {
            const m = careMeta(r.status);
            return (
              <Pressable key={r.id} onPress={() => router.push({ pathname: "/hospital-request/[id]", params: { id: r.id } })} accessibilityRole="button">
                <Card style={styles.card}>
                  <View style={[styles.row, { flexDirection: rowDir }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.title, { color: d.ink, textAlign: align }]} numberOfLines={1}>{serviceKey(r.serviceKey) ? t(serviceKey(r.serviceKey) as string) : r.serviceName}</Text>
                      <Text style={[styles.meta, { color: d.text2, textAlign: align }]} numberOfLines={1}>{r.hospitalName} · {ago(r.createdAt)}</Text>
                    </View>
                    <StatusPill kind={m.kind} icon={m.icon} label={t(careStatusKey(r.status))} />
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

export default function HospitalRequestsRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <RequestsScreen />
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
