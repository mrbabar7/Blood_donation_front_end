import React, { useCallback, useEffect, useState } from "react";
import { View, Text, Pressable, RefreshControl, StyleSheet, Linking } from "react-native";
import KeyboardFormView from "../../../src/components/KeyboardFormView";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import MessageProviderButton from "../../../src/components/chat/MessageProviderButton";
import RequireAuth from "../../../src/components/RequireAuth";
import { Card, DetailHeader, FormField, LargeButton, SmallButton, StatusPill } from "../../../src/components/DesignKit";
import Skeleton from "../../../src/components/Skeleton";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useAlert } from "../../../src/context/AlertContext";
import { useOrgText, OrgTextKey } from "../../../src/i18n/organizationTranslations";
import { careApi, CareRequestList, StaffCareRequest } from "../../../src/api/hospital";
import { errorCode, errorMessage, fieldErrors, formatWhen } from "../../../src/organizations/wizard";
import { agoView } from "../../../src/organizations/workspace";
import { DECLINE_REASONS, bedKey, careDeclineKey, careMeta, careStatusKey, pkDay, pkInstant, serviceKey, windowKey } from "../../../src/organizations/hospital";
import { useShownName } from "../../../src/hooks/useShownName";

const POLL_MS = 30000;
type Panel =
  | { kind: "accept"; id: string; date: string; time: string; hours: string; answer: string; instructions: string }
  | { kind: "decline"; id: string; reason: string; note: string }
  | { kind: "cancel"; id: string; note: string };

// Patient requests at a verified hospital's branches. Waiting requests come first, oldest
// first, with the time left to answer. Coordinators and reception book a time, hold a
// bed or answer a question, or decline with a reason; booked visits are closed as done
// or didn't come. The list refreshes every 30 seconds.
function CareRequestsScreen() {
  const d = useDesign();
  const { t: tk, isRTL } = useOrgText();
  const shown = useShownName();
  const t = (k: string, vars?: Record<string, string | number>) => tk(k as OrgTextKey, vars);
  const router = useRouter();
  const alert = useAlert();
  const params = useLocalSearchParams<{ orgId: string; id?: string; branchId?: string }>();
  const orgId = String(params.orgId);
  const [filter, setFilter] = useState<"open" | "closed">("open");
  const [list, setList] = useState<CareRequestList | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  const load = useCallback(async () => {
    try {
      setList(await careApi.requests(orgId, { status: filter, branchId: params.branchId ? String(params.branchId) : null }));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [orgId, filter, params.branchId]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useEffect(() => {
    if (filter !== "open" || panel) return;
    const poll = setInterval(load, POLL_MS);
    return () => clearInterval(poll);
  }, [filter, panel, load]);

  const ago = (iso: string | null) => {
    const a = agoView(iso);
    return a ? t(a.key, { n: a.n }) : "";
  };
  const left = (iso: string | null) => {
    if (!iso) return "";
    const mins = Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 60000));
    return mins >= 60 ? t("hoursLeft", { n: Math.floor(mins / 60) }) : t("minutesLeft", { n: mins });
  };
  const svcName = (r: StaffCareRequest) => (serviceKey(r.serviceKey) ? t(serviceKey(r.serviceKey) as string) : r.serviceName);

  const act = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      setPanel(null);
      setErrors({});
      await load();
    } catch (err) {
      if (errorCode(err) === "STALE") {
        alert(t("alreadyAnswered"), errorMessage(err, ""));
        setPanel(null);
        await load();
      } else {
        const fields = fieldErrors(err);
        setErrors(fields);
        if (!Object.keys(fields).length) alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
      }
    } finally {
      setBusy(false);
    }
  };

  const submitAccept = (r: StaffCareRequest, p: Extract<Panel, { kind: "accept" }>) => {
    if (r.mode === "appointment") {
      const at = pkInstant(p.date, p.time);
      if (!at || at.getTime() <= Date.now()) return setErrors({ scheduledAt: t("chooseFutureTime") });
      return act(() => careApi.accept(orgId, r.id, { scheduledAt: at.toISOString(), instructions: p.instructions.trim(), revision: r.revision }));
    }
    if (r.mode === "bed") {
      const h = Number(p.hours);
      if (!Number.isInteger(h) || h < 1 || h > (list?.holdHoursMax ?? 12)) return setErrors({ holdHours: t("holdHoursRange", { max: list?.holdHoursMax ?? 12 }) });
      return act(() => careApi.accept(orgId, r.id, { holdHours: h, instructions: p.instructions.trim(), revision: r.revision }));
    }
    if (p.answer.trim().length < 5) return setErrors({ answer: t("writeAnswer") });
    return act(() => careApi.accept(orgId, r.id, { answer: p.answer.trim(), revision: r.revision }));
  };

  const Chips = ({ options, value, onSelect }: { options: { id: string; label: string }[]; value: string; onSelect: (id: string) => void }) => (
    <View style={[styles.chips, { flexDirection: rowDir }]}>
      {options.map((o) => {
        const on = value === o.id;
        return (
          <Pressable key={o.id} onPress={() => onSelect(o.id)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.chip, { backgroundColor: on ? d.ink : d.surface, borderColor: on ? d.ink : d.border }]}>
            <Text style={[styles.meta, { marginTop: 0, color: on ? d.surface : d.ink }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
  const Err = ({ k }: { k: string }) => (errors[k] ? <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{errors[k]}</Text> : null);

  const panelFor = (r: StaffCareRequest) => {
    if (!panel || panel.id !== r.id) return null;
    if (panel.kind === "accept") {
      return (
        <View style={[styles.inner, { borderColor: d.border }]}>
          {r.mode === "appointment" ? (
            <>
              <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("acceptAppointment")}</Text>
              <View style={[styles.twoCol, { flexDirection: rowDir }]}>
                <View style={{ flex: 1 }}>
                  <FormField label={t("dateLabel")} placeholder="YYYY-MM-DD" value={panel.date} onChangeText={(v: string) => setPanel({ ...panel, date: v })} maxLength={10} />
                </View>
                <View style={{ flex: 1 }}>
                  <FormField label={t("timeLabel")} placeholder="10:30" value={panel.time} onChangeText={(v: string) => setPanel({ ...panel, time: v })} maxLength={5} />
                </View>
              </View>
              <Err k="scheduledAt" />
            </>
          ) : r.mode === "bed" ? (
            <>
              <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("holdBed")}</Text>
              <FormField label={t("holdHoursLabel", { max: list?.holdHoursMax ?? 12 })} value={panel.hours} onChangeText={(v: string) => setPanel({ ...panel, hours: v.replace(/[^0-9]/g, "") })} keyboardType="number-pad" maxLength={2} error={errors.holdHours} />
            </>
          ) : (
            <FormField label={t("answerLabel")} value={panel.answer} onChangeText={(v: string) => setPanel({ ...panel, answer: v })} maxLength={1000} multiline error={errors.answer} />
          )}
          {r.mode !== "enquiry" && <FormField label={t("instructionsLabel")} value={panel.instructions} onChangeText={(v: string) => setPanel({ ...panel, instructions: v })} maxLength={500} multiline />}
          <View style={[styles.actions, { flexDirection: rowDir }]}>
            <SmallButton label={t("cancel")} onPress={() => { setPanel(null); setErrors({}); }} />
            <SmallButton label={t(r.mode === "enquiry" ? "sendAnswer" : "confirmAction")} variant="primary" loading={busy} onPress={() => submitAccept(r, panel)} />
          </View>
        </View>
      );
    }
    if (panel.kind === "decline") {
      return (
        <View style={[styles.inner, { borderColor: d.border }]}>
          <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("declineReasonLabel")}</Text>
          <Chips options={DECLINE_REASONS.map((x) => ({ id: x, label: t(careDeclineKey(x)) }))} value={panel.reason} onSelect={(x) => setPanel({ ...panel, reason: x })} />
          <Err k="reason" />
          <FormField label={t("noteForPatient")} value={panel.note} onChangeText={(v: string) => setPanel({ ...panel, note: v })} maxLength={300} multiline error={errors.note} />
          <View style={[styles.actions, { flexDirection: rowDir }]}>
            <SmallButton label={t("cancel")} onPress={() => { setPanel(null); setErrors({}); }} />
            <SmallButton
              label={t("declineAction")}
              variant="dangerOutline"
              loading={busy}
              onPress={() => {
                if (!panel.reason) return setErrors({ reason: t("chooseReason") });
                if (panel.reason === "other" && panel.note.trim().length < 5) return setErrors({ note: t("sayWhy") });
                act(() => careApi.decline(orgId, r.id, { reason: panel.reason, note: panel.note.trim(), revision: r.revision }));
              }}
            />
          </View>
        </View>
      );
    }
    return (
      <View style={[styles.inner, { borderColor: d.border }]}>
        <FormField label={t("cancelBookingNote")} value={panel.note} onChangeText={(v: string) => setPanel({ ...panel, note: v })} maxLength={300} multiline error={errors.note} />
        <View style={[styles.actions, { flexDirection: rowDir }]}>
          <SmallButton label={t("back")} onPress={() => { setPanel(null); setErrors({}); }} />
          <SmallButton
            label={t("cancelBooking")}
            variant="dangerOutline"
            loading={busy}
            onPress={() => (panel.note.trim().length < 5 ? setErrors({ note: t("sayWhy") }) : act(() => careApi.cancel(orgId, r.id, panel.note.trim(), r.revision)))}
          />
        </View>
      </View>
    );
  };

  const card = (r: StaffCareRequest) => {
    const m = careMeta(r.status);
    const highlight = params.id === r.id;
    return (
      <Card key={r.id} style={[styles.card, highlight ? { borderColor: d.red, borderWidth: 1 } : null]}>
        <View style={[styles.row, { flexDirection: rowDir }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{svcName(r)}</Text>
            <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{[r.departmentName, r.branchName, ago(r.createdAt)].filter(Boolean).join(" · ")}</Text>
          </View>
          <StatusPill kind={m.kind} icon={m.icon} label={t(careStatusKey(r.status))} />
        </View>
        {r.status === "pending" && r.expiresAt ? <Text style={[styles.meta, { color: r.mode === "bed" ? d.red : "#B26A00", textAlign: align }]}>{t("answerWithin", { time: left(r.expiresAt) })}</Text> : null}
        <Text style={[styles.body, { color: d.ink, textAlign: align, marginTop: 8 }]}>
          {[shown(r.patient.name), r.patient.age != null ? t("ageYears", { age: r.patient.age }) : "", r.patient.sex ? t(`sex_${r.patient.sex}`) : "", r.patient.relation !== "self" ? t(`relation_${r.patient.relation}`) : ""].filter(Boolean).join(" · ")}
        </Text>
        {r.mode === "bed" && r.bedKind ? <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{t(bedKey(r.bedKind))}</Text> : null}
        {r.preferredDate ? <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{t("preferredLabel", { date: r.preferredDate, window: t(windowKey(r.preferredWindow)) })}</Text> : null}
        {r.hasReferral ? <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{t("referralYes")}</Text> : null}
        {r.note ? <Text style={[styles.meta, { color: d.ink, textAlign: align }]}>“{r.note}”</Text> : null}
        {r.scheduledAt ? <Text style={[styles.meta, { color: d.ink, textAlign: align }]}>{t("bookedFor", { when: formatWhen(r.scheduledAt) })}</Text> : null}
        {r.holdUntil ? <Text style={[styles.meta, { color: d.ink, textAlign: align }]}>{t("heldUntil", { when: formatWhen(r.holdUntil) })}</Text> : null}
        {r.answer ? <Text style={[styles.meta, { color: d.ink, textAlign: align }]}>{t("answeredWith", { text: r.answer })}</Text> : null}
        {r.declineReason ? <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{t(careDeclineKey(r.declineReason))}{r.staffNote ? `: ${r.staffNote}` : ""}</Text> : null}
        {r.respondedByName ? <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t("answeredBy", { name: r.respondedByName })}</Text> : null}
        {panelFor(r)}
        {!panel || panel.id !== r.id ? (
          <View style={[styles.actions, { flexDirection: rowDir }]}>
            <MessageProviderButton kind="hospital_request" refId={r.id} as="org" height={34} />
            {r.status === "pending" || r.status === "accepted" ? <SmallButton label={t("callPatient")} icon="phone" height={34} onPress={() => Linking.openURL(`tel:${r.contactPhone.replace(/[^\d+]/g, "")}`)} /> : null}
            {r.actions.includes("accept") && (
              <SmallButton
                label={t(r.mode === "bed" ? "holdBed" : r.mode === "enquiry" ? "answerQuestion" : "acceptAppointment")}
                variant="primary"
                height={34}
                onPress={() => { setErrors({}); setPanel({ kind: "accept", id: r.id, date: r.preferredDate || pkDay(1), time: r.preferredWindow === "afternoon" ? "14:00" : r.preferredWindow === "evening" ? "18:00" : "10:00", hours: "2", answer: "", instructions: "" }); }}
              />
            )}
            {r.actions.includes("decline") && <SmallButton label={t("declineAction")} height={34} onPress={() => { setErrors({}); setPanel({ kind: "decline", id: r.id, reason: "", note: "" }); }} />}
            {r.actions.includes("complete") && <SmallButton label={t("markCompleted")} variant="primary" height={34} loading={busy} onPress={() => act(() => careApi.complete(orgId, r.id, r.revision))} />}
            {r.actions.includes("no_show") && <SmallButton label={t("markNoShow")} height={34} loading={busy} onPress={() => act(() => careApi.noShow(orgId, r.id, r.revision))} />}
            {r.actions.includes("cancel") && <SmallButton label={t("cancelBooking")} variant="dangerOutline" height={34} onPress={() => { setErrors({}); setPanel({ kind: "cancel", id: r.id, note: "" }); }} />}
          </View>
        ) : null}
      </Card>
    );
  };

  const items = list?.items ?? [];
  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("careRequestsTitle")} onBack={() => (router.canGoBack() ? router.back() : router.replace({ pathname: "/organization/org/[orgId]", params: { orgId } }))} />
      <KeyboardFormView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <View style={[styles.tabs, { flexDirection: rowDir }]}>
          {(["open", "closed"] as const).map((k) => (
            <Pressable key={k} onPress={() => { setFilter(k); setList(null); setPanel(null); }} accessibilityRole="tab" accessibilityState={{ selected: filter === k }} style={[styles.tab, { borderBottomColor: filter === k ? d.red : "transparent" }]}>
              <Text style={[styles.label, { color: filter === k ? d.ink : d.muted, marginBottom: 0 }]}>
                {t(k === "open" ? "filterOpen" : "filterClosed")}
                {k === "open" && list?.counts.pending ? ` (${list.counts.pending})` : ""}
              </Text>
            </Pressable>
          ))}
        </View>
        {failed && !list ? (
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t("couldntLoadRequests")}</Text>
            <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12 }} />
          </Card>
        ) : !list ? (
          <Card style={styles.card}>
            <Skeleton width="60%" height={16} />
            <View style={{ height: 10 }} />
            <Skeleton width="40%" height={14} />
          </Card>
        ) : items.length === 0 ? (
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t("noCareRequestsTitle")}</Text>
            <Text style={[styles.body, { color: d.text2, textAlign: align, marginTop: 6 }]}>{t("noCareRequestsBody")}</Text>
          </Card>
        ) : (
          items.map(card)
        )}
        {items.length > 0 && !items[0].canManage ? <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t("viewOnlyRequests")}</Text> : null}
        {list?.hasMore ? (
          <LargeButton
            label={t("showMore")}
            variant="outline"
            onPress={async () => {
              try {
                const more = await careApi.requests(orgId, { status: filter, before: items[items.length - 1]?.id });
                setList({ ...more, items: [...items, ...more.items] });
              } catch (err) {
                alert(t("couldntLoadRequests"), errorMessage(err, t("tryAgain")));
              }
            }}
          />
        ) : null}
      </KeyboardFormView>
    </View>
  );
}

export default function CareRequestsRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <CareRequestsScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  card: { marginBottom: 12, padding: 18 },
  cardTitle: { ...textStyle("h4") },
  row: { alignItems: "center", gap: 10 },
  label: { ...textStyle("label", "semibold"), marginBottom: 6 },
  body: { ...textStyle("body") },
  meta: { ...textStyle("bodySmall"), marginTop: 4 },
  chips: { flexWrap: "wrap", gap: 8, marginBottom: 8 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7 },
  actions: { gap: 8, marginTop: 12, flexWrap: "wrap" },
  twoCol: { gap: 10 },
  inner: { borderWidth: 1, borderRadius: 12, padding: 12, marginTop: 12 },
  tabs: { gap: 16, marginBottom: 12 },
  tab: { paddingVertical: 8, borderBottomWidth: 2 },
});
