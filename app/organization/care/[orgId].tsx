import React, { useCallback, useState } from "react";
import { View, Text, Pressable, RefreshControl, StyleSheet } from "react-native";
import KeyboardFormView from "../../../src/components/KeyboardFormView";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../src/components/RequireAuth";
import { Card, DetailHeader, FormField, LargeButton, SmallButton, StatusPill, Toggle } from "../../../src/components/DesignKit";
import Skeleton from "../../../src/components/Skeleton";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useAlert } from "../../../src/context/AlertContext";
import { useOrgText, OrgTextKey } from "../../../src/i18n/organizationTranslations";
import { careApi, Availability, BedKind, CareOverview, CareService, Department } from "../../../src/api/hospital";
import { errorCode, errorMessage, fieldErrors } from "../../../src/organizations/wizard";
import { agoView } from "../../../src/organizations/workspace";
import {
  AVAILABILITY,
  DEPARTMENTS,
  SERVICES,
  availabilityKey,
  availabilityMeta,
  bedKey,
  bedRows,
  bedsToSend,
  catalogueMode,
  departmentKey,
  feeText,
  modeKey,
  serviceKey,
} from "../../../src/organizations/hospital";

type DeptForm = { id: string | null; revision?: number; key: string; name: string; phone: string; headName: string; hours: string };
type SvcForm = {
  deptId: string;
  revision?: number;
  id: string | null;
  key: string;
  name: string;
  mode: "appointment" | "enquiry";
  description: string;
  feeMin: string;
  feeMax: string;
  needsReferral: boolean;
  accepting: boolean;
};

// Departments, services and beds of a verified hospital, per branch. Coordinators and
// managers add and change departments and services (fees, referral, whether patients can
// ask in the app); reception and coordinators keep availability and bed counts current.
function CareScreen() {
  const d = useDesign();
  const { t: tk, isRTL } = useOrgText();
  const t = (k: string, vars?: Record<string, string | number>) => tk(k as OrgTextKey, vars);
  const router = useRouter();
  const alert = useAlert();
  const params = useLocalSearchParams<{ orgId: string; tab?: string; branchId?: string }>();
  const orgId = String(params.orgId);
  const [tab, setTab] = useState<"departments" | "beds">(params.tab === "beds" ? "beds" : "departments");
  const [data, setData] = useState<CareOverview | null>(null);
  const [branchId, setBranchId] = useState<string | null>(params.branchId ? String(params.branchId) : null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [dept, setDept] = useState<DeptForm | null>(null);
  const [svc, setSvc] = useState<SvcForm | null>(null);
  const [beds, setBeds] = useState<{ kind: BedKind; total: string; free: string }[] | null>(null);
  const [bedNote, setBedNote] = useState("");
  const [avail, setAvail] = useState<{ deptId: string; serviceId: string; value: Availability; note: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  const start = isRTL ? "flex-end" : "flex-start";

  const load = useCallback(async () => {
    try {
      const o = await careApi.overview(orgId);
      setData(o);
      setBranchId((cur) => (cur && o.branches.some((b) => b.id === cur) ? cur : o.branches[0]?.id ?? null));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [orgId]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const branch = data?.branches.find((b) => b.id === branchId) ?? null;
  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/organization/org/[orgId]", params: { orgId } }));
  const deptName = (x: { key: string; name: string }) => (departmentKey(x.key) ? t(departmentKey(x.key) as string) : x.name);
  const svcName = (s: { key: string; name: string }) => (serviceKey(s.key) ? t(serviceKey(s.key) as string) : s.name);
  const ago = (iso: string | null | undefined) => {
    const a = agoView(iso ?? null);
    return a ? t(a.key, { n: a.n }) : "";
  };
  const failedAlert = async (err: unknown) => {
    if (errorCode(err) === "STALE") {
      alert(t("staleChanged"), errorMessage(err, ""));
      setDept(null);
      setSvc(null);
      await load();
      return;
    }
    const fields = fieldErrors(err);
    setErrors(fields);
    if (!Object.keys(fields).length) alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
  };
  const run = async (key: string, fn: () => Promise<unknown>, after?: () => void) => {
    if (busy) return;
    setBusy(key);
    try {
      await fn();
      after?.();
      setErrors({});
      await load();
    } catch (err) {
      await failedAlert(err);
    } finally {
      setBusy("");
    }
  };

  const saveDept = () => {
    if (!dept || !branch) return;
    if (!dept.id && !dept.key) return setErrors({ key: t("chooseDepartment") });
    if ((dept.key === "other" || (!dept.id && dept.key === "other")) && dept.name.trim().length < 2) return setErrors({ name: t("nameTheDepartment") });
    const body: Record<string, unknown> = { phone: dept.phone.trim(), headName: dept.headName.trim(), hours: dept.hours.trim() };
    if (dept.key === "other") body.name = dept.name.trim();
    if (dept.id) run("dept", () => careApi.updateDepartment(orgId, dept.id!, { ...body, revision: dept.revision }), () => setDept(null));
    else run("dept", () => careApi.addDepartment(orgId, { ...body, branchId: branch.id, key: dept.key }), () => setDept(null));
  };
  const removeDept = (x: Department) =>
    alert(t("removeDepartment"), t("removeDepartmentBody"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("removeDepartment"), style: "destructive", onPress: () => run("dept", () => careApi.removeDepartment(orgId, x.id, x.revision), () => setDept(null)) },
    ]);

  const saveSvc = () => {
    if (!svc) return;
    if (!svc.id && !svc.key) return setErrors({ key: t("chooseService") });
    if (svc.key === "other" && svc.name.trim().length < 2) return setErrors({ name: t("nameTheService") });
    const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(/,/g, "")));
    const lo = num(svc.feeMin);
    const hi = num(svc.feeMax);
    if ((lo != null && !Number.isInteger(lo)) || (hi != null && !Number.isInteger(hi))) return setErrors({ feeMin: t("enterWholeNumbers") });
    if (lo != null && hi != null && hi < lo) return setErrors({ feeMax: t("feeMaxBelowMin") });
    const body: Record<string, unknown> = { description: svc.description.trim(), feeMin: lo, feeMax: hi, needsReferral: svc.needsReferral, accepting: svc.accepting, revision: svc.revision };
    if (svc.key === "other") Object.assign(body, { name: svc.name.trim(), mode: svc.mode });
    if (svc.id) run("svc", () => careApi.updateService(orgId, svc.deptId, svc.id!, body), () => setSvc(null));
    else run("svc", () => careApi.addService(orgId, svc.deptId, { ...body, key: svc.key }), () => setSvc(null));
  };
  const removeSvc = (x: Department, s: CareService) =>
    alert(t("removeService"), t("removeServiceBody"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("removeService"), style: "destructive", onPress: () => run("svc", () => careApi.removeService(orgId, x.id, s.id, x.revision), () => setSvc(null)) },
    ]);
  const saveAvail = () => {
    if (!avail) return;
    run("avail", () => careApi.setAvailability(orgId, avail.deptId, avail.serviceId, avail.value, avail.note.trim()), () => setAvail(null));
  };
  const saveBeds = () => {
    if (!beds || !branch) return;
    const out = bedsToSend(beds);
    if ("error" in out) return setErrors({ [`beds.${out.kind}`]: t(out.error) });
    run("beds", () => careApi.setBeds(orgId, branch.id, { beds: out.beds, note: bedNote.trim(), revision: branch.beds.revision }), () => setBeds(null));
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

  const deptForm = (f: DeptForm) => {
    const taken = new Set((branch?.departments ?? []).map((x) => x.key).filter((k) => k !== "other"));
    return (
      <Card style={styles.card}>
        <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{f.id ? t("editDepartment") : t("addDepartment")}</Text>
        {!f.id && (
          <>
            <Text style={[styles.label, { color: d.ink, textAlign: align, marginTop: 10 }]}>{t("departmentLabel")}</Text>
            <Chips options={DEPARTMENTS.filter((k) => !taken.has(k)).map((k) => ({ id: k, label: k === "other" ? t("otherDepartment") : t(`dept_${k}`) }))} value={f.key} onSelect={(k) => setDept({ ...f, key: k })} />
            <Err k="key" />
          </>
        )}
        {f.key === "other" && <FormField label={t("departmentName")} value={f.name} onChangeText={(x: string) => setDept({ ...f, name: x })} maxLength={60} error={errors.name} />}
        <FormField label={t("departmentPhone")} value={f.phone} onChangeText={(x: string) => setDept({ ...f, phone: x })} keyboardType="phone-pad" maxLength={20} error={errors.phone} />
        <FormField label={t("departmentHead")} value={f.headName} onChangeText={(x: string) => setDept({ ...f, headName: x })} maxLength={60} />
        <FormField label={t("departmentHours")} placeholder={t("departmentHoursHint")} value={f.hours} onChangeText={(x: string) => setDept({ ...f, hours: x })} maxLength={80} />
        <View style={[styles.actions, { flexDirection: rowDir }]}>
          {f.id && <SmallButton label={t("removeDepartment")} variant="dangerOutline" onPress={() => removeDept(branch!.departments.find((x) => x.id === f.id)!)} />}
          <SmallButton label={t("cancel")} onPress={() => { setDept(null); setErrors({}); }} />
          <SmallButton label={t("save")} variant="primary" loading={busy === "dept"} onPress={saveDept} />
        </View>
      </Card>
    );
  };

  const svcForm = (f: SvcForm, x: Department) => {
    const taken = new Set(x.services.map((s) => s.key).filter((k) => k !== "other"));
    const mode = f.key === "other" ? f.mode : catalogueMode(f.key);
    return (
      <View style={[styles.inner, { borderColor: d.border }]}>
        <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{f.id ? t("editService") : t("addService")}</Text>
        {!f.id && (
          <>
            <Chips options={SERVICES.filter((k) => !taken.has(k)).map((k) => ({ id: k, label: k === "other" ? t("otherService") : t(`svc_${k}`) }))} value={f.key} onSelect={(k) => setSvc({ ...f, key: k })} />
            <Err k="key" />
          </>
        )}
        {f.key === "other" && (
          <>
            <FormField label={t("serviceName")} value={f.name} onChangeText={(v: string) => setSvc({ ...f, name: v })} maxLength={60} error={errors.name} />
            <Text style={[styles.label, { color: d.ink, textAlign: align, marginTop: 8 }]}>{t("serviceModeLabel")}</Text>
            <Chips options={(["appointment", "enquiry"] as const).map((m) => ({ id: m, label: t(modeKey(m)) }))} value={f.mode} onSelect={(m) => setSvc({ ...f, mode: m as "appointment" | "enquiry" })} />
          </>
        )}
        {f.key ? <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t("patientsAskFor", { what: t(modeKey(mode)) })}</Text> : null}
        {mode !== "emergency" && (
          <>
            <FormField label={t("serviceDescription")} value={f.description} onChangeText={(v: string) => setSvc({ ...f, description: v })} maxLength={300} multiline />
            <View style={[styles.twoCol, { flexDirection: rowDir }]}>
              <View style={{ flex: 1 }}>
                <FormField label={t("feeMinLabel")} value={f.feeMin} onChangeText={(v: string) => setSvc({ ...f, feeMin: v.replace(/[^0-9]/g, "") })} keyboardType="number-pad" maxLength={8} error={errors.feeMin} />
              </View>
              <View style={{ flex: 1 }}>
                <FormField label={t("feeMaxLabel")} value={f.feeMax} onChangeText={(v: string) => setSvc({ ...f, feeMax: v.replace(/[^0-9]/g, "") })} keyboardType="number-pad" maxLength={8} error={errors.feeMax} />
              </View>
            </View>
            <View style={[styles.toggleRow, { flexDirection: rowDir }]}>
              <Text style={[styles.body, { color: d.ink, flex: 1, textAlign: align }]}>{t("needsReferral")}</Text>
              <Toggle value={f.needsReferral} onChange={(v) => setSvc({ ...f, needsReferral: v })} />
            </View>
            <View style={[styles.toggleRow, { flexDirection: rowDir }]}>
              <Text style={[styles.body, { color: d.ink, flex: 1, textAlign: align }]}>{t("acceptingRequests")}</Text>
              <Toggle value={f.accepting} onChange={(v) => setSvc({ ...f, accepting: v })} />
            </View>
          </>
        )}
        <View style={[styles.actions, { flexDirection: rowDir }]}>
          {f.id && <SmallButton label={t("removeService")} variant="dangerOutline" onPress={() => removeSvc(x, x.services.find((s) => s.id === f.id)!)} />}
          <SmallButton label={t("cancel")} onPress={() => { setSvc(null); setErrors({}); }} />
          <SmallButton label={t("save")} variant="primary" loading={busy === "svc"} onPress={saveSvc} />
        </View>
      </View>
    );
  };

  const serviceRow = (x: Department, s: CareService) => {
    const fee = feeText(s);
    const m = availabilityMeta(s.availability);
    const editingAvail = avail && avail.serviceId === s.id;
    return (
      <View key={s.id} style={[styles.service, { borderTopColor: d.border }]}>
        <View style={[styles.row, { flexDirection: rowDir }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: d.ink, textAlign: align, marginBottom: 0 }]}>{svcName(s)}</Text>
            <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
              {[t(modeKey(s.mode)), fee ? t(fee.key, fee.vars) : "", s.needsReferral ? t("referralNeeded") : "", s.mode !== "emergency" && !s.accepting ? t("callOnly") : ""].filter(Boolean).join(" · ")}
            </Text>
          </View>
          {s.mode !== "emergency" && <StatusPill kind={m.kind} icon={m.icon} label={t(availabilityKey(s.availability))} />}
        </View>
        {s.availabilityNote ? <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{s.availabilityNote}</Text> : null}
        {s.mode !== "emergency" && s.availabilityAt ? <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t("updatedAgo", { ago: ago(s.availabilityAt) })}</Text> : null}
        {editingAvail ? (
          <View style={{ marginTop: 8 }}>
            <Chips options={AVAILABILITY.map((a) => ({ id: a, label: t(availabilityKey(a)) }))} value={avail!.value} onSelect={(v) => setAvail({ ...avail!, value: v as Availability })} />
            <FormField label={t("availabilityNote")} value={avail!.note} onChangeText={(v: string) => setAvail({ ...avail!, note: v })} maxLength={120} />
            <View style={[styles.actions, { flexDirection: rowDir }]}>
              <SmallButton label={t("cancel")} onPress={() => setAvail(null)} />
              <SmallButton label={t("save")} variant="primary" loading={busy === "avail"} onPress={saveAvail} />
            </View>
          </View>
        ) : (
          <View style={[styles.actions, { flexDirection: rowDir }]}>
            {data?.canUpdateAvailability && s.mode !== "emergency" && <SmallButton label={t("updateAvailability")} height={34} onPress={() => setAvail({ deptId: x.id, serviceId: s.id, value: s.availability, note: s.availabilityNote })} />}
            {data?.canManage && (
              <SmallButton
                label={t("edit")}
                height={34}
                onPress={() => {
                  setErrors({});
                  setSvc({ deptId: x.id, revision: x.revision, id: s.id, key: s.key, name: s.customName || s.name, mode: s.mode === "enquiry" ? "enquiry" : "appointment", description: s.description, feeMin: s.feeMin == null ? "" : String(s.feeMin), feeMax: s.feeMax == null ? "" : String(s.feeMax), needsReferral: s.needsReferral, accepting: s.accepting });
                }}
              />
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("careTitle")} onBack={goBack} />
      <KeyboardFormView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        {failed && !data ? (
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t("couldntLoadCare")}</Text>
            <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12 }} />
          </Card>
        ) : !data ? (
          <Card style={styles.card}>
            <Skeleton width="60%" height={16} />
            <View style={{ height: 10 }} />
            <Skeleton width="40%" height={14} />
          </Card>
        ) : (
          <>
            <View style={[styles.tabs, { flexDirection: rowDir }]}>
              {(["departments", "beds"] as const).map((k) => (
                <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} style={[styles.tab, { borderBottomColor: tab === k ? d.red : "transparent" }]}>
                  <Text style={[styles.label, { color: tab === k ? d.ink : d.muted, marginBottom: 0 }]}>{t(k === "departments" ? "departmentsTab" : "bedsTab")}</Text>
                </Pressable>
              ))}
            </View>
            {data.branches.length > 1 && <Chips options={data.branches.map((b) => ({ id: b.id, label: b.name }))} value={branchId ?? ""} onSelect={(id) => { setBranchId(id); setDept(null); setSvc(null); setBeds(null); }} />}
            {!data.canManage && tab === "departments" && <Text style={[styles.meta, { color: d.muted, textAlign: align, marginBottom: 8 }]}>{t("viewOnlyCare")}</Text>}

            {!branch ? null : tab === "departments" ? (
              <>
                {dept && !dept.id && deptForm(dept)}
                {branch.departments.length === 0 && !dept ? (
                  <Card style={styles.card}>
                    <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t("noDepartmentsTitle")}</Text>
                    <Text style={[styles.body, { color: d.text2, textAlign: align, marginTop: 6 }]}>{t("noDepartmentsBody")}</Text>
                  </Card>
                ) : null}
                {branch.departments.map((x) =>
                  dept && dept.id === x.id ? (
                    <React.Fragment key={x.id}>{deptForm(dept)}</React.Fragment>
                  ) : (
                    <Card key={x.id} style={styles.card}>
                      <View style={[styles.row, { flexDirection: rowDir }]}>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{deptName(x)}</Text>
                          <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{[x.hours, x.phone, x.headName].filter(Boolean).join(" · ")}</Text>
                        </View>
                        {data.canManage && <SmallButton label={t("edit")} height={34} onPress={() => { setErrors({}); setDept({ id: x.id, revision: x.revision, key: x.key, name: x.customName || "", phone: x.phone, headName: x.headName, hours: x.hours }); }} />}
                      </View>
                      {x.services.length === 0 ? <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t("noServicesYet")}</Text> : null}
                      {x.services.map((s) => (svc && svc.id === s.id ? <React.Fragment key={s.id}>{svcForm(svc, x)}</React.Fragment> : serviceRow(x, s)))}
                      {svc && !svc.id && svc.deptId === x.id ? svcForm(svc, x) : null}
                      {data.canManage && !svc && (
                        <SmallButton
                          label={t("addService")}
                          icon="add"
                          height={34}
                          onPress={() => { setErrors({}); setSvc({ deptId: x.id, revision: x.revision, id: null, key: "", name: "", mode: "appointment", description: "", feeMin: "", feeMax: "", needsReferral: false, accepting: true }); }}
                          style={{ alignSelf: start, marginTop: 10 }}
                        />
                      )}
                    </Card>
                  ),
                )}
                {data.canManage && !dept && <LargeButton label={t("addDepartment")} variant="outline" onPress={() => { setErrors({}); setDept({ id: null, key: "", name: "", phone: "", headName: "", hours: "" }); }} />}
              </>
            ) : (
              <Card style={styles.card}>
                <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t("bedsTitle")}</Text>
                <Text style={[styles.meta, { color: branch.beds.stale ? "#B26A00" : d.muted, textAlign: align }]}>
                  {branch.beds.reportedAt ? t("bedsReportedAgo", { ago: ago(branch.beds.reportedAt), name: branch.beds.updatedByName || "" }) : t("bedsNeverReported")}
                </Text>
                {branch.beds.stale && branch.beds.reportedAt ? <Text style={[styles.meta, { color: "#B26A00", textAlign: align }]}>{t("bedsStaleWarning", { hours: data.staleHours })}</Text> : null}
                {beds ? (
                  <>
                    {beds.map((row, i) => (
                      <View key={row.kind}>
                        <View style={[styles.bedRow, { flexDirection: rowDir }]}>
                          <Text style={[styles.body, { color: d.ink, flex: 1.2, textAlign: align }]}>{t(bedKey(row.kind))}</Text>
                          <View style={{ flex: 1 }}>
                            <FormField label={t("bedTotal")} value={row.total} onChangeText={(v: string) => setBeds(beds.map((b, j) => (j === i ? { ...b, total: v.replace(/[^0-9]/g, "") } : b)))} keyboardType="number-pad" maxLength={4} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <FormField label={t("bedFree")} value={row.free} onChangeText={(v: string) => setBeds(beds.map((b, j) => (j === i ? { ...b, free: v.replace(/[^0-9]/g, "") } : b)))} keyboardType="number-pad" maxLength={4} />
                          </View>
                        </View>
                        <Err k={`beds.${row.kind}`} />
                      </View>
                    ))}
                    <FormField label={t("bedsNote")} value={bedNote} onChangeText={setBedNote} maxLength={200} />
                    <View style={[styles.actions, { flexDirection: rowDir }]}>
                      <SmallButton label={t("cancel")} onPress={() => { setBeds(null); setErrors({}); }} />
                      <SmallButton label={t("saveBeds")} variant="primary" loading={busy === "beds"} onPress={saveBeds} />
                    </View>
                  </>
                ) : (
                  <>
                    {branch.beds.beds.length === 0 ? <Text style={[styles.body, { color: d.text2, textAlign: align, marginTop: 8 }]}>{t("noBedsYet")}</Text> : null}
                    {branch.beds.beds.map((b) => (
                      <View key={b.kind} style={[styles.bedRow, { flexDirection: rowDir }]}>
                        <Text style={[styles.body, { color: d.ink, flex: 1, textAlign: align }]}>{t(bedKey(b.kind))}</Text>
                        <Text style={[styles.label, { color: b.free > 0 ? d.ink : d.red, marginBottom: 0 }]}>{t("bedsFreeOf", { free: b.free, total: b.total })}</Text>
                      </View>
                    ))}
                    {branch.beds.note ? <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{branch.beds.note}</Text> : null}
                    {data.canUpdateAvailability && <SmallButton label={t("updateBeds")} variant="primary" onPress={() => { setErrors({}); setBedNote(branch.beds.note); setBeds(bedRows(branch.beds.beds)); }} style={{ alignSelf: start, marginTop: 12 }} />}
                  </>
                )}
              </Card>
            )}
          </>
        )}
      </KeyboardFormView>
    </View>
  );
}

export default function CareRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <CareScreen />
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
  actions: { gap: 8, marginTop: 10, flexWrap: "wrap" },
  twoCol: { gap: 10 },
  toggleRow: { alignItems: "center", gap: 10, marginTop: 10 },
  service: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, marginTop: 12 },
  inner: { borderWidth: 1, borderRadius: 12, padding: 12, marginTop: 12 },
  tabs: { gap: 16, marginBottom: 12 },
  tab: { paddingVertical: 8, borderBottomWidth: 2 },
  bedRow: { alignItems: "center", gap: 10, marginTop: 8 },
});
