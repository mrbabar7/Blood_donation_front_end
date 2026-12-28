import React, { useCallback, useState } from "react";
import { View, Text, ScrollView, Pressable, RefreshControl, StyleSheet, Linking } from "react-native";
import { BottomInset } from "../../src/components/StickyFooter";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Card, DetailHeader, LargeButton, SmallButton, StatusPill } from "../../src/components/DesignKit";
import Skeleton from "../../src/components/Skeleton";
import Icon from "../../src/components/Icon";
import { useDesign } from "../../src/theme/redesign";
import { textStyle } from "../../src/theme/typography";
import { useOrgText, OrgTextKey } from "../../src/i18n/organizationTranslations";
import { hospitalPublicApi, PublicCare, CareService, Department } from "../../src/api/hospital";
import { agoView } from "../../src/organizations/workspace";
import { availabilityKey, availabilityMeta, bedKey, bedsStale, canAsk, departmentKey, feeText, serviceKey } from "../../src/organizations/hospital";

// A verified hospital's departments, services (fees, referral, how available now) and
// free beds, with "Ask" on each service that takes requests in the app. Emergencies are
// sent to 1122 or the emergency department, never to a request form.
export default function HospitalScreen() {
  const d = useDesign();
  const { t: tk, isRTL } = useOrgText();
  const t = (k: string, vars?: Record<string, string | number>) => tk(k as OrgTextKey, vars);
  const router = useRouter();
  const params = useLocalSearchParams<{ listingId: string; name?: string }>();
  const [care, setCare] = useState<PublicCare | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  const load = useCallback(async () => {
    try {
      setCare(await hospitalPublicApi.care(String(params.listingId)));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [params.listingId]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const deptName = (x: Department) => (departmentKey(x.key) ? t(departmentKey(x.key) as string) : x.name);
  const svcName = (s: CareService) => (serviceKey(s.key) ? t(serviceKey(s.key) as string) : s.name);
  const ago = (iso: string | null) => {
    const a = agoView(iso);
    return a ? t(a.key, { n: a.n }) : "";
  };
  const name = care?.hospital?.name || (params.name ? String(params.name) : t("hospitalTitle"));
  const phone = care?.hospital?.phone || "";

  const ask = (dept: Department, s: CareService) =>
    router.push({ pathname: "/hospital-ask/[listingId]", params: { listingId: String(params.listingId), departmentId: dept.id, serviceId: s.id, name } });

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={name} subtitle={t("servicesAndBeds")} onBack={() => (router.canGoBack() ? router.back() : router.replace("/directory/hospitals"))} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        <Pressable onPress={() => Linking.openURL("tel:1122")} accessibilityRole="button" style={[styles.banner, { flexDirection: rowDir, backgroundColor: d.redTint, borderColor: d.red }]}>
          <Icon name="call" size="medium" color={d.red} />
          <Text style={[styles.bannerText, { color: d.ink, textAlign: align }]}>{t("emergencyCallNote")}</Text>
        </Pressable>

        {failed && !care ? (
          <Card style={styles.card}>
            <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{t("couldntLoadHospital")}</Text>
            <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12 }} />
          </Card>
        ) : !care ? (
          <Card style={styles.card}>
            <Skeleton width="70%" height={16} />
            <View style={{ height: 10 }} />
            <Skeleton width="50%" height={14} />
          </Card>
        ) : (
          <>
            {phone ? <SmallButton label={t("callHospital")} icon="phone" onPress={() => Linking.openURL(`tel:${phone.replace(/[^\d+]/g, "")}`)} style={{ alignSelf: isRTL ? "flex-end" : "flex-start", marginBottom: 12 }} /> : null}
            {!care.bookable ? (
              <Card style={styles.card}>
                <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t("callOnlyHospital")}</Text>
              </Card>
            ) : null}

            {care.beds && care.beds.beds.length > 0 ? (
              <Card style={styles.card}>
                <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{t("bedsFreeNow")}</Text>
                <View style={[styles.beds, { flexDirection: rowDir }]}>
                  {care.beds.beds.map((b) => (
                    <View key={b.kind} style={[styles.bed, { borderColor: d.border, backgroundColor: b.free > 0 ? d.surface : d.canvasAlt }]}>
                      <Text style={[styles.bedNum, { color: b.free > 0 ? d.ink : d.muted }]}>{b.free}</Text>
                      <Text style={[styles.meta, { color: d.text2, marginTop: 0 }]}>{t(bedKey(b.kind))}</Text>
                    </View>
                  ))}
                </View>
                <Text style={[styles.meta, { color: bedsStale(care.beds.reportedAt, care.staleHours) ? "#B26A00" : d.muted, textAlign: align }]}>
                  {bedsStale(care.beds.reportedAt, care.staleHours) ? t("bedsOutOfDate", { hours: care.staleHours }) : t("updatedAgo", { ago: ago(care.beds.reportedAt) })}
                </Text>
              </Card>
            ) : null}

            {care.bookable && care.departments.length === 0 ? (
              <Card style={styles.card}>
                <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t("noServicesListed")}</Text>
              </Card>
            ) : null}

            {care.departments.map((dept) => {
              const expanded = open === dept.id || care.departments.length === 1;
              return (
                <Card key={dept.id} style={styles.card}>
                  <Pressable onPress={() => setOpen(expanded ? null : dept.id)} accessibilityRole="button" accessibilityState={{ expanded }} style={[styles.row, { flexDirection: rowDir }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{deptName(dept)}</Text>
                      <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
                        {[t("servicesCount", { n: dept.services.length }), dept.hours].filter(Boolean).join(" · ")}
                      </Text>
                    </View>
                    <Icon symbol={expanded ? "expandLess" : "expandMore"} size={22} color={d.muted} />
                  </Pressable>
                  {expanded &&
                    dept.services.map((s) => {
                      const fee = feeText(s);
                      const m = availabilityMeta(s.availability);
                      return (
                        <View key={s.id} style={[styles.service, { borderTopColor: d.border }]}>
                          <View style={[styles.row, { flexDirection: rowDir }]}>
                            <Text style={[styles.label, { color: d.ink, textAlign: align, flex: 1 }]}>{svcName(s)}</Text>
                            {s.mode !== "emergency" && <StatusPill kind={m.kind} icon={m.icon} label={t(availabilityKey(s.availability))} />}
                          </View>
                          {s.description ? <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{s.description}</Text> : null}
                          <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
                            {[fee ? t(fee.key, fee.vars) : "", s.needsReferral ? t("referralNeeded") : "", s.availabilityNote].filter(Boolean).join(" · ")}
                          </Text>
                          {s.mode === "emergency" ? (
                            <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{t("emergencyCallNote")}</Text>
                          ) : care.bookable && canAsk(s) ? (
                            <SmallButton label={t(s.mode === "bed" ? "askForBed" : s.mode === "enquiry" ? "askQuestion" : "askAppointment")} variant="primary" onPress={() => ask(dept, s)} style={{ alignSelf: isRTL ? "flex-end" : "flex-start", marginTop: 8 }} />
                          ) : (
                            <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t(s.accepting ? "notAvailableNow" : "takesRequestsByPhone")}</Text>
                          )}
                        </View>
                      );
                    })}
                </Card>
              );
            })}
            {care.departments.length > 0 ? <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t("feeNote")}</Text> : null}
            <LargeButton label={t("myHospitalRequests")} variant="outline" onPress={() => router.push("/hospital-requests")} style={{ marginTop: 16 }} />
          </>
        )}
        <BottomInset />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  card: { marginBottom: 12, padding: 18 },
  row: { alignItems: "center", gap: 10 },
  title: { ...textStyle("h4") },
  label: { ...textStyle("label", "semibold") },
  body: { ...textStyle("body") },
  meta: { ...textStyle("bodySmall"), marginTop: 4 },
  banner: { alignItems: "center", gap: 10, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 },
  bannerText: { flex: 1, ...textStyle("bodySmall", "semibold") },
  beds: { flexWrap: "wrap", gap: 8, marginTop: 10 },
  bed: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, minWidth: 84, alignItems: "center" },
  bedNum: { ...textStyle("h3") },
  service: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, marginTop: 12 },
});
