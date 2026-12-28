import React, { useRef, useState } from "react";
import { View, Text, Pressable, StyleSheet, Linking } from "react-native";
import { BottomInset } from "../../src/components/StickyFooter";
import KeyboardScroll from "../../src/components/KeyboardScroll";
import KeyboardSafeView from "../../src/components/KeyboardSafeView";
import { useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../src/components/RequireAuth";
import { Card, DetailHeader, FormField, LargeButton, SmallButton } from "../../src/components/DesignKit";
import Icon from "../../src/components/Icon";
import { useDesign } from "../../src/theme/redesign";
import { textStyle } from "../../src/theme/typography";
import { useAlert } from "../../src/context/AlertContext";
import { useAuth } from "../../src/context/AuthContext";
import { useLocationProblem } from "../../src/hooks/useLocationProblem";
import { useRegions } from "../../src/hooks/useRegions";
import { locateDevice, placeNames } from "../../src/location/device";
import { addressLineFrom, resolveArea, wholeAddress } from "../../src/location/resolve";
import { useOrgText, OrgTextKey } from "../../src/i18n/organizationTranslations";
import { ambulanceTripsApi, TripCondition, TripNeed } from "../../src/api/ambulance";
import { errorCode, errorMessage, fieldErrors } from "../../src/organizations/wizard";
import { CONDITIONS, NEEDS, conditionKey, needKey } from "../../src/organizations/ambulance";

// Asking a verified ambulance service for an ambulance. Short on purpose: what happened,
// where to pick up, a phone number to call back. The service has a few minutes to answer;
// for a life-threatening emergency the screen always offers Rescue 1122 first.
function RequestScreen() {
  const d = useDesign();
  const { t: tk, isRTL } = useOrgText();
  const t = (k: string, vars?: Record<string, string | number>) => tk(k as OrgTextKey, vars);
  const router = useRouter();
  const alert = useAlert();
  const { user } = useAuth() as any;
  const params = useLocalSearchParams<{ listingId: string; name?: string }>();
  const [condition, setCondition] = useState<TripCondition | "">("");
  const [need, setNeed] = useState<TripNeed>("any");
  const [phone, setPhone] = useState<string>(String(user?.phone ?? ""));
  const [patient, setPatient] = useState("");
  const [pickup, setPickup] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  /** The address filled in from the position: another position may replace it, typed text stays. */
  const filled = useRef("");
  const { regions } = useRegions();
  const explain = useLocationProblem();
  const [destination, setDestination] = useState("");
  const [note, setNote] = useState("");
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  const useMyLocation = async () => {
    if (locating) return;
    setLocating(true);
    const here = await locateDevice({ precise: true, maxAgeMs: 2 * 60_000 });
    if (!here.ok) {
      setLocating(false);
      return explain(here.problem);
    }
    setCoords({ lat: here.fix.latitude, lng: here.fix.longitude });
    // The driver gets the exact position; the words are for the call
    const names = await placeNames(here.fix);
    const area = resolveArea(here.fix, regions, names);
    const text = area.ok ? wholeAddress(addressLineFrom(names, area, regions, isRTL), area, regions, isRTL) : "";
    const before = filled.current;
    if (text) filled.current = text;
    setPickup((cur) => (text && (!cur.trim() || cur === before) ? text : cur));
    setLocating(false);
  };

  const submit = async () => {
    if (busy) return;
    const local: Record<string, string> = {};
    if (!condition) local.condition = t("chooseWhatHappened");
    if (phone.replace(/\D/g, "").length < 7) local.contactPhone = t("enterPhone");
    if (pickup.trim().length < 5) local.pickup = t("enterPickup");
    if (Object.keys(local).length) return setErrors(local);
    setErrors({});
    setBusy(true);
    try {
      const trip = await ambulanceTripsApi.request({
        listingId: String(params.listingId),
        condition: condition as TripCondition,
        need,
        contactPhone: phone.trim(),
        patientName: patient.trim(),
        note: note.trim(),
        pickup: { address: pickup.trim(), ...(coords ?? {}) },
        ...(destination.trim() ? { destination: { address: destination.trim() } } : {}),
      });
      router.replace({ pathname: "/ambulance-trip/[id]", params: { id: trip.id } });
    } catch (err) {
      const code = errorCode(err);
      if (code === "OPEN_REQUEST_EXISTS") {
        const mine = await ambulanceTripsApi.mine().catch(() => []);
        const open = mine.find((x) => ["requested", "assigned", "en_route", "at_pickup", "transporting"].includes(x.status));
        alert(t("openRequestTitle"), errorMessage(err, ""), [
          { text: t("cancel"), style: "cancel" },
          ...(open ? [{ text: t("viewRequest"), onPress: () => router.replace({ pathname: "/ambulance-trip/[id]", params: { id: open.id } }) }] : []),
        ]);
      } else if (code === "NOT_BOOKABLE" || code === "NOT_AVAILABLE") {
        alert(t("serviceUnavailableTitle"), errorMessage(err, t("tryAgain")));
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

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("requestAmbulance")} subtitle={params.name ? String(params.name) : undefined} onBack={() => (router.canGoBack() ? router.back() : router.replace("/directory/ambulances"))} />
      <KeyboardSafeView>
        <KeyboardScroll contentContainerStyle={styles.content}>
          <Pressable onPress={() => Linking.openURL("tel:1122")} accessibilityRole="button" style={[styles.banner, { flexDirection: rowDir, backgroundColor: d.redTint, borderColor: d.red }]}>
            <Icon name="call" size="medium" color={d.red} />
            <Text style={[styles.bannerText, { color: d.ink, textAlign: align }]}>{t("call1122First")}</Text>
          </Pressable>

          <Card style={styles.card}>
            <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("whatHappened")}</Text>
            <Chips options={CONDITIONS.map((c) => ({ id: c, label: t(conditionKey(c)) }))} value={condition} onSelect={(c) => setCondition(c as TripCondition)} />
            {errors.condition ? <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{errors.condition}</Text> : null}

            <Text style={[styles.label, { color: d.ink, textAlign: align, marginTop: 12 }]}>{t("pickupLabel")}</Text>
            <SmallButton label={t("useMyLocation")} icon="locationOn" loading={locating} onPress={useMyLocation} style={{ alignSelf: isRTL ? "flex-end" : "flex-start", marginBottom: 6 }} />
            {coords ? <Text accessibilityLiveRegion="polite" style={[styles.meta, { color: d.okText, textAlign: align, marginTop: 0, marginBottom: 6 }]}>{t(pickup && pickup !== filled.current ? "pickupKept" : "locationAdded")}</Text> : null}
            <FormField label={t("pickupAddress")} value={pickup} onChangeText={setPickup} maxLength={200} multiline error={errors.pickup} />
            <FormField label={t("contactPhone")} value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={20} error={errors.contactPhone} />
          </Card>

          <Card style={styles.card}>
            <Text style={[styles.meta, { color: d.muted, textAlign: align, marginTop: 0 }]}>{t("optionalDetails")}</Text>
            <FormField label={t("patientName")} value={patient} onChangeText={setPatient} maxLength={60} />
            <FormField label={t("destinationOptional")} value={destination} onChangeText={setDestination} maxLength={200} error={errors.destination} />
            <Text style={[styles.label, { color: d.ink, textAlign: align, marginTop: 10 }]}>{t("ambulanceType")}</Text>
            <Chips options={NEEDS.map((n) => ({ id: n, label: t(needKey(n)) }))} value={need} onSelect={(n) => setNeed(n as TripNeed)} />
            <FormField label={t("noteForService")} value={note} onChangeText={setNote} maxLength={300} multiline />
          </Card>

          <Text style={[styles.meta, { color: d.muted, textAlign: align, marginBottom: 12 }]}>{t("requestPrivacyNote")}</Text>
          <LargeButton label={t("sendRequest")} onPress={submit} loading={busy} />
          <BottomInset />
        </KeyboardScroll>
      </KeyboardSafeView>
    </View>
  );
}

export default function AmbulanceRequestRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <RequestScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  card: { marginBottom: 12, padding: 18 },
  label: { ...textStyle("label", "semibold"), marginBottom: 8 },
  meta: { ...textStyle("bodySmall"), marginTop: 4 },
  chips: { flexWrap: "wrap", gap: 8, marginBottom: 6 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8 },
  banner: { alignItems: "center", gap: 10, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 },
  bannerText: { flex: 1, ...textStyle("bodySmall", "semibold") },
});
