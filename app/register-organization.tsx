import React, { useEffect, useRef, useState } from "react";
import RequireAuth from "../src/components/RequireAuth";
import { View, Text, Pressable, StyleSheet, Image, ActivityIndicator } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { Card, DetailHeader, FormField, LargeButton, SectionLabel, SmallButton, Toggle } from "../src/components/DesignKit";
import KeyboardFormView from "../src/components/KeyboardFormView";
import Dropdown from "../src/components/Dropdown";
import { directoryApi, OrgType } from "../src/api/directory";
import { miscApi } from "../src/api/misc";
import { orgTypeMeta } from "../src/constants/orgTypeMeta";
import { pakistanLocations as fallbackLocations, provinces as fallbackProvinces } from "../src/data/pakistanLocations";
import { resolveAreaFromCoords } from "../src/utils/geo";
import { apiError } from "../src/api/client";
import { useFeatureFlag } from "../src/context/FeatureFlagContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";
import { useDesign } from "../src/theme/redesign";
import { textStyle } from "../src/theme/typography";
import Icon from "../src/components/Icon";
import { useOrgText } from "../src/i18n/organizationTranslations";
import { enterServicesMode } from "../src/organizations/appMode";

// New listings from this form: hospitals and ambulances. Blood banks now apply through
// Other Services (verified registration, feature F1); existing blood bank listings can
// still be edited here.
const typeRows: OrgType[][] = [["hospitals", "ambulances"]];
const typeMeta = orgTypeMeta;

// Kept as fixed English enum values intentionally — these are stored verbatim
// on the listing document and compared elsewhere as plain strings, not
// display labels. Translating them would silently break data written by
// Urdu-mode users vs read by English-mode admin screens. Only the labels
// around them (headers, buttons) are translated below.
const orgTypeOptions: Record<OrgType, string[]> = {
  hospitals: ["Private", "Government", "Semi-Government", "Trust / Charitable"],
  ambulances: ["Free Service", "Government", "Private"],
  bloodbanks: ["Hospital-based", "Independent", "Charitable / Non-profit"],
};

// Same shape the backend validates (utils/directoryValidation.js).
const isValidFix = (c?: { latitude: number; longitude: number } | null): c is { latitude: number; longitude: number } =>
  !!c &&
  Number.isFinite(c.latitude) &&
  Number.isFinite(c.longitude) &&
  Math.abs(c.latitude) <= 90 &&
  Math.abs(c.longitude) <= 180 &&
  !(c.latitude === 0 && c.longitude === 0);
const isValidPhone = (v: string) => /^[+()\-\s\d]{7,20}$/.test(v) && v.replace(/\D/g, "").length >= 7;
// Website is optional; a scheme is not required.
const isValidWebsite = (v: string) => !/\s/.test(v) && /^(https?:\/\/)?[^\s/.]+\.[^\s]+$/i.test(v);

// Street part of a reverse-geocoded place ("12, Mall Road, Gulberg"), without repeating the city/province
// that already have their own fields.
function buildStreet(place: Location.LocationGeocodedAddress | undefined, skip: string[]): string {
  if (!place) return "";
  const skipSet = new Set(skip.filter(Boolean).map((s) => s.toLowerCase()));
  const parts = [place.name, place.street, place.district].filter((p): p is string => !!p && !skipSet.has(p.toLowerCase()));
  return Array.from(new Set(parts)).join(", ");
}

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// Presentational helpers live at MODULE level, never inside the screen: a
// component defined inside another component's body is a new type on every
// render, so React remounts everything under it on each keystroke and the
// focused TextInput loses focus.
function FieldLabel({ children }: { children: React.ReactNode }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  return <Text style={[styles.fieldLabel, { color: d.ink, textAlign: isRTL ? "right" : "left" }]}>{children}</Text>;
}

function FieldError({ message }: { message?: string }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  if (!message) return null;
  return <Text style={[styles.errorText, { color: d.red, textAlign: isRTL ? "right" : "left" }]}>{message}</Text>;
}

// Section = muted caps heading + bordered card with the fields inside.
function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  return (
    <View style={{ marginBottom: 20 }}>
      <SectionLabel style={{ marginBottom: hint ? 4 : 10 }}>{title}</SectionLabel>
      {!!hint && <Text style={[styles.hint, { color: d.muted, textAlign: isRTL ? "right" : "left" }]}>{hint}</Text>}
      <Card style={{ padding: 16 }}>{children}</Card>
    </View>
  );
}

// Pops back to Directories when it is already in the stack, otherwise
// navigates to it (falls back to replace on router versions without dismissTo).
function goToDirectories(router: ReturnType<typeof useRouter>) {
  if (typeof (router as any).dismissTo === "function") (router as any).dismissTo("/directories");
  else router.replace("/directories");
}

// Sentence-case a label that is stored in caps for the old design.
const sentence = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

function RegisterOrganizationScreen() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const { t: orgT } = useOrgText();
  const alert = useAlert();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const orgLabel = (ty: OrgType): string =>
    ({ bloodbanks: t("orgChoiceBloodBank"), hospitals: t("orgChoiceHospital"), ambulances: t("orgChoiceAmbulance") }[ty]);
  // my-directories.tsx passes editType + editId + entry (JSON) when opening
  // this form to edit an existing listing; absent for a fresh registration.
  const { editType, editId, entry: entryParam } = useLocalSearchParams<{ editType?: OrgType; editId?: string; entry?: string }>();
  const isEditing = !!editId && !!editType;
  const registrationEnabled = useFeatureFlag("directory_registration");

  const [type, setType] = useState<OrgType>((editType as OrgType) || "hospitals");
  const [name, setName] = useState("");
  const [orgType, setOrgType] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  // Normalized address: Province + City (depends on the province) + Full Address.
  const [province, setProvince] = useState("");
  const [city, setCity] = useState("");
  const [fullAddress, setFullAddress] = useState("");
  // "gps" once "Use my location" produced the coordinates; "manual" otherwise.
  const [addressSource, setAddressSource] = useState<"manual" | "gps">("manual");
  // Province the GPS fix resolved to — if the person then picks a different one, the fix no longer applies.
  const gpsProvince = useRef<string | null>(null);
  // Province/city lists: backend-driven with the bundled list as fallback — same pattern as manage-addresses.tsx.
  const [locations, setLocations] = useState<Record<string, string[]>>(fallbackLocations);
  const [provinceList, setProvinceList] = useState<string[]>(fallbackProvinces);
  // Listings saved before the structured address existed only have one free-text address.
  const [legacyAddress, setLegacyAddress] = useState(false);
  const [locNotice, setLocNotice] = useState<{ kind: "ok" | "warn"; text: string } | null>(null);
  const [timing, setTiming] = useState("24/7 Service Available");
  const [startTime, setStartTime] = useState("08:00 AM");
  const [endTime, setEndTime] = useState("08:00 PM");
  // Structured hours (drives the exact "Open now" filter). Defaults to 24h to
  // match the default free-text timing above.
  const [open24h, setOpen24h] = useState(true);
  const [category, setCategory] = useState("");
  const [selectedDays, setSelectedDays] = useState<string[]>(days);
  const [image, setImage] = useState<string>(""); // base64 data URI
  const [submitting, setSubmitting] = useState(false);
  // Inline field errors, keyed by field; cleared as the person edits that field.
  const [errors, setErrors] = useState<Record<string, string>>({});
  const clearErr = (k: string) => setErrors((prev) => (prev[k] ? { ...prev, [k]: "" } : prev));

  // Facility coordinates (static): from the device location, or stored on an existing listing.
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [capturingLocation, setCapturingLocation] = useState(false);

  useEffect(() => {
    miscApi
      .getRegions()
      .then((res) => {
        const regions = res.data.regions ?? [];
        if (regions.length > 0) {
          setLocations(Object.fromEntries(regions.map((r: any) => [r.province, r.cities])));
          setProvinceList(regions.map((r: any) => r.province));
        }
      })
      .catch(() => {
        // keep the bundled list
      });
  }, []);

  useEffect(() => {
    if (!entryParam) return;
    try {
      const e = JSON.parse(entryParam);
      setName(e.name ?? "");
      setOrgType(e.orgType ?? "");
      setPhone(e.phone ?? "");
      setWebsite(e.website ?? "");
      // Structured address when present; otherwise fall back to the legacy single-line address.
      const ad = e.addressDetails;
      setProvince(ad?.province ?? "");
      setCity(ad?.city ?? "");
      setFullAddress(ad?.fullAddress || e.address || "");
      setAddressSource(ad?.source === "gps" ? "gps" : "manual");
      setLegacyAddress(!ad?.province || !ad?.city);
      setTiming(e.timing ?? "");
      if (typeof e.open24h === "boolean") setOpen24h(e.open24h);
      else if (/24\s*(\/\s*7|hours?|hrs?)/i.test(e.timing ?? "")) setOpen24h(true);
      else setOpen24h(false);
      if (typeof e.openMinutes === "number") setStartTime(minutesToClock(e.openMinutes));
      if (typeof e.closeMinutes === "number") setEndTime(minutesToClock(e.closeMinutes));
      if (e.location?.latitude != null && e.location?.longitude != null) {
        const saved = { latitude: e.location.latitude, longitude: e.location.longitude };
        if (isValidFix(saved)) setCoords(saved);
      }
      setCategory((e.category ?? []).join(", "));
      setSelectedDays(e.operatingDays ?? days);
      setImage(e.image ?? "");
    } catch {
      // Malformed/missing entry param — leave the form blank rather than crash.
    }
  }, [entryParam]);

  const minutesToClock = (mins: number) => {
    const h24 = Math.floor(mins / 60) % 24;
    const m = mins % 60;
    const ap = h24 >= 12 ? "PM" : "AM";
    const h = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ap}`;
  };

  const toggleDay = (d: string) =>
    setSelectedDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));

  // Ambulance model requires startTime/endTime as real Date objects (this was
  // the "error of end time and start time" bug — the form never sent them at
  // all before). Parse a simple "08:00 AM" string against today's date.
  const parseClockTime = (value: string): Date | null => {
    const m = value.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (!m) return null;
    let hours = parseInt(m[1], 10) % 12;
    if (/pm/i.test(m[3])) hours += 12;
    const d = new Date();
    d.setHours(hours, parseInt(m[2], 10), 0, 0);
    return d;
  };

  // No S3/multer setup in this project — pick from the library, downscale via
  // base64 quality, and store the data URI directly on the listing document.
  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      return alert(t("permissionNeededTitle"), t("locationAccessDistanceDesc"));
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.5,
      base64: true,
      aspect: [4, 3],
      allowsEditing: true,
    });
    if (!result.canceled && result.assets?.[0]?.base64) {
      const mime = result.assets[0].mimeType || "image/jpeg";
      setImage(`data:${mime};base64,${result.assets[0].base64}`);
    }
  };

  // "Use my location": asks for foreground permission when pressed, reads the device position, then
  // reverse-geocodes it into Province / City / Full Address. Everything it fills stays editable, and
  // every failure (denied, GPS off, geocoder down, partial result) falls back to manual entry with a
  // message — it never blocks the form. Pressing it does NOT satisfy validation by itself: the address
  // fields must still be complete when submitting.
  const useCurrentLocation = async () => {
    if (capturingLocation) return;
    setCapturingLocation(true);
    setLocNotice(null);
    clearErr("location");
    try {
      let granted = false;
      try {
        granted = (await Location.requestForegroundPermissionsAsync()).status === "granted";
      } catch {
        granted = false;
      }
      if (!granted) {
        setLocNotice({ kind: "warn", text: t("locPermissionDeniedManual") });
        return;
      }

      let fix: { latitude: number; longitude: number } | null = null;
      try {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        fix = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      } catch {
        fix = null;
      }
      if (!isValidFix(fix)) {
        setLocNotice({ kind: "warn", text: t("locUnavailableManual") });
        return;
      }

      let detectedProvince: string | null = null;
      let detectedCity: string | null = null;
      let street = "";
      try {
        const area = await resolveAreaFromCoords(fix.latitude, fix.longitude, provinceList, locations);
        detectedProvince = area.province;
        detectedCity = area.city;
        const [place] = await Location.reverseGeocodeAsync(fix);
        street = buildStreet(place, [area.city ?? "", area.province ?? ""]);
      } catch {
        // geocoder unavailable — handled as "nothing detected" below; the coordinates are still kept
      }

      setCoords(fix);
      setAddressSource("gps");
      gpsProvince.current = detectedProvince;

      const provinceChanged = !!detectedProvince && detectedProvince !== province;
      if (detectedProvince) {
        setProvince(detectedProvince);
        clearErr("province");
      }
      if (detectedCity) {
        setCity(detectedCity);
        clearErr("city");
      } else if (provinceChanged) {
        setCity(""); // the previous city belongs to another province
      }
      if (street) {
        setFullAddress(street);
        clearErr("fullAddress");
      }

      const finalProvince = detectedProvince || province;
      const finalCity = detectedCity || (provinceChanged ? "" : city);
      const finalStreet = street || fullAddress;
      if (!detectedProvince && !detectedCity && !street) {
        setLocNotice({ kind: "warn", text: t("locGeocodeFailedManual") });
      } else if (finalProvince && finalCity && finalStreet.trim()) {
        setLocNotice({ kind: "ok", text: t("locAutofilled") });
      } else {
        setLocNotice({ kind: "warn", text: t("locPartialManual") });
      }
    } catch {
      setLocNotice({ kind: "warn", text: t("locUnavailableManual") });
    } finally {
      setCapturingLocation(false);
    }
  };

  // City options depend on the province: choosing another province clears a city that does not
  // belong to it, and drops a GPS fix that was resolved to a different province.
  const pickProvince = (p: string) => {
    if (p === province) return;
    setProvince(p);
    setCity((prev) => ((locations[p] ?? []).includes(prev) ? prev : ""));
    clearErr("province");
    clearErr("city");
    if (addressSource === "gps" && gpsProvince.current && gpsProvince.current !== p) {
      setCoords(null);
      setAddressSource("manual");
      gpsProvince.current = null;
      setLocNotice({ kind: "warn", text: t("locCoordsDiscarded") });
    }
  };

  const submit = async () => {
    if (!isEditing && !registrationEnabled) {
      return alert(t("registrationsPausedTitle"), t("registrationsPausedBody"));
    }
    // Field-level validation (same required set as before, shown inline).
    const nextErrors: Record<string, string> = {};
    if (!name.trim()) nextErrors.name = t("fieldRequiredError");
    if (!orgType) nextErrors.orgType = t("orgTypeRequiredError");
    // Phone Number is the only required contact number.
    const phoneTrim = phone.trim();
    if (!phoneTrim) nextErrors.phone = t("phoneRequiredError");
    else if (!isValidPhone(phoneTrim)) nextErrors.phone = t("phoneInvalidError");
    if (website.trim() && !isValidWebsite(website.trim())) nextErrors.website = t("websiteInvalidError");
    // Complete address: Province + City + Full Address (typed or autofilled).
    if (!province) nextErrors.province = t("provinceRequiredError");
    if (!city.trim()) nextErrors.city = t("cityRequiredError");
    const streetTrim = fullAddress.trim();
    if (!streetTrim) nextErrors.fullAddress = t("fullAddressRequiredError");
    else if (streetTrim.length < 5) nextErrors.fullAddress = t("fullAddressTooShortError");
    // GPS-sourced addresses additionally need real coordinates.
    if (addressSource === "gps" && !isValidFix(coords)) nextErrors.location = t("locationCoordsRequiredError");
    if (!category.trim()) nextErrors.category = t("fieldRequiredError");

    // Structured hours: 24h, or a parsed start/end pair.
    let parsedStart: Date | null = null;
    let parsedEnd: Date | null = null;
    if (open24h) {
      parsedStart = parseClockTime("12:00 AM");
      parsedEnd = parseClockTime("11:59 PM");
    } else {
      parsedStart = parseClockTime(startTime);
      parsedEnd = parseClockTime(endTime);
      if (!parsedStart || !parsedEnd) nextErrors.hours = t("fixServiceHoursBody");
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    const toMins = (dt: Date) => dt.getHours() * 60 + dt.getMinutes();
    // Keep the human-readable timing in step with the structured hours when
    // the person left the default text in place.
    const timingText = !open24h && (!timing.trim() || /24\s*(\/\s*7|hours?|hrs?)/i.test(timing)) ? `${startTime} - ${endTime}` : timing;

    setSubmitting(true);
    try {
      // Facility coordinates: the captured GPS fix if there is one, otherwise a
      // best-effort geocode of the typed address (silently skipped on failure).
      let facilityCoords = isValidFix(coords) ? coords : null;
      if (!facilityCoords) {
        try {
          const found = await Location.geocodeAsync([streetTrim, city.trim(), province].join(", "));
          const first = found?.[0] ? { latitude: found[0].latitude, longitude: found[0].longitude } : null;
          if (isValidFix(first)) facilityCoords = first;
        } catch {
          // no geocoder available — listing is saved without coordinates
        }
      }
      const payload = {
        name,
        orgType,
        timing: timingText,
        open24h,
        openMinutes: open24h ? null : toMins(parsedStart as Date),
        closeMinutes: open24h ? null : toMins(parsedEnd as Date),
        // Static facility location. On edit, `null` makes the server forget coordinates that no longer apply.
        ...(facilityCoords
          ? { location: { latitude: facilityCoords.latitude, longitude: facilityCoords.longitude } }
          : isEditing
            ? { location: null }
            : {}),
        operatingDays: selectedDays,
        phone: phoneTrim,
        category: category.split(",").map((c) => c.trim()).filter(Boolean),
        website: website.trim(),
        addressDetails: { province, city: city.trim(), fullAddress: streetTrim, source: addressSource },
        image,
        ...(type === "ambulances" && !isEditing && parsedStart && parsedEnd
          ? { startTime: parsedStart.toISOString(), endTime: parsedEnd.toISOString() }
          : {}),
      };

      if (isEditing) {
        await directoryApi.update(editType as OrgType, editId as string, payload);
        alert(t("updatedTitle"), t("listingUpdatedBody"), [{ text: t("doneLabel"), onPress: () => router.back() }]);
      } else {
        await directoryApi.register(type, payload);
        alert(
          t("submittedTitle"),
          t("verifiedWithin2448Body"),
          [{ text: t("doneLabel"), onPress: () => router.replace("/directories") }]
        );
      }
    } catch (err: any) {
      alert(t("couldntSubmit"), apiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  // Back arrow and Cancel always return to the Directories main screen.
  const goBack = () => goToDirectories(router);
  const hasErrors = Object.values(errors).some(Boolean);
  const sideMargin = (n: number) => (isRTL ? { marginLeft: n } : { marginRight: n });

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={isEditing ? t("editYourListingTitle") : t("registerAnOrgTitle")} onBack={goBack} />

      {/* KeyboardFormView = KeyboardAvoidingView + ScrollView with
          keyboardShouldPersistTaps="handled": the focused field stays above the
          keyboard and the primary actions remain reachable by scrolling. */}
      <KeyboardFormView
        style={{ backgroundColor: d.canvasAlt }}
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 120 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.intro, { color: d.text2, textAlign: align }]}>
          {isEditing ? t("updateOrgDetailsDesc") : t("joinAsPartnerDesc")}
        </Text>

        {!isEditing && !registrationEnabled && (
          <View style={[styles.banner, { flexDirection: rowDir, backgroundColor: d.warnBg, borderColor: d.warnBorder }]}>
            <Icon symbol="warning" size="medium" color={d.warnIcon} />
            <Text style={[styles.bannerText, { color: d.dark ? d.warnText : "#7A4E06", textAlign: align }, isRTL ? { marginRight: 10 } : { marginLeft: 10 }]}>
              {t("registrationsPausedBanner")}
            </Text>
          </View>
        )}

        {/* Organization type (new registrations only) */}
        {!isEditing && (
          <View style={{ marginBottom: 20 }}>
            <SectionLabel style={{ marginBottom: 10 }}>{t("orgStepTypeTitle")}</SectionLabel>
            {typeRows.map((row, rowIndex) => (
            <View key={rowIndex} style={[styles.typeRow, { flexDirection: rowDir }, rowIndex === 0 && { marginBottom: 10 }]}>
              {row.map((ty) => {
                const active = type === ty;
                const meta = typeMeta[ty];
                return (
                  <Pressable
                    key={ty}
                    onPress={() => {
                      setType(ty);
                      setOrgType("");
                      clearErr("orgType");
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    style={({ pressed }) => [
                      styles.typeCard,
                      {
                        borderColor: active ? d.teal : d.border,
                        borderWidth: active ? 2 : 1,
                        backgroundColor: active ? d.tealTint : d.surface,
                        opacity: pressed ? 0.9 : 1,
                      },
                    ]}
                  >
                    <View style={[styles.typeTile, { backgroundColor: meta.color + "1A" }]}>
                      <Icon name={meta.icon} size="medium" color={meta.color} />
                    </View>
                    <Text numberOfLines={2} style={[styles.typeLabel, { color: active ? d.teal : d.ink }]}>
                      {orgLabel(ty)}
                    </Text>
                    {active && (
                      <View style={[styles.typeCheck, isRTL ? { left: 8 } : { right: 8 }]}>
                        <Icon symbol="checkCircle" size="medium" tone="active" />
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
            ))}
            <Pressable
              onPress={async () => {
                await enterServicesMode();
                router.replace("/organization");
              }}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.bankLink,
                { flexDirection: rowDir, borderColor: d.border, backgroundColor: d.surface, opacity: pressed ? 0.9 : 1 },
              ]}
            >
              <View style={[styles.typeTile, { backgroundColor: typeMeta.bloodbanks.color + "1A", marginBottom: 0 }]}>
                <Icon name={typeMeta.bloodbanks.icon} size="medium" color={typeMeta.bloodbanks.color} />
              </View>
              <View style={[{ flex: 1 }, isRTL ? { marginRight: 12 } : { marginLeft: 12 }]}>
                <Text style={[styles.typeLabel, { color: d.ink, textAlign: align }]}>{orgT("registerBloodBankTitle")}</Text>
                <Text style={{ ...textStyle("bodySmall"), color: d.text2, textAlign: align }}>{orgT("servicesModeTitle")}</Text>
              </View>
              <View style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}>
                <Icon symbol="chevronRight" size="medium" tone="secondary" />
              </View>
            </Pressable>
          </View>
        )}

        {/* Basic details */}
        <Section title={t("orgStepBasicsTitle")} hint={t("orgStepBasicsDesc")}>
          <FieldLabel>{sentence(t("photoLogoLabel"))}</FieldLabel>
          <Pressable
            onPress={pickImage}
            accessibilityRole="button"
            accessibilityLabel={t("photoLogoLabel")}
            style={[styles.imagePicker, { borderColor: image ? d.border : d.teal + "66", borderStyle: image ? "solid" : "dashed", backgroundColor: d.canvasAlt }]}
          >
            {image ? (
              <>
                <Image source={{ uri: image }} style={styles.imagePreview} resizeMode="cover" />
                <View style={[styles.imageEdit, { backgroundColor: d.surface, borderColor: d.border }]}>
                  <Icon name="camera-outline" size={16} tone="primary" />
                </View>
              </>
            ) : (
              <View style={{ alignItems: "center" }}>
                <View style={[styles.photoIcon, { backgroundColor: d.tealTint }]}>
                  <Icon name="camera-outline" size="medium" tone="active" />
                </View>
                <Text style={{ ...textStyle("label", "regular"), color: d.text2, marginTop: 8 }}>{t("tapToAddPhoto").replace("📷 ", "")}</Text>
              </View>
            )}
          </Pressable>

          <View style={styles.gap}>
            <FormField
              label={t("organizationNameLabel")}
              value={name}
              onChangeText={(v) => {
                setName(v);
                clearErr("name");
              }}
              placeholder={t("orgNamePlaceholder")}
              error={errors.name}
            />
          </View>

          <FieldLabel>{sentence(t("orgTypeLabel2"))}</FieldLabel>
          <View style={[styles.chipWrap, { flexDirection: rowDir }]}>
            {orgTypeOptions[type].map((o) => {
              const active = orgType === o;
              return (
                <Pressable
                  key={o}
                  onPress={() => {
                    setOrgType(o);
                    clearErr("orgType");
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  style={[styles.chip, sideMargin(8), { borderColor: active ? d.teal : errors.orgType ? d.red : d.border, backgroundColor: active ? d.teal : d.surface }]}
                >
                  {active && <Icon name="checkmark" size={14} tone="white" style={sideMargin(4)} />}
                  <Text style={{ ...textStyle("label", "semibold"), color: active ? "#FFFFFF" : d.ink }}>{o}</Text>
                </Pressable>
              );
            })}
          </View>
          <FieldError message={errors.orgType} />

          <View style={[styles.gap, { marginTop: 16 }]}>
            <FormField
              label={t("categorySpecialtyLabel")}
              value={category}
              onChangeText={(v) => {
                setCategory(v);
                clearErr("category");
              }}
              placeholder={t("categoryPlaceholder")}
              error={errors.category}
            />
          </View>
        </Section>

        {/* Contact & location */}
        <Section title={t("orgStepContactTitle")} hint={t("orgStepContactDesc")}>
          {/* Use my location sits above the address fields; everything it fills stays editable. */}
          <FieldLabel>{t("orgLocationLabel")}</FieldLabel>
          <Text style={[styles.hint, { color: d.muted, textAlign: align }]}>{t("orgLocationHint")}</Text>
          {coords ? (
            <View style={[styles.locationOk, { flexDirection: rowDir, backgroundColor: d.okBg, borderColor: d.okBorder }]}>
              <Icon symbol="checkCircle" size="medium" color={d.okIcon} />
              <View style={[{ flex: 1 }, isRTL ? { marginRight: 10, marginLeft: 8 } : { marginLeft: 10, marginRight: 8 }]}>
                <Text style={{ ...textStyle("body", "semibold"), color: d.okText, textAlign: align }}>{t("orgLocationSet")}</Text>
                <Text style={{ ...textStyle("bodySmall", "regular", "mono"), color: d.okText, marginTop: 2, textAlign: align }}>
                  {coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)}
                </Text>
              </View>
              <SmallButton label={t("recaptureLocation")} variant="outline" ink onPress={useCurrentLocation} disabled={capturingLocation} />
            </View>
          ) : (
            <LargeButton
              label={capturingLocation ? t("capturingLocation") : t("useMyLocation")}
              variant="outline"
              height={48}
              disabled={capturingLocation}
              onPress={useCurrentLocation}
              icon={capturingLocation ? <ActivityIndicator size="small" color={d.ink} /> : <Icon symbol="locationOn" size="medium" tone="active" />}
            />
          )}
          {locNotice && (
            <View
              style={[
                styles.locationOk,
                { flexDirection: rowDir, marginTop: 10, backgroundColor: locNotice.kind === "ok" ? d.okBg : d.warnBg, borderColor: locNotice.kind === "ok" ? d.okBorder : d.warnBorder },
              ]}
              accessibilityLiveRegion="polite"
            >
              <Icon symbol={locNotice.kind === "ok" ? "checkCircle" : "info"} size="medium" color={locNotice.kind === "ok" ? d.okIcon : d.warnIcon} />
              <Text
                style={[
                  { flex: 1, ...textStyle("bodySmall"), color: locNotice.kind === "ok" ? d.okText : d.warnText, textAlign: align },
                  isRTL ? { marginRight: 10 } : { marginLeft: 10 },
                ]}
              >
                {locNotice.text}
              </Text>
            </View>
          )}
          <FieldError message={errors.location} />
          {legacyAddress && isEditing && (
            <Text style={[styles.hint, { color: d.muted, textAlign: align, marginTop: 10 }]}>{t("addressLegacyHint")}</Text>
          )}

          <View style={[styles.gap, { marginTop: 16 }]}>
            <FieldLabel>{t("provinceLabel")}</FieldLabel>
            <Dropdown compact searchable label={t("provinceLabel")} value={province || null} options={provinceList} placeholder={t("selectPlaceholder")} onSelect={pickProvince} />
            <FieldError message={errors.province} />
          </View>
          <View style={styles.gap}>
            <FieldLabel>{t("cityLabel")}</FieldLabel>
            <Dropdown
              compact
              searchable
              label={t("cityLabel")}
              value={city || null}
              options={province ? (locations[province] ?? []) : []}
              placeholder={province ? t("selectPlaceholder") : t("selectProvinceFirst")}
              disabled={!province}
              onSelect={(c) => {
                setCity(c);
                clearErr("city");
              }}
            />
            <FieldError message={errors.city} />
          </View>
          <View style={styles.gap}>
            <FormField
              label={t("fullAddressLabel")}
              value={fullAddress}
              onChangeText={(v) => {
                setFullAddress(v);
                clearErr("fullAddress");
              }}
              placeholder={t("fullAddressPlaceholder")}
              error={errors.fullAddress}
            />
          </View>
          <View style={styles.gap}>
            <FormField
              label={t("phoneNumberLabel")}
              value={phone}
              onChangeText={(v) => {
                setPhone(v);
                clearErr("phone");
              }}
              keyboardType="phone-pad"
              placeholder={t("phonePlaceholder")}
              error={errors.phone}
            />
          </View>
          <View style={styles.gap}>
            <FormField
              label={t("websiteOptionalLabel")}
              value={website}
              onChangeText={(v) => {
                setWebsite(v);
                clearErr("website");
              }}
              autoCapitalize="none"
              keyboardType="url"
              placeholder={t("websitePlaceholder")}
              error={errors.website}
            />
          </View>
        </Section>

        {/* Hours & availability */}
        <Section title={t("orgStepHoursTitle")} hint={t("orgStepHoursDesc")}>
          <View style={styles.gap}>
            <FormField label={t("timingLabel")} value={timing} onChangeText={setTiming} placeholder={t("timingPlaceholder")} />
          </View>

          <View style={[styles.toggleRow, { flexDirection: rowDir }]}>
            <Text style={[styles.toggleLabel, { color: d.ink, textAlign: align }, isRTL ? { marginLeft: 12 } : { marginRight: 12 }]}>{t("orgOpen24")}</Text>
            <Toggle
              value={open24h}
              onChange={(v) => {
                setOpen24h(v);
                clearErr("hours");
              }}
            />
          </View>

          {!open24h && (
            <View style={{ marginBottom: 16 }}>
              <View style={{ flexDirection: rowDir }}>
                <View style={[{ flex: 1 }, sideMargin(10)]}>
                  <FormField
                    label={t("serviceStartLabel")}
                    value={startTime}
                    onChangeText={(v) => {
                      setStartTime(v);
                      clearErr("hours");
                    }}
                    placeholder={t("clockPlaceholder")}
                    autoCapitalize="characters"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <FormField
                    label={t("serviceEndLabel")}
                    value={endTime}
                    onChangeText={(v) => {
                      setEndTime(v);
                      clearErr("hours");
                    }}
                    placeholder={t("clockPlaceholder")}
                    autoCapitalize="characters"
                  />
                </View>
              </View>
              <FieldError message={errors.hours} />
            </View>
          )}

          <FieldLabel>{sentence(t("operatingDaysLabel"))}</FieldLabel>
          <View style={[styles.daysRow, { flexDirection: rowDir }]}>
            {days.map((day) => {
              const on = selectedDays.includes(day);
              return (
                <Pressable
                  key={day}
                  onPress={() => toggleDay(day)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  style={[styles.dayChip, { borderColor: on ? d.buttonBottom : d.border, backgroundColor: on ? d.buttonBottom : d.surface }]}
                >
                  <Text numberOfLines={1} style={{ ...textStyle("bodySmall", "semibold"), color: on ? "#FFFFFF" : d.text2 }}>
                    {day}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Section>

        {/* Verification note */}
        <View style={[styles.note, { flexDirection: rowDir, backgroundColor: d.infoBg, borderColor: d.infoBorder }]}>
          <Icon symbol="shield" size="medium" color={d.infoIcon} />
          <Text style={[styles.noteText, { color: d.infoText, textAlign: align }, isRTL ? { marginRight: 10 } : { marginLeft: 10 }]}>
            {t("verificationNoteBody").replace("🛡️ ", "")}
          </Text>
        </View>

        {hasErrors && <Text style={[styles.formError, { color: d.red, textAlign: align }]}>{t("fixErrorsBelow")}</Text>}

        <LargeButton
          label={isEditing ? t("saveChanges") : t("submitForVerification")}
          disabled={submitting}
          onPress={submit}
          height={52}
          icon={
            submitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Icon symbol={isEditing ? "check" : "verified"} size="medium" tone="white" />
            )
          }
        />
        <LargeButton label={t("cancel")} variant="outline" height={52} disabled={submitting} onPress={goBack} style={{ marginTop: 12 }} />
      </KeyboardFormView>
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { ...textStyle("body"), marginBottom: 16 },
  hint: { ...textStyle("bodySmall"), marginBottom: 10 },
  fieldLabel: { ...textStyle("label", "semibold"), marginBottom: 6 },
  errorText: { ...textStyle("bodySmall"), marginTop: 4 },
  formError: { ...textStyle("label", "semibold"), marginBottom: 12 },
  gap: { marginBottom: 16 },
  rule: { height: 1, marginBottom: 16 },
  banner: { alignItems: "center", borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 16 },
  bannerText: { flex: 1, ...textStyle("label", "semibold") },
  typeRow: { gap: 10 },
  typeCard: { flex: 1, borderRadius: 14, paddingVertical: 16, paddingHorizontal: 10, alignItems: "center", minHeight: 104 },
  typeTile: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  typeLabel: { ...textStyle("label", "semibold"), textAlign: "center" },
  bankLink: { alignItems: "center", borderWidth: 1, borderRadius: 16, padding: 12 },
  typeCheck: { position: "absolute", top: 8 },
  chipWrap: { flexWrap: "wrap" },
  chip: { flexDirection: "row", alignItems: "center", minHeight: 40, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, borderWidth: 1, marginBottom: 8 },
  daysRow: { marginHorizontal: -2 },
  dayChip: { flex: 1, height: 40, marginHorizontal: 2, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  imagePicker: { height: 132, borderRadius: 16, borderWidth: 1.5, alignItems: "center", justifyContent: "center", marginBottom: 16, overflow: "hidden" },
  imagePreview: { width: "100%", height: "100%" },
  imageEdit: { position: "absolute", right: 10, bottom: 10, width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  photoIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  locationOk: { alignItems: "center", borderWidth: 1, borderRadius: 16, padding: 12 },
  toggleRow: { alignItems: "center", justifyContent: "space-between", marginBottom: 16 },
  toggleLabel: { flex: 1, ...textStyle("body", "semibold") },
  note: { alignItems: "flex-start", borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 20 },
  noteText: { flex: 1, ...textStyle("bodySmall") },
});

// Authenticated-only route: signed-out visitors are redirected, never shown it.
export default function RegisterOrganization() {
  return (
    <RequireAuth redirectTo="/login">
      <RegisterOrganizationScreen />
    </RequireAuth>
  );
}
