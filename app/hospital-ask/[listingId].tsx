import React, { useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, Pressable, StyleSheet, Linking } from "react-native";
import { BottomInset } from "../../src/components/StickyFooter";
import KeyboardScroll from "../../src/components/KeyboardScroll";
import KeyboardSafeView from "../../src/components/KeyboardSafeView";
import { useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../src/components/RequireAuth";
import { Card, DetailHeader, FormField, LargeButton, SmallButton, Toggle } from "../../src/components/DesignKit";
import Skeleton from "../../src/components/Skeleton";
import Icon from "../../src/components/Icon";
import { useDesign } from "../../src/theme/redesign";
import { textStyle } from "../../src/theme/typography";
import { useAlert } from "../../src/context/AlertContext";
import { useAuth } from "../../src/context/AuthContext";
import { useOrgText, OrgTextKey } from "../../src/i18n/organizationTranslations";
import { careRequestsApi, hospitalPublicApi, CareService, Department, PreferredWindow, PublicCare } from "../../src/api/hospital";
import { errorCode, errorMessage, fieldErrors } from "../../src/organizations/wizard";
import { WINDOWS, bedKey, canAsk, departmentKey, feeText, pkDay, serviceKey, windowKey } from "../../src/organizations/hospital";

const DAYS_SHOWN = 14;

// Asking a hospital for one service: an appointment on a preferred day, a bed, or an
// answer to a question. The hospital answers within hours; the phone is shared with the
// hospital's staff only.
function AskScreen() {
  const d = useDesign();
  const { t: tk, isRTL, language } = useOrgText();
  const t = (k: string, vars?: Record<string, string | number>) => tk(k as OrgTextKey, vars);
  const router = useRouter();
  const alert = useAlert();
  const { user } = useAuth() as any;
  const params = useLocalSearchParams<{ listingId: string; departmentId: string; serviceId: string; name?: string }>();
  const [care, setCare] = useState<PublicCare | null>(null);
  const [failed, setFailed] = useState(false);
  const [patient, setPatient] = useState<string>(String(user?.name ?? ""));
  const [relation, setRelation] = useState<"self" | "family" | "other">("self");
  const [age, setAge] = useState("");
  const [sex, setSex] = useState<"" | "female" | "male" | "other">("");
  const [phone, setPhone] = useState<string>(String(user?.phone ?? ""));
  const [day, setDay] = useState(pkDay(1));
  const [win, setWin] = useState<PreferredWindow>("any");
  const [note, setNote] = useState("");
  const [referral, setReferral] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  useEffect(() => {
    hospitalPublicApi
      .care(String(params.listingId))
      .then(setCare)
      .catch(() => setFailed(true));
  }, [params.listingId]);

  const found = useMemo(() => {
    const dept = care?.departments.find((x) => x.id === params.departmentId);
    const s = dept?.services.find((x) => x.id === params.serviceId);
    return dept && s ? { dept, s } : null;
  }, [care, params.departmentId, params.serviceId]);
  const deptName = (x: Department) => (departmentKey(x.key) ? t(departmentKey(x.key) as string) : x.name);
  const svcName = (s: CareService) => (serviceKey(s.key) ? t(serviceKey(s.key) as string) : s.name);
  const days = useMemo(() => Array.from({ length: DAYS_SHOWN }, (_, i) => pkDay(i)), []);
  const dayLabel = (iso: string, i: number) => {
    if (i === 0) return t("today");
    if (i === 1) return t("tomorrow");
    const dt = new Date(`${iso}T12:00:00+05:00`);
    return dt.toLocaleDateString(language === "ur" ? "ur-PK" : "en-GB", { weekday: "short", day: "numeric", month: "short" });
  };

  const submit = async () => {
    if (busy || !found) return;
    const { s } = found;
    const local: Record<string, string> = {};
    if (patient.trim().length < 2) local["patient.name"] = t("enterPatientName");
    if (phone.replace(/\D/g, "").length < 7) local.contactPhone = t("enterPhone");
    if (age.trim() && (!/^\d{1,3}$/.test(age.trim()) || Number(age) > 120)) local["patient.age"] = t("enterAge");
    if (s.mode === "enquiry" && note.trim().length < 5) local.note = t("writeYourQuestion");
    if (s.needsReferral && !referral) local.hasReferral = t("referralRequiredNote");
    if (Object.keys(local).length) return setErrors(local);
    setErrors({});
    setBusy(true);
    try {
      const req = await careRequestsApi.create({
        listingId: String(params.listingId),
        departmentId: found.dept.id,
        serviceId: s.id,
        patient: { name: patient.trim(), age: age.trim() ? Number(age) : null, sex, relation },
        contactPhone: phone.trim(),
        note: note.trim(),
        ...(s.mode === "appointment" ? { preferredDate: day, preferredWindow: win } : {}),
        hasReferral: referral,
      });
      router.replace({ pathname: "/hospital-request/[id]", params: { id: req.id } });
    } catch (err) {
      const code = errorCode(err);
      if (code === "DUPLICATE_REQUEST" || code === "TOO_MANY_OPEN") {
        alert(t(code === "DUPLICATE_REQUEST" ? "duplicateCareTitle" : "tooManyOpenTitle"), errorMessage(err, ""), [
          { text: t("cancel"), style: "cancel" },
          { text: t("myHospitalRequests"), onPress: () => router.replace("/hospital-requests") },
        ]);
      } else if (["NOT_BOOKABLE", "NOT_AVAILABLE", "SERVICE_UNAVAILABLE", "NOT_ACCEPTING", "EMERGENCY_CALL", "NOT_FOUND"].includes(String(code))) {
        alert(t("hospitalUnavailableTitle"), errorMessage(err, t("tryAgain")));
      } else {
        const fields = fieldErrors(err);
        setErrors(fields);
        if (!Object.keys(fields).length) alert(t("couldntSendRequest"), errorMessage(err, t("tryAgain")));
      }
    } finally {
      setBusy(false);
    }
  };

  const Chips = ({ options, value, onSelect }: { options: { id: string; label: string }[]; value: string; onSelect: (id: string) => void }) => (
    <View style={[styles.chips, { flexDirection: rowDir }]}>
      {options.map((o) => {
        const on = value === o.id;
        return (
          <Pressable
            key={o.id}
            onPress={() => onSelect(o.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={[styles.chip, { backgroundColor: on ? d.red : d.surface, borderColor: on ? d.red : d.border }]}
          >
            <Text style={[styles.meta, { marginTop: 0, color: on ? "#FFFFFF" : d.ink }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  const title = found ? svcName(found.s) : t("askHospitalTitle");
  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={title} subtitle={params.name ? String(params.name) : undefined} onBack={() => (router.canGoBack() ? router.back() : router.replace("/directory/hospitals"))} />
      <KeyboardSafeView>
        <KeyboardScroll contentContainerStyle={styles.content}>
          <Pressable onPress={() => Linking.openURL("tel:1122")} accessibilityRole="button" style={[styles.banner, { flexDirection: rowDir, backgroundColor: d.redTint, borderColor: d.red }]}>
            <Icon name="call" size="medium" color={d.red} />
            <Text style={[styles.bannerText, { color: d.ink, textAlign: align }]}>{t("emergencyCallNote")}</Text>
          </Pressable>

          {failed ? (
            <Card style={styles.card}>
              <Text style={[styles.body, { color: d.ink, textAlign: align }]}>{t("couldntLoadHospital")}</Text>
              <SmallButton label={t("back")} onPress={() => router.back()} style={{ marginTop: 12 }} />
            </Card>
          ) : !care ? (
            <Card style={styles.card}>
              <Skeleton width="60%" height={16} />
            </Card>
          ) : !found || !canAsk(found.s) || !care.bookable ? (
            <Card style={styles.card}>
              <Text style={[styles.body, { color: d.ink, textAlign: align }]}>{t("serviceNoLongerAvailable")}</Text>
              <SmallButton label={t("back")} onPress={() => router.back()} style={{ marginTop: 12 }} />
            </Card>
          ) : (
            <>
              <Card style={styles.card}>
                <Text style={[styles.title, { color: d.ink, textAlign: align }]}>{svcName(found.s)}</Text>
                <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
                  {[deptName(found.dept), found.s.mode === "bed" && found.s.bed ? t(bedKey(found.s.bed)) : "", (() => { const f = feeText(found.s); return f ? t(f.key, f.vars) : ""; })()].filter(Boolean).join(" · ")}
                </Text>
                <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{t(found.s.mode === "bed" ? "bedAskNote" : found.s.mode === "enquiry" ? "questionAskNote" : "appointmentAskNote")}</Text>
              </Card>

              <Card style={styles.card}>
                <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("whoIsPatient")}</Text>
                <Chips options={(["self", "family", "other"] as const).map((r) => ({ id: r, label: t(`relation_${r}`) }))} value={relation} onSelect={(r) => setRelation(r as typeof relation)} />
                <FormField label={t("patientName")} value={patient} onChangeText={setPatient} maxLength={60} error={errors["patient.name"]} />
                <FormField label={t("patientAge")} value={age} onChangeText={setAge} keyboardType="number-pad" maxLength={3} error={errors["patient.age"]} />
                <Text style={[styles.label, { color: d.ink, textAlign: align, marginTop: 8 }]}>{t("patientSex")}</Text>
                <Chips options={(["female", "male", "other"] as const).map((x) => ({ id: x, label: t(`sex_${x}`) }))} value={sex} onSelect={(x) => setSex(x as typeof sex)} />
                <FormField label={t("contactPhone")} value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={20} error={errors.contactPhone} />
              </Card>

              {found.s.mode === "appointment" ? (
                <Card style={styles.card}>
                  <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("preferredDay")}</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chips, { flexDirection: rowDir, flexWrap: "nowrap" }]}>
                    {days.map((x, i) => {
                      const on = day === x;
                      return (
                        <Pressable key={x} onPress={() => setDay(x)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.chip, { backgroundColor: on ? d.red : d.surface, borderColor: on ? d.red : d.border }]}>
                          <Text style={[styles.meta, { marginTop: 0, color: on ? "#FFFFFF" : d.ink }]}>{dayLabel(x, i)}</Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                  {errors.preferredDate ? <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{errors.preferredDate}</Text> : null}
                  <Text style={[styles.label, { color: d.ink, textAlign: align, marginTop: 10 }]}>{t("preferredTime")}</Text>
                  <Chips options={WINDOWS.map((w) => ({ id: w, label: t(windowKey(w)) }))} value={win} onSelect={(w) => setWin(w as PreferredWindow)} />
                </Card>
              ) : null}

              <Card style={styles.card}>
                <FormField label={t(found.s.mode === "enquiry" ? "yourQuestion" : "noteForHospital")} value={note} onChangeText={setNote} maxLength={500} multiline error={errors.note} />
                {found.s.needsReferral ? (
                  <View style={[styles.row, { flexDirection: rowDir, marginTop: 8 }]}>
                    <Text style={[styles.body, { color: d.ink, flex: 1, textAlign: align }]}>{t("hasReferralLabel")}</Text>
                    <Toggle value={referral} onChange={setReferral} />
                  </View>
                ) : null}
                {errors.hasReferral ? <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{errors.hasReferral}</Text> : null}
              </Card>

              <Text style={[styles.meta, { color: d.muted, textAlign: align, marginBottom: 12 }]}>{t("carePrivacyNote")}</Text>
              <LargeButton label={t("sendRequest")} onPress={submit} loading={busy} />
            </>
          )}
          <BottomInset />
        </KeyboardScroll>
      </KeyboardSafeView>
    </View>
  );
}

export default function HospitalAskRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <AskScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  card: { marginBottom: 12, padding: 18 },
  row: { alignItems: "center", gap: 10 },
  title: { ...textStyle("h4") },
  label: { ...textStyle("label", "semibold"), marginBottom: 8 },
  body: { ...textStyle("body") },
  meta: { ...textStyle("bodySmall"), marginTop: 4 },
  chips: { flexWrap: "wrap", gap: 8, marginBottom: 6 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8 },
  banner: { alignItems: "center", gap: 10, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 },
  bannerText: { flex: 1, ...textStyle("bodySmall", "semibold") },
});
