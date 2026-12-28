import React, { useCallback, useState } from "react";
import { View, Text, Pressable, RefreshControl, StyleSheet, Linking } from "react-native";
import KeyboardFormView from "../../../src/components/KeyboardFormView";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../src/components/RequireAuth";
import { Card, DetailHeader, FormField, LargeButton, SmallButton, StatusPill, Toggle } from "../../../src/components/DesignKit";
import Icon from "../../../src/components/Icon";
import Skeleton from "../../../src/components/Skeleton";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useAlert } from "../../../src/context/AlertContext";
import { useOrgText, OrgTextKey } from "../../../src/i18n/organizationTranslations";
import { fleetApi, Driver, DriverList, FleetList, Vehicle, VehicleKind, VehicleStatus } from "../../../src/api/ambulance";
import { displayDateToIso, errorMessage, fieldErrors, isoToDisplayDate } from "../../../src/organizations/wizard";
import {
  EQUIPMENT,
  SETTABLE_STATUSES,
  VEHICLE_KINDS,
  driverBlockKey,
  equipmentKey,
  kindKey,
  plateInput,
  vehicleMeta,
  vehicleStatusKey,
} from "../../../src/organizations/ambulance";

type Form = {
  id: string | null;
  revision?: number;
  branchId: string;
  plate: string;
  kind: VehicleKind | "";
  make: string;
  model: string;
  year: string;
  equipment: string[];
  registrationNumber: string;
  registrationExpiry: string;
};
const emptyForm = (branchId = ""): Form => ({ id: null, branchId, plate: "", kind: "", make: "", model: "", year: "", equipment: ["oxygen", "stretcher", "first_aid"], registrationNumber: "", registrationExpiry: "" });

// The fleet of a verified ambulance service: its vehicles by station, with what stops
// each one from being sent (not yet checked by our team, registration expired, off duty),
// and its drivers with their licence and duty. The owner and managers add and edit
// vehicles and record licences; dispatchers set availability; drivers see the list.
function FleetScreen() {
  const d = useDesign();
  const { t: tk, isRTL } = useOrgText();
  const t = (k: string, vars?: Record<string, string | number>) => tk(k as OrgTextKey, vars);
  const router = useRouter();
  const alert = useAlert();
  const params = useLocalSearchParams<{ orgId: string; tab?: string }>();
  const orgId = String(params.orgId);
  const [tab, setTab] = useState<"vehicles" | "drivers">(params.tab === "drivers" ? "drivers" : "vehicles");
  const [fleet, setFleet] = useState<FleetList | null>(null);
  const [drivers, setDrivers] = useState<DriverList | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [licence, setLicence] = useState<{ userId: string; number: string; expiry: string; seen: boolean } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  const start = isRTL ? "flex-end" : "flex-start";

  const load = useCallback(async () => {
    try {
      const [f, dr] = await Promise.all([fleetApi.vehicles(orgId), fleetApi.drivers(orgId)]);
      setFleet(f);
      setDrivers(dr);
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

  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/organization/org/[orgId]", params: { orgId } }));
  const failedAlert = (title: string, err: unknown) => {
    const fields = fieldErrors(err);
    setErrors(fields);
    if (!Object.keys(fields).length) alert(title, errorMessage(err, t("tryAgain")));
  };

  const edit = (v: Vehicle) => {
    setErrors({});
    setForm({
      id: v.id,
      revision: v.revision,
      branchId: v.branchId,
      plate: v.plate,
      kind: v.kind,
      make: v.make,
      model: v.model,
      year: v.year ? String(v.year) : "",
      equipment: v.equipment,
      registrationNumber: v.registration.number,
      registrationExpiry: isoToDisplayDate(v.registration.expiryDate),
    });
  };

  const save = async () => {
    if (!form || busy) return;
    const local: Record<string, string> = {};
    if (!form.branchId) local.branchId = t("chooseStation");
    if (!form.plate.trim()) local.plate = t("enterPlate");
    if (!form.kind) local.kind = t("chooseKind");
    if (form.registrationNumber.trim().length < 3) local.registrationNumber = t("enterRegistration");
    const expiry = displayDateToIso(form.registrationExpiry);
    if (!expiry) local.registrationExpiry = t("enterDateFormat");
    if (Object.keys(local).length) return setErrors(local);
    const body = {
      branchId: form.branchId,
      plate: form.plate.trim(),
      kind: form.kind,
      make: form.make.trim(),
      model: form.model.trim(),
      year: form.year ? Number(form.year) : null,
      equipment: form.equipment,
      registrationNumber: form.registrationNumber.trim(),
      registrationExpiry: expiry,
      ...(form.id ? { revision: form.revision } : {}),
    };
    setBusy("save");
    try {
      if (form.id) await fleetApi.updateVehicle(orgId, form.id, body);
      else await fleetApi.addVehicle(orgId, body);
      setForm(null);
      await load();
    } catch (err) {
      failedAlert(t("couldntSave"), err);
    } finally {
      setBusy("");
    }
  };

  const setStatus = async (v: Vehicle, status: VehicleStatus) => {
    if (busy || v.status === status) return;
    setBusy(`status:${v.id}`);
    try {
      await fleetApi.setStatus(orgId, v.id, status);
      await load();
    } catch (err) {
      alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
    } finally {
      setBusy("");
    }
  };

  const remove = (v: Vehicle) =>
    alert(t("removeVehicleTitle", { plate: v.plate }), t("removeVehicleBody"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("removeVehicle"),
        style: "destructive",
        onPress: async () => {
          try {
            await fleetApi.remove(orgId, v.id, "removed");
            setForm(null);
            await load();
          } catch (err) {
            alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
          }
        },
      },
    ]);

  const saveLicence = async () => {
    if (!licence || busy) return;
    const expiry = displayDateToIso(licence.expiry);
    const local: Record<string, string> = {};
    if (licence.number.trim().length < 4) local.licenceNumber = t("enterLicenceNumber");
    if (!expiry) local.licenceExpiry = t("enterDateFormat");
    if (!licence.seen) local.seenOriginal = t("confirmSeenLicence");
    if (Object.keys(local).length) return setErrors(local);
    setBusy("licence");
    try {
      await fleetApi.setLicence(orgId, licence.userId, { licenceNumber: licence.number.trim(), licenceExpiry: expiry!, seenOriginal: licence.seen });
      setLicence(null);
      await load();
    } catch (err) {
      failedAlert(t("couldntSave"), err);
    } finally {
      setBusy("");
    }
  };

  const setDuty = async (dr: Driver, onDuty: boolean) => {
    if (busy) return;
    setBusy(`duty:${dr.userId}`);
    try {
      await fleetApi.setDuty(orgId, dr.userId, onDuty);
      await load();
    } catch (err) {
      alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
    } finally {
      setBusy("");
    }
  };

  const Chips = ({ options, value, onSelect, multi }: { options: { id: string; label: string }[]; value: string | string[]; onSelect: (id: string) => void; multi?: boolean }) => (
    <View style={[styles.chips, { flexDirection: rowDir }]}>
      {options.map((o) => {
        const on = multi ? (value as string[]).includes(o.id) : value === o.id;
        return (
          <Pressable
            key={o.id}
            onPress={() => onSelect(o.id)}
            accessibilityRole={multi ? "checkbox" : "radio"}
            accessibilityState={multi ? { checked: on } : { selected: on }}
            style={[styles.chip, { backgroundColor: on ? d.ink : d.surface, borderColor: on ? d.ink : d.border }]}
          >
            <Text style={[styles.meta, { marginTop: 0, color: on ? d.surface : d.ink }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
  const Err = ({ k }: { k: string }) => (errors[k] ? <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{errors[k]}</Text> : null);

  const vehicleForm = (f: Form) => (
    <Card style={styles.card}>
      <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{f.id ? t("editVehicle") : t("addVehicle")}</Text>
      {(fleet?.stations.length ?? 0) > 1 && (
        <>
          <Text style={[styles.label, { color: d.ink, textAlign: align, marginTop: 12 }]}>{t("stationLabel")}</Text>
          <Chips options={(fleet?.stations ?? []).map((s) => ({ id: s.id, label: s.name }))} value={f.branchId} onSelect={(id) => setForm({ ...f, branchId: id })} />
          <Err k="branchId" />
        </>
      )}
      <FormField label={t("plateLabel")} placeholder="LES-1234" value={f.plate} onChangeText={(x: string) => setForm({ ...f, plate: plateInput(x) })} autoCapitalize="characters" maxLength={20} error={errors.plate} />
      <Text style={[styles.label, { color: d.ink, textAlign: align, marginTop: 10 }]}>{t("kindLabel")}</Text>
      <Chips options={VEHICLE_KINDS.map((k) => ({ id: k, label: t(kindKey(k)) }))} value={f.kind} onSelect={(id) => setForm({ ...f, kind: id as VehicleKind })} />
      <Err k="kind" />
      <View style={[styles.twoCol, { flexDirection: rowDir }]}>
        <View style={{ flex: 1 }}>
          <FormField label={t("makeLabel")} value={f.make} onChangeText={(x: string) => setForm({ ...f, make: x })} maxLength={40} error={errors.make} />
        </View>
        <View style={{ flex: 1 }}>
          <FormField label={t("modelLabel")} value={f.model} onChangeText={(x: string) => setForm({ ...f, model: x })} maxLength={40} error={errors.model} />
        </View>
      </View>
      <FormField label={t("yearLabel")} value={f.year} onChangeText={(x: string) => setForm({ ...f, year: x.replace(/[^0-9]/g, "") })} keyboardType="number-pad" maxLength={4} error={errors.year} />
      <Text style={[styles.label, { color: d.ink, textAlign: align, marginTop: 10 }]}>{t("equipmentLabel")}</Text>
      <Chips
        multi
        options={EQUIPMENT.map((e) => ({ id: e, label: t(equipmentKey(e)) }))}
        value={f.equipment}
        onSelect={(id) => setForm({ ...f, equipment: f.equipment.includes(id) ? f.equipment.filter((x) => x !== id) : [...f.equipment, id] })}
      />
      <FormField label={t("registrationNumberLabel")} value={f.registrationNumber} onChangeText={(x: string) => setForm({ ...f, registrationNumber: x })} maxLength={40} error={errors.registrationNumber} />
      <FormField label={t("registrationExpiryLabel")} placeholder="DD/MM/YYYY" value={f.registrationExpiry} onChangeText={(x: string) => setForm({ ...f, registrationExpiry: x })} maxLength={10} error={errors.registrationExpiry} />
      <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t("vehicleCheckNote")}</Text>
      <View style={[styles.actions, { flexDirection: rowDir }]}>
        {f.id && <SmallButton label={t("removeVehicle")} variant="dangerOutline" onPress={() => remove(fleet!.vehicles.find((v) => v.id === f.id)!)} />}
        <SmallButton label={t("cancel")} onPress={() => setForm(null)} />
        <SmallButton label={t("save")} variant="primary" loading={busy === "save"} onPress={save} />
      </View>
    </Card>
  );

  const vehicleCard = (v: Vehicle) => {
    const meta = vehicleMeta(v);
    const reg = v.registration.daysLeft;
    return (
      <Card key={v.id} style={styles.card}>
        <View style={[styles.row, { flexDirection: rowDir }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{v.plate}</Text>
            <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
              {t(kindKey(v.kind))}
              {v.make || v.model ? ` · ${[v.make, v.model, v.year].filter(Boolean).join(" ")}` : ""}
              {(fleet?.stations.length ?? 0) > 1 ? ` · ${v.branchName}` : ""}
            </Text>
          </View>
          <StatusPill kind={meta.kind} icon={meta.icon} label={t(meta.key)} />
        </View>
        {v.verification.status === "unverified" && <Text style={[styles.meta, { color: "#B26A00", textAlign: align }]}>{t("vehicleWaitingCheck")}</Text>}
        {v.verification.status === "rejected" && <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{t("vehicleRejectedLine", { note: v.verification.note })}</Text>}
        <Text style={[styles.meta, { color: reg <= 30 ? d.red : d.text2, textAlign: align }]}>
          {t("registrationLine", { number: v.registration.number, date: isoToDisplayDate(v.registration.expiryDate) })}
        </Text>
        {v.equipment.length > 0 && <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{v.equipment.map((e) => t(equipmentKey(e))).join(" · ")}</Text>}
        {fleet?.canSetStatus && v.status !== "on_trip" && (
          <View style={{ marginTop: 10 }}>
            <Chips options={SETTABLE_STATUSES.map((s) => ({ id: s, label: t(vehicleStatusKey(s)) }))} value={v.status} onSelect={(s) => setStatus(v, s as VehicleStatus)} />
          </View>
        )}
        {fleet?.canManage && !form && (
          <SmallButton label={t("editVehicle")} height={34} onPress={() => edit(v)} style={{ marginTop: 8, alignSelf: start }} />
        )}
      </Card>
    );
  };

  const driverCard = (dr: Driver) => {
    const block = driverBlockKey(dr.dispatchBlock);
    const editing = licence?.userId === dr.userId;
    const self = drivers?.you === dr.userId;
    return (
      <Card key={dr.userId} style={styles.card}>
        <View style={[styles.row, { flexDirection: rowDir }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{dr.name || t("theDriver")}{self ? ` (${t("you")})` : ""}</Text>
            <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
              {dr.licence ? t("licenceShort", { number: dr.licence.number, date: isoToDisplayDate(dr.licence.expiryDate) }) : t("noLicenceRecorded")}
            </Text>
          </View>
          <StatusPill kind={block ? "warn" : "ok"} icon={block ? "warning" : "checkCircle"} label={t(block ?? "readyForTrips")} />
        </View>
        {(drivers?.canSetDuty || self) && !dr.currentTripId && (
          <View style={[styles.row, { flexDirection: rowDir, marginTop: 10 }]}>
            <Text style={[styles.body, { color: d.ink, flex: 1, marginTop: 0, textAlign: align }]}>{t("onDuty")}</Text>
            <Toggle value={dr.onDuty} onChange={(x: boolean) => setDuty(dr, x)} />
          </View>
        )}
        {!!dr.phone && !self && <SmallButton label={t("callRequester")} height={34} onPress={() => Linking.openURL(`tel:${dr.phone}`)} style={{ marginTop: 8, alignSelf: start }} />}
        {drivers?.canManage && !editing && (
          <SmallButton
            label={dr.licence ? t("updateLicence") : t("recordLicence")}
            height={34}
            variant={dr.licence ? "outline" : "primary"}
            onPress={() => {
              setErrors({});
              setLicence({ userId: dr.userId, number: "", expiry: dr.licence ? isoToDisplayDate(dr.licence.expiryDate) : "", seen: false });
            }}
            style={{ marginTop: 8, alignSelf: start }}
          />
        )}
        {editing && licence && (
          <View style={{ marginTop: 12 }}>
            <FormField label={t("licenceNumber")} value={licence.number} onChangeText={(x: string) => setLicence({ ...licence, number: x.toUpperCase() })} maxLength={30} autoCapitalize="characters" error={errors.licenceNumber} />
            <FormField label={t("licenceExpiryLabel")} placeholder="DD/MM/YYYY" value={licence.expiry} onChangeText={(x: string) => setLicence({ ...licence, expiry: x })} maxLength={10} error={errors.licenceExpiry} />
            <View style={[styles.row, { flexDirection: rowDir, marginTop: 8 }]}>
              <Text style={[styles.body, { color: d.ink, flex: 1, marginTop: 0, textAlign: align }]}>{t("seenOriginalLicence")}</Text>
              <Toggle value={licence.seen} onChange={(x: boolean) => setLicence({ ...licence, seen: x })} />
            </View>
            <Err k="seenOriginal" />
            <View style={[styles.actions, { flexDirection: rowDir }]}>
              <SmallButton label={t("cancel")} onPress={() => setLicence(null)} />
              <SmallButton label={t("save")} variant="primary" loading={busy === "licence"} onPress={saveLicence} />
            </View>
          </View>
        )}
      </Card>
    );
  };

  const ready = fleet ? fleet.vehicles.filter((v) => !v.dispatchBlock).length : 0;

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("fleetTitle")} onBack={goBack} />
      <KeyboardFormView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        <View style={[styles.tabs, { flexDirection: rowDir, borderColor: d.border }]}>
          {(["vehicles", "drivers"] as const).map((k) => (
            <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} style={[styles.tab, tab === k ? { backgroundColor: d.surface } : null]}>
              <Text style={[styles.label, { color: tab === k ? d.ink : d.text2, marginBottom: 0 }]}>
                {k === "vehicles" ? t("tabVehicles", { n: fleet?.vehicles.length ?? 0 }) : t("tabDrivers", { n: drivers?.drivers.length ?? 0 })}
              </Text>
            </Pressable>
          ))}
        </View>

        {failed && !fleet ? (
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t("couldntLoadFleet")}</Text>
            <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12, alignSelf: start }} />
          </Card>
        ) : !fleet || !drivers ? (
          [0, 1].map((i) => (
            <Card key={i} style={styles.card}>
              <Skeleton width="50%" height={16} style={{ marginBottom: 8 }} />
              <Skeleton width="80%" height={12} />
            </Card>
          ))
        ) : tab === "vehicles" ? (
          <>
            <Text style={[styles.meta, { color: d.text2, textAlign: align, marginBottom: 10 }]}>{t("vehiclesReadyLine", { ready, n: fleet.vehicles.length })}</Text>
            {form && !form.id && vehicleForm(form)}
            {fleet.vehicles.length === 0 && !form ? (
              <Card style={styles.card}>
                <Icon name="car-outline" size={28} color={d.muted} />
                <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t(fleet.canManage ? "noVehiclesManage" : "noVehiclesYet")}</Text>
              </Card>
            ) : (
              fleet.vehicles.map((v) => (form?.id === v.id ? <View key={v.id}>{vehicleForm(form)}</View> : vehicleCard(v)))
            )}
            {fleet.canManage && !form && (
              <LargeButton
                label={t("addVehicle")}
                variant="outline"
                icon={<Icon symbol="add" size="medium" tone="active" />}
                onPress={() => {
                  setErrors({});
                  setForm(emptyForm(fleet.stations.find((s) => s.isMain)?.id ?? fleet.stations[0]?.id ?? ""));
                }}
              />
            )}
          </>
        ) : (
          <>
            {drivers.drivers.length === 0 ? (
              <Card style={styles.card}>
                <Text style={[styles.body, { color: d.text2, textAlign: align, marginTop: 0 }]}>{t("noDriversYet")}</Text>
                <SmallButton label={t("inviteSomeone")} onPress={() => router.push({ pathname: "/organization/team/[orgId]", params: { orgId } })} style={{ marginTop: 12, alignSelf: start }} />
              </Card>
            ) : (
              drivers.drivers.map(driverCard)
            )}
            <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t("driversExplain")}</Text>
          </>
        )}
      </KeyboardFormView>
    </View>
  );
}

export default function FleetRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <FleetScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  card: { marginBottom: 12, padding: 18 },
  row: { alignItems: "center", gap: 12 },
  twoCol: { gap: 10 },
  cardTitle: { ...textStyle("h4") },
  body: { ...textStyle("body"), marginTop: 8 },
  meta: { ...textStyle("bodySmall"), marginTop: 4 },
  label: { ...textStyle("label", "semibold"), marginBottom: 6 },
  actions: { justifyContent: "flex-end", gap: 8, marginTop: 12, flexWrap: "wrap" },
  chips: { flexWrap: "wrap", gap: 8, marginBottom: 6 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 7 },
  tabs: { borderWidth: 1, borderRadius: 12, padding: 4, marginBottom: 12, gap: 4 },
  tab: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 9 },
});
