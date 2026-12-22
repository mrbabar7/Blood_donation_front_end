import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import * as WebBrowser from "expo-web-browser";
import RequireAuth from "../../../src/components/RequireAuth";
import {
  Card,
  DetailHeader,
  FormField,
  LargeButton,
  SectionLabel,
  SmallButton,
  Toggle,
} from "../../../src/components/DesignKit";
import Dropdown from "../../../src/components/Dropdown";
import Icon from "../../../src/components/Icon";
import ScreenLoader from "../../../src/components/ScreenLoader";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useAlert } from "../../../src/context/AlertContext";
import { pakistanLocations } from "../../../src/data/pakistanLocations";
import { useOrgText, OrgTextKey } from "../../../src/i18n/organizationTranslations";
import {
  organizationsApi,
  OrganizationApplication,
  LegacyListing,
  OrganizationConfig,
  PickedFile,
  SectionName,
} from "../../../src/api/organizations";
import {
  DAYS,
  Day,
  DOCUMENT_ORDER,
  DocumentKind,
  WizardStep,
  correctionLabelKey,
  correctionSteps,
  displayDateToIso,
  documentOpen,
  documentRequired,
  errorCode,
  errorMessage,
  fieldErrors,
  fileProblem,
  firstIncompleteStep,
  formatBytes,
  formatClock,
  formatCnicInput,
  formFieldOpen,
  isEditableStatus,
  isoToDisplayDate,
  mimeFromName,
  missingByStep,
  parseClock,
  stepForSection,
} from "../../../src/organizations/wizard";

const STEP_TITLE: Record<WizardStep, OrgTextKey> = {
  organization: "stepOrganization",
  branch: "stepBranch",
  representative: "stepRepresentative",
  documents: "stepDocuments",
  review: "stepReview",
};

// The section each step saves. The documents step saves the licence details; the
// files themselves upload one by one as they are picked.
const STEP_SECTION: Partial<Record<WizardStep, SectionName>> = {
  organization: "organization",
  branch: "branch",
  representative: "representative",
  documents: "licence",
};

const DOC_TEXT: Record<DocumentKind, { title: OrgTextKey; hint: OrgTextKey }> = {
  licence: { title: "docLicence", hint: "docLicenceHint" },
  legal_registration: { title: "docLegalRegistration", hint: "docLegalRegistrationHint" },
  cnic_front: { title: "docCnicFront", hint: "docCnicFrontHint" },
  cnic_back: { title: "docCnicBack", hint: "docCnicBackHint" },
  authorization_letter: { title: "docAuthorization", hint: "docAuthorizationHint" },
};

const DAY_TEXT: Record<Day, OrgTextKey> = {
  Mon: "dayMon",
  Tue: "dayTue",
  Wed: "dayWed",
  Thu: "dayThu",
  Fri: "dayFri",
  Sat: "daySat",
  Sun: "daySun",
};

type Form = {
  legalName: string;
  tradingName: string;
  legalForm: string;
  registrationNumber: string;
  registrationAuthority: string;
  branchName: string;
  phone: string;
  province: string;
  city: string;
  fullAddress: string;
  location: { latitude: number; longitude: number } | null;
  open24h: boolean;
  opensAt: string;
  closesAt: string;
  operatingDays: Day[];
  fullName: string;
  designation: string;
  cnic: string;
  isOwner: boolean | null;
  licenceNumber: string;
  issueDate: string;
  expiryDate: string;
};

function formFrom(app: OrganizationApplication): Form {
  const o = app.organization ?? {};
  const b = app.branch ?? {};
  const r = app.representative ?? {};
  const l = app.licence ?? {};
  return {
    legalName: o.legalName ?? "",
    tradingName: o.tradingName ?? "",
    legalForm: o.legalForm ?? "",
    registrationNumber: o.registrationNumber ?? "",
    registrationAuthority: o.registrationAuthority ?? "",
    branchName: b.name ?? "",
    phone: b.phone ?? "",
    province: b.province ?? "",
    city: b.city ?? "",
    fullAddress: b.fullAddress ?? "",
    location: b.location ?? null,
    open24h: b.open24h === true,
    opensAt: formatClock(b.openMinutes),
    closesAt: formatClock(b.closeMinutes),
    operatingDays: (b.operatingDays ?? []) as Day[],
    fullName: r.fullName ?? "",
    designation: r.designation ?? "",
    cnic: r.cnic ?? "",
    isOwner: typeof r.isOwner === "boolean" ? r.isOwner : null,
    licenceNumber: l.number ?? "",
    issueDate: isoToDisplayDate(l.issueDate),
    expiryDate: isoToDisplayDate(l.expiryDate),
  };
}

// Server field names → this form's field names, for showing errors under inputs.
const SERVER_FIELD: Record<SectionName, Record<string, keyof Form>> = {
  organization: {},
  branch: { name: "branchName", openMinutes: "opensAt", closeMinutes: "closesAt", hours: "opensAt" },
  representative: {},
  licence: { number: "licenceNumber" },
};

function ApplicationWizard() {
  const d = useDesign();
  const { t, isRTL } = useOrgText();
  const router = useRouter();
  const alert = useAlert();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [app, setApp] = useState<OrganizationApplication | null>(null);
  const [config, setConfig] = useState<OrganizationConfig | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [dirty, setDirty] = useState(false);
  const [step, setStep] = useState<WizardStep>("organization");
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [uploading, setUploading] = useState<Partial<Record<DocumentKind, boolean>>>({});
  const [failedUploads, setFailedUploads] = useState<
    Partial<Record<DocumentKind, { file: PickedFile; message: string }>>
  >({});
  const [declared, setDeclared] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  const adopt = useCallback((next: OrganizationApplication, resetForm: boolean) => {
    setApp(next);
    if (resetForm) {
      setForm(formFrom(next));
      setDirty(false);
    }
  }, []);

  const goStatus = useCallback(
    () => router.replace({ pathname: "/organization/application/[id]", params: { id: String(id) } }),
    [router, id],
  );

  const load = useCallback(async () => {
    try {
      const [a, c] = await Promise.all([
        organizationsApi.get(String(id)),
        organizationsApi.config().catch(() => null),
      ]);
      if (!isEditableStatus(a.status)) {
        goStatus();
        return;
      }
      adopt(a, true);
      setConfig(c);
      // While corrections are requested, start on the first step with something to change.
      const first = firstIncompleteStep(a.missing);
      const allowed = correctionSteps(a.editableItems);
      setStep(allowed.includes(first) ? first : allowed[0]);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, [id, adopt, goStatus]);

  useEffect(() => {
    load();
  }, [load]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => (f ? { ...f, [key]: value } : f));
    setDirty(true);
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
  };

  const legalForms = config?.legalForms ?? [];
  const legalForm = legalForms.find((f) => f.key === form?.legalForm);
  const provinces = (config?.provinces ?? [{ name: "Punjab", enabled: true }])
    .filter((p) => p.enabled)
    .map((p) => p.name);
  const authority = app?.licence?.authority ?? null;
  const missing = useMemo(() => missingByStep(app?.missing), [app?.missing]);
  // In a draft every step is open; while corrections are requested only the steps
  // with something sent back (and the review step) are shown.
  const correcting = app?.status === "changes_requested";
  const editableItems = app?.editableItems ?? null;
  const steps = useMemo(() => correctionSteps(app?.editableItems), [app?.editableItems]);
  const stepIndex = Math.max(steps.indexOf(step), 0);
  const fieldOpen = (field: keyof Form) => formFieldOpen(editableItems, field);

  // Builds the payload for the current step, or the local errors that stop it.
  const payloadFor = (s: WizardStep, f: Form): { data?: object; local: Partial<Record<keyof Form, string>> } => {
    const local: Partial<Record<keyof Form, string>> = {};
    if (s === "organization")
      return {
        local,
        data: {
          legalName: f.legalName,
          tradingName: f.tradingName,
          legalForm: f.legalForm,
          registrationNumber: f.registrationNumber,
          registrationAuthority: f.registrationAuthority,
        },
      };
    if (s === "branch") {
      const open = f.opensAt.trim() ? parseClock(f.opensAt) : null;
      const close = f.closesAt.trim() ? parseClock(f.closesAt) : null;
      if (!f.open24h && f.opensAt.trim() && open === null) local.opensAt = t("invalidTime");
      if (!f.open24h && f.closesAt.trim() && close === null) local.closesAt = t("invalidTime");
      return {
        local,
        data: {
          name: f.branchName,
          phone: f.phone,
          province: f.province,
          city: f.city,
          fullAddress: f.fullAddress,
          location: f.location,
          open24h: f.open24h,
          openMinutes: f.open24h ? null : open,
          closeMinutes: f.open24h ? null : close,
          operatingDays: f.operatingDays,
        },
      };
    }
    if (s === "representative")
      return {
        local,
        data: {
          fullName: f.fullName,
          designation: f.designation,
          cnic: f.cnic,
          isOwner: f.isOwner,
        },
      };
    if (s === "documents") {
      const issue = displayDateToIso(f.issueDate);
      const expiry = displayDateToIso(f.expiryDate);
      if (issue === null) local.issueDate = t("invalidDate");
      if (expiry === null) local.expiryDate = t("invalidDate");
      return {
        local,
        data: { number: f.licenceNumber, issueDate: issue ?? "", expiryDate: expiry ?? "" },
      };
    }
    return { local };
  };

  /** Saves the current step. Resolves true when it is safe to move on. */
  const saveStep = async (): Promise<boolean> => {
    const section = STEP_SECTION[step];
    if (!section || !form || !app) return true;
    const { data, local } = payloadFor(step, form);
    if (Object.keys(local).length) {
      setErrors(local);
      return false;
    }
    if (!dirty) return true;
    setSaving(true);
    try {
      const next = await organizationsApi.saveSection(app.id, section, data!, app.revision);
      adopt(next, true);
      setErrors({});
      return true;
    } catch (err) {
      const code = errorCode(err);
      if (code === "STALE") {
        alert(t("staleTitle"), t("staleBody"));
        await load();
        return false;
      }
      if (code === "NOT_EDITABLE") {
        goStatus();
        return false;
      }
      const fe = fieldErrors(err);
      if (Object.keys(fe).length) {
        const mapped: Partial<Record<keyof Form, string>> = {};
        for (const [k, msg] of Object.entries(fe)) {
          const key = (SERVER_FIELD[section][k] ?? k) as keyof Form;
          mapped[key] = String(msg);
        }
        setErrors(mapped);
        alert(t("couldntSave"), t("fixHighlighted"));
      } else {
        alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
      }
      return false;
    } finally {
      setSaving(false);
    }
  };

  const goTo = async (target: WizardStep) => {
    if (target === step) return;
    if (await saveStep()) {
      setErrors({});
      setStep(target);
    }
  };

  const next = () => goTo(steps[Math.min(stepIndex + 1, steps.length - 1)]);
  const back = () => goTo(steps[Math.max(stepIndex - 1, 0)]);

  const saveAndExit = async () => {
    if (await saveStep()) {
      if (router.canGoBack()) router.back();
      else router.replace("/organization");
    }
  };

  // ---- map pin ----------------------------------------------------------------

  const pinFromCurrentLocation = async () => {
    if (locating) return;
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") {
        alert(t("mapPin"), t("locationDenied"));
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      set("location", {
        latitude: Number(pos.coords.latitude.toFixed(6)),
        longitude: Number(pos.coords.longitude.toFixed(6)),
      });
    } catch {
      alert(t("mapPin"), t("locationFailed"));
    } finally {
      setLocating(false);
    }
  };

  // ---- documents --------------------------------------------------------------

  const upload = async (kind: DocumentKind, file: PickedFile) => {
    if (!app) return;
    setUploading((u) => ({ ...u, [kind]: true }));
    setFailedUploads((f) => ({ ...f, [kind]: undefined }));
    try {
      // Unsaved licence details are saved first, so the upload's answer can't overwrite them.
      if (step === "documents" && dirty && !(await saveStep())) return;
      adopt(await organizationsApi.uploadDocument(app.id, kind, file), false);
    } catch (err) {
      setFailedUploads((f) => ({
        ...f,
        [kind]: { file, message: errorMessage(err, t("uploadFailed")) },
      }));
    } finally {
      setUploading((u) => ({ ...u, [kind]: false }));
    }
  };

  const checkAndUpload = (kind: DocumentKind, file: PickedFile & { size?: number | null }) => {
    const problem = fileProblem(file);
    if (problem) {
      alert(t(DOC_TEXT[kind].title), t(problem));
      return;
    }
    upload(kind, { uri: file.uri, name: file.name, mimeType: file.mimeType });
  };

  const chooseFile = async (kind: DocumentKind) => {
    const res = await DocumentPicker.getDocumentAsync({
      type: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (res.canceled || !res.assets?.length) return;
    const a = res.assets[0];
    checkAndUpload(kind, {
      uri: a.uri,
      name: a.name || `${kind}.pdf`,
      mimeType: a.mimeType || mimeFromName(a.name) || "",
      size: a.size,
    });
  };

  const takePhoto = async (kind: DocumentKind) => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      alert(t(DOC_TEXT[kind].title), t("cameraDenied"));
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (res.canceled || !res.assets?.length) return;
    const a = res.assets[0];
    const name = a.fileName || `${kind}.jpg`;
    checkAndUpload(kind, {
      uri: a.uri,
      name,
      mimeType: a.mimeType || mimeFromName(name) || "image/jpeg",
      size: a.fileSize,
    });
  };

  const viewDocument = async (documentId: string) => {
    if (!app) return;
    try {
      const link = await organizationsApi.documentLink(app.id, documentId);
      await WebBrowser.openBrowserAsync(link.url);
    } catch (err) {
      alert(t("couldntOpenDocument"), errorMessage(err, t("tryAgain")));
    }
  };

  const removeDocument = (documentId: string) => {
    if (!app) return;
    alert(t("removeDocTitle"), t("removeDocBody"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("remove"),
        style: "destructive",
        onPress: async () => {
          try {
            adopt(await organizationsApi.removeDocument(app.id, documentId), false);
          } catch (err) {
            alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
          }
        },
      },
    ]);
  };

  // ---- submit -----------------------------------------------------------------

  const submit = async () => {
    if (!app || submitting) return;
    setSubmitting(true);
    try {
      await organizationsApi.submit(app.id, app.revision);
      goStatus();
    } catch (err) {
      const code = errorCode(err);
      alert(t("couldntSubmit"), errorMessage(err, t("tryAgain")));
      if (code === "STALE" || code === "INCOMPLETE" || code === "INVALID" || code?.startsWith("DUPLICATE")) await load();
      if (code === "NOT_EDITABLE") goStatus();
    } finally {
      setSubmitting(false);
    }
  };

  if (loadFailed)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("applicationTitle")} onBack={() => router.back()} />
        <Card style={{ margin: 20, padding: 18 }}>
          <Text style={[styles.h, { color: d.ink, textAlign: align }]}>{t("couldntLoadApplications")}</Text>
          <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12 }} />
        </Card>
      </View>
    );
  if (!app || !form) return <ScreenLoader />;

  const err = (k: keyof Form) => errors[k];
  const cities = pakistanLocations[form.province] ?? [];

  // ---- step bodies ------------------------------------------------------------

  const organizationStep = (
    <>
      <Lock open={fieldOpen("legalName")}>
      <FormField
        label={t("legalName")}
        placeholder={t("legalNameHint")}
        value={form.legalName}
        onChangeText={(v) => set("legalName", v)}
        error={err("legalName")}
        maxLength={150}
      />
      </Lock>
      <Gap />
      <Lock open={fieldOpen("tradingName")}>
      <FormField
        label={`${t("tradingName")} (${t("optional")})`}
        placeholder={t("tradingNameHint")}
        value={form.tradingName}
        onChangeText={(v) => set("tradingName", v)}
        error={err("tradingName")}
        maxLength={150}
      />
      </Lock>
      <Gap />
      <Lock open={fieldOpen("legalForm")}>
      <Dropdown
        label={t("legalForm")}
        placeholder={t("chooseLegalForm")}
        value={legalForm?.label ?? null}
        options={legalForms.map((f) => f.label)}
        onSelect={(label) => set("legalForm", legalForms.find((f) => f.label === label)?.key ?? "")}
      />
      </Lock>
      <FieldError text={err("legalForm")} />
      {legalForm && !legalForm.registrationRequired ? (
        <Note text={t("governmentNoRegistration")} />
      ) : (
        <>
          <Gap />
          <Lock open={fieldOpen("registrationNumber")}>
          <FormField
            label={t("registrationNumber")}
            value={form.registrationNumber}
            onChangeText={(v) => set("registrationNumber", v)}
            error={err("registrationNumber")}
            autoCapitalize="characters"
            maxLength={60}
          />
          </Lock>
          <Gap />
          <Lock open={fieldOpen("registrationAuthority")}>
          <FormField
            label={t("registrationAuthority")}
            placeholder={t("registrationAuthorityHint")}
            value={form.registrationAuthority}
            onChangeText={(v) => set("registrationAuthority", v)}
            error={err("registrationAuthority")}
            maxLength={120}
          />
          </Lock>
        </>
      )}
    </>
  );

  const branchStep = (
    <>
      <Lock open={fieldOpen("branchName")}>
      <FormField
        label={t("branchName")}
        value={form.branchName}
        onChangeText={(v) => set("branchName", v)}
        error={err("branchName")}
        maxLength={120}
      />
      </Lock>
      <Gap />
      <Lock open={fieldOpen("phone")}>
      <FormField
        label={t("branchPhone")}
        value={form.phone}
        onChangeText={(v) => set("phone", v)}
        error={err("phone")}
        keyboardType="phone-pad"
        maxLength={20}
      />
      </Lock>
      <Gap />
      <Lock open={fieldOpen("province")}>
      <Dropdown
        label={t("province")}
        value={form.province || null}
        options={provinces}
        onSelect={(v) => {
          set("province", v);
          if (v !== form.province) set("city", "");
        }}
      />
      </Lock>
      <FieldError text={err("province")} />
      <Note text={t("punjabOnlyNote")} />
      <Gap />
      <Lock open={fieldOpen("city")}>
      <Dropdown
        label={t("city")}
        placeholder={t("chooseCity")}
        value={form.city || null}
        options={cities}
        onSelect={(v) => set("city", v)}
        disabled={!form.province}
        searchable
      />
      </Lock>
      <FieldError text={err("city")} />
      <Gap />
      <Lock open={fieldOpen("fullAddress")}>
      <FormField
        label={t("address")}
        value={form.fullAddress}
        onChangeText={(v) => set("fullAddress", v)}
        error={err("fullAddress")}
        maxLength={300}
      />
      </Lock>
      <Gap />
      <Lock open={fieldOpen("location")}>
      <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("mapPin")}</Text>
      <Text style={[styles.hint, { color: d.text2, textAlign: align }]}>{t("pinHint")}</Text>
      {form.location && (
        <View style={[styles.pinRow, { flexDirection: rowDir }]}>
          <Icon symbol="locationOn" size={18} tone="active" />
          <Text style={[styles.hint, { color: d.ink, marginTop: 0 }, isRTL ? { marginRight: 6 } : { marginLeft: 6 }]}>
            {t("pinSetTemplate", { lat: form.location.latitude, lng: form.location.longitude })}
          </Text>
        </View>
      )}
      <SmallButton
        label={t("useCurrentLocation")}
        icon="locationOn"
        onPress={pinFromCurrentLocation}
        loading={locating}
        style={{ marginTop: 10, alignSelf: isRTL ? "flex-end" : "flex-start" }}
      />
      </Lock>
      <FieldError text={err("location")} />
      <Gap />
      <Lock open={fieldOpen("open24h")}>
      <View style={[styles.toggleRow, { flexDirection: rowDir }]}>
        <Text style={[styles.label, { color: d.ink, flex: 1, textAlign: align }]}>{t("open24h")}</Text>
        <Toggle value={form.open24h} onChange={(v) => set("open24h", v)} />
      </View>
      {!form.open24h && (
        <View style={[{ flexDirection: rowDir, gap: 12, marginTop: 12 }]}>
          <View style={{ flex: 1 }}>
            <FormField
              label={t("opensAt")}
              placeholder="09:00"
              value={form.opensAt}
              onChangeText={(v) => set("opensAt", v)}
              error={err("opensAt")}
              keyboardType="numbers-and-punctuation"
              maxLength={5}
            />
          </View>
          <View style={{ flex: 1 }}>
            <FormField
              label={t("closesAt")}
              placeholder="21:00"
              value={form.closesAt}
              onChangeText={(v) => set("closesAt", v)}
              error={err("closesAt")}
              keyboardType="numbers-and-punctuation"
              maxLength={5}
            />
          </View>
        </View>
      )}
      {!form.open24h && <Text style={[styles.hint, { color: d.muted, textAlign: align }]}>{t("timeHint")}</Text>}
      </Lock>
      <Gap />
      <Lock open={fieldOpen("operatingDays")}>
      <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("openingDays")}</Text>
      <View style={[styles.days, { flexDirection: rowDir }]}>
        {DAYS.map((day) => {
          const on = form.operatingDays.includes(day);
          return (
            <Pressable
              key={day}
              onPress={() =>
                set(
                  "operatingDays",
                  on ? form.operatingDays.filter((x) => x !== day) : DAYS.filter((x) => x === day || form.operatingDays.includes(x)),
                )
              }
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              style={[
                styles.day,
                { borderColor: on ? d.teal : d.border, backgroundColor: on ? d.tealTint : d.surface },
              ]}
            >
              <Text style={[styles.dayText, { color: on ? d.teal : d.text2 }]}>{t(DAY_TEXT[day])}</Text>
            </Pressable>
          );
        })}
      </View>
      </Lock>
      <FieldError text={err("operatingDays")} />
    </>
  );

  const representativeStep = (
    <>
      <Lock open={fieldOpen("fullName")}>
      <FormField
        label={t("fullName")}
        value={form.fullName}
        onChangeText={(v) => set("fullName", v)}
        error={err("fullName")}
        maxLength={100}
      />
      </Lock>
      <Gap />
      <Lock open={fieldOpen("designation")}>
      <FormField
        label={t("designation")}
        placeholder={t("designationHint")}
        value={form.designation}
        onChangeText={(v) => set("designation", v)}
        error={err("designation")}
        maxLength={80}
      />
      </Lock>
      <Gap />
      <Lock open={fieldOpen("cnic")}>
      <FormField
        label={t("cnic")}
        placeholder="35202-1234567-1"
        value={form.cnic}
        onChangeText={(v) => set("cnic", formatCnicInput(v))}
        error={err("cnic")}
        keyboardType="number-pad"
        maxLength={15}
      />
      </Lock>
      <Gap />
      <Lock open={fieldOpen("isOwner")}>
      <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("areYouOwner")}</Text>
      <View style={[{ flexDirection: rowDir, gap: 10, marginTop: 8 }]}>
        <SmallButton
          label={t("yes")}
          variant={form.isOwner === true ? "primary" : "outline"}
          onPress={() => set("isOwner", true)}
          flex
        />
        <SmallButton
          label={t("no")}
          variant={form.isOwner === false ? "primary" : "outline"}
          onPress={() => set("isOwner", false)}
          flex
        />
      </View>
      </Lock>
      <FieldError text={err("isOwner")} />
      {form.isOwner === false && <Note text={t("authorizationNeeded")} />}
    </>
  );

  const documentCard = (kind: DocumentKind) => {
    const doc = app.documents.find((x) => x.kind === kind);
    const busy = !!uploading[kind];
    const failed = failedUploads[kind];
    const missingHere = (missing.documents ?? []).some((m) => m.section === "documents" && m.field === kind);
    const canChange = documentOpen(editableItems, kind);
    return (
      <Card key={kind} tone={missingHere && !doc ? "danger" : "default"} style={styles.docCard}>
        <View style={[{ flexDirection: rowDir, alignItems: "center" }]}>
          <Icon
            symbol={doc ? "checkCircle" : failed ? "error" : "download"}
            size="medium"
            color={doc ? d.okIcon : failed ? d.red : d.muted}
          />
          <View style={[{ flex: 1 }, isRTL ? { marginRight: 10 } : { marginLeft: 10 }]}>
            <Text style={[styles.docTitle, { color: d.ink, textAlign: align }]}>{t(DOC_TEXT[kind].title)}</Text>
            <Text style={[styles.hint, { color: d.text2, textAlign: align, marginTop: 2 }]}>
              {busy
                ? t("uploading")
                : failed
                  ? failed.message
                  : doc
                    ? `${doc.originalName || t(DOC_TEXT[kind].title)} · ${formatBytes(doc.bytes)}`
                    : t(DOC_TEXT[kind].hint)}
            </Text>
          </View>
          {busy && <ActivityIndicator color={d.teal} />}
        </View>
        {!busy && (
          <View style={[styles.docActions, { flexDirection: rowDir }]}>
            {doc ? (
              <>
                <SmallButton label={t("viewLabel")} icon="visibility" onPress={() => viewDocument(doc.id)} height={34} />
                {canChange && (
                  <SmallButton
                    label={t("replace")}
                    variant={correcting ? "primary" : undefined}
                    onPress={() => chooseFile(kind)}
                    height={34}
                  />
                )}
                {canChange && !correcting && (
                  <SmallButton label={t("remove")} variant="dangerOutline" onPress={() => removeDocument(doc.id)} height={34} />
                )}
              </>
            ) : failed ? (
              <SmallButton label={t("tryAgain")} variant="primary" onPress={() => upload(kind, failed.file)} height={34} />
            ) : (
              <>
                <SmallButton label={t("chooseFile")} variant="primary" onPress={() => chooseFile(kind)} height={34} />
                <SmallButton label={t("takePhoto")} onPress={() => takePhoto(kind)} height={34} />
              </>
            )}
          </View>
        )}
      </Card>
    );
  };

  const documentsStep = (
    <>
      <SectionLabel>{t("licenceSection")}</SectionLabel>
      <Card style={[styles.authority, { marginTop: 10 }]}>
        <Text style={[styles.hint, { color: d.text2, textAlign: align, marginTop: 0 }]}>{t("issuedBy")}</Text>
        <Text style={[styles.docTitle, { color: d.ink, textAlign: align }]}>
          {authority ? `${authority.name} (${authority.code})` : t("chooseProvinceFirst")}
        </Text>
      </Card>
      <Lock open={fieldOpen("licenceNumber")}>
      <FormField
        label={t("licenceNumber")}
        value={form.licenceNumber}
        onChangeText={(v) => set("licenceNumber", v)}
        error={err("licenceNumber")}
        autoCapitalize="characters"
        maxLength={40}
      />
      </Lock>
      <Gap />
      <View style={[{ flexDirection: rowDir, gap: 12 }]}>
        <Lock open={fieldOpen("issueDate")} style={{ flex: 1 }}>
          <FormField
            label={t("issueDate")}
            placeholder={t("dateHint")}
            value={form.issueDate}
            onChangeText={(v) => set("issueDate", v)}
            error={err("issueDate")}
            keyboardType="numbers-and-punctuation"
            maxLength={10}
          />
        </Lock>
        <Lock open={fieldOpen("expiryDate")} style={{ flex: 1 }}>
          <FormField
            label={t("expiryDate")}
            placeholder={t("dateHint")}
            value={form.expiryDate}
            onChangeText={(v) => set("expiryDate", v)}
            error={err("expiryDate")}
            keyboardType="numbers-and-punctuation"
            maxLength={10}
          />
        </Lock>
      </View>
      <FieldError text={err("authorityCode" as keyof Form)} />
      <SectionLabel style={{ marginTop: 24 }}>{t("documentsSection")}</SectionLabel>
      <View style={[styles.privacy, { flexDirection: rowDir, backgroundColor: d.surface, borderColor: d.borderSoft }]}>
        <Icon symbol="lock" size="small" color={d.indigo} />
        <Text style={[styles.hint, { color: d.text2, flex: 1, marginTop: 0, textAlign: align }, isRTL ? { marginRight: 8 } : { marginLeft: 8 }]}>
          {t("documentsPrivate")} {t("fileRules")}.
        </Text>
      </View>
      {DOCUMENT_ORDER.filter((k) => documentRequired(k, app.representative?.isOwner)).map(documentCard)}
    </>
  );

  const line = (labelKey: OrgTextKey, value?: string | null) => (
    <View style={[styles.reviewLine, { flexDirection: rowDir }]}>
      <Text style={[styles.reviewLabel, { color: d.text2, textAlign: align }]}>{t(labelKey)}</Text>
      <Text style={[styles.reviewValue, { color: value ? d.ink : d.muted, textAlign: isRTL ? "left" : "right" }]}>
        {value || t("notProvided")}
      </Text>
    </View>
  );

  const reviewBlock = (s: WizardStep, children: React.ReactNode) => (
    <Card key={s} style={styles.reviewCard}>
      <View style={[{ flexDirection: rowDir, alignItems: "center", marginBottom: 6 }]}>
        <Text style={[styles.docTitle, { color: d.ink, flex: 1, textAlign: align }]}>{t(STEP_TITLE[s])}</Text>
        {steps.includes(s) && (
          <SmallButton label={t("edit")} icon="editPencil" onPress={() => goTo(s)} height={32} />
        )}
      </View>
      {children}
    </Card>
  );

  const b = app.branch ?? {};
  const hours = b.open24h
    ? t("hours24")
    : b.openMinutes != null && b.closeMinutes != null
      ? `${formatClock(b.openMinutes)} to ${formatClock(b.closeMinutes)}`
      : "";
  const allMissing = app.missing ?? [];

  const reviewStep = (
    <>
      <Card tone={allMissing.length ? "danger" : "default"} style={styles.reviewCard}>
        <Text style={[styles.docTitle, { color: d.ink, textAlign: align }]}>
          {allMissing.length ? t("stillNeeded") : t("allComplete")}
        </Text>
        {allMissing.map((m) => (
          <View key={`${m.section}.${m.field}`} style={[styles.missingRow, { flexDirection: rowDir }]}>
            <Icon symbol="priorityHigh" size={16} color={d.red} />
            <Text style={[styles.hint, { color: d.ink, flex: 1, marginTop: 0, textAlign: align }, isRTL ? { marginRight: 6 } : { marginLeft: 6 }]}>
              {m.message}
            </Text>
            <Pressable onPress={() => goTo(stepForSection(m.section))} accessibilityRole="button" hitSlop={8}>
              <Text style={[styles.fix, { color: d.teal }]}>{t("fix")}</Text>
            </Pressable>
          </View>
        ))}
      </Card>
      {reviewBlock(
        "organization",
        <>
          {line("legalName", app.organization.legalName)}
          {line("tradingName", app.organization.tradingName)}
          {line("legalForm", legalForms.find((f) => f.key === app.organization.legalForm)?.label)}
          {line("registrationNumber", app.organization.registrationNumber)}
          {line("registrationAuthority", app.organization.registrationAuthority)}
        </>,
      )}
      {reviewBlock(
        "branch",
        <>
          {line("branchName", b.name)}
          {line("branchPhone", b.phone)}
          {line("address", [b.fullAddress, b.city, b.province].filter(Boolean).join(", "))}
          {line("mapPin", b.location ? `${b.location.latitude}, ${b.location.longitude}` : "")}
          {line("openingDays", (b.operatingDays ?? []).map((x) => t(DAY_TEXT[x as Day])).join(", "))}
          {line("opensAt", hours)}
        </>,
      )}
      {reviewBlock(
        "representative",
        <>
          {line("fullName", app.representative.fullName)}
          {line("designation", app.representative.designation)}
          {line("cnic", app.representative.cnic)}
          {line(
            "areYouOwner",
            app.representative.isOwner === true ? t("ownerYes") : app.representative.isOwner === false ? t("ownerNo") : "",
          )}
        </>,
      )}
      {reviewBlock(
        "documents",
        <>
          {line("issuedBy", authority ? authority.code : "")}
          {line("licenceNumber", app.licence.number)}
          {line("issueDate", isoToDisplayDate(app.licence.issueDate))}
          {line("expiryDate", isoToDisplayDate(app.licence.expiryDate))}
          {DOCUMENT_ORDER.filter((k) => documentRequired(k, app.representative?.isOwner)).map((k) => (
            <React.Fragment key={k}>
              {line(DOC_TEXT[k].title, app.documents.some((x) => x.kind === k) ? "✓" : "")}
            </React.Fragment>
          ))}
        </>,
      )}
      {app.status === "draft" && <LegacyListingPicker app={app} onChange={(next) => adopt(next, false)} />}
      <Pressable
        onPress={() => setDeclared((v) => !v)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: declared }}
        style={[styles.declaration, { flexDirection: rowDir, borderColor: declared ? d.teal : d.border, backgroundColor: d.surface }]}
      >
        <Icon symbol={declared ? "checkCircle" : "taskAlt"} size="medium" color={declared ? d.teal : d.muted} />
        <Text style={[styles.hint, { color: d.ink, flex: 1, marginTop: 0, textAlign: align }, isRTL ? { marginRight: 10 } : { marginLeft: 10 }]}>
          {t("declaration")}
        </Text>
      </Pressable>
      <LargeButton
        label={submitting ? t("submitting") : correcting ? t("sendCorrections") : t("submitApplication")}
        onPress={submit}
        loading={submitting}
        disabled={!declared || !app.canSubmit || submitting}
        style={{ marginTop: 16 }}
      />
    </>
  );

  const body: Record<WizardStep, React.ReactNode> = {
    organization: organizationStep,
    branch: branchStep,
    representative: representativeStep,
    documents: documentsStep,
    review: reviewStep,
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader
        title={t(STEP_TITLE[step])}
        subtitle={t("stepOfTemplate", { n: stepIndex + 1, total: steps.length })}
        onBack={saveAndExit}
        right={
          <Pressable onPress={saveAndExit} disabled={saving} accessibilityRole="button" hitSlop={8}>
            <Text style={[styles.fix, { color: d.teal }]}>{saving ? t("saving") : t("saveAndExit")}</Text>
          </Pressable>
        }
      />
      <View style={[styles.progressTrack, { backgroundColor: d.divider }]}>
        <View
          style={[
            styles.progressFill,
            { backgroundColor: d.teal, width: `${((stepIndex + 1) / steps.length) * 100}%` },
            isRTL ? { alignSelf: "flex-end" } : null,
          ]}
        />
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {correcting && <CorrectionsBanner app={app} step={step} />}
          {step !== "review" && (missing[step]?.length ?? 0) > 0 && (
            <Text style={[styles.hint, { color: d.text2, textAlign: align, marginTop: 0, marginBottom: 12 }]}>
              {t("stillNeeded")}: {missing[step]!.map((m) => m.message).join(", ")}
            </Text>
          )}
          {body[step]}
        </ScrollView>
        {step !== "review" && (
          <View
            style={[
              styles.footer,
              { flexDirection: rowDir, borderTopColor: d.divider, backgroundColor: d.surface, paddingBottom: Math.max(insets.bottom, 12) + 8 },
            ]}
          >
            {stepIndex > 0 && <SmallButton label={t("backLabel")} onPress={back} disabled={saving} height={48} />}
            <LargeButton
              label={saving ? t("saving") : t("saveAndContinue")}
              onPress={next}
              loading={saving}
              disabled={saving}
              style={{ flex: 1 }}
            />
          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

/** Dims and blocks a field that can't change while corrections are requested. */
/**
 * Lets the applicant say which of their listings from the old form this application
 * replaces, so its history carries over once approved. Shows nothing when they have none.
 */
function LegacyListingPicker({ app, onChange }: { app: OrganizationApplication; onChange: (next: OrganizationApplication) => void }) {
  const d = useDesign();
  const { t, isRTL } = useOrgText();
  const alert = useAlert();
  const [list, setList] = useState<LegacyListing[] | null>(null);
  const [busy, setBusy] = useState("");
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  useEffect(() => {
    let live = true;
    organizationsApi.legacyListings(app.id).then((l) => live && setList(l)).catch(() => live && setList([]));
    return () => {
      live = false;
    };
  }, [app.id]);
  if (!list || list.length === 0) return null;
  const chosen = app.legacyListingId ?? null;
  const pick = async (id: string | null) => {
    if (busy) return;
    setBusy(id ?? "none");
    try {
      onChange(await organizationsApi.setLegacyListing(app.id, id));
    } catch (err) {
      alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
    } finally {
      setBusy("");
    }
  };
  const option = (id: string | null, title: string, sub: string) => {
    const on = chosen === id;
    return (
      <Pressable
        key={id ?? "none"}
        onPress={() => pick(id)}
        accessibilityRole="radio"
        accessibilityState={{ checked: on, busy: busy === (id ?? "none") }}
        style={[styles.declaration, { flexDirection: rowDir, borderColor: on ? d.teal : d.border, backgroundColor: d.surface, marginTop: 8 }]}
      >
        <Icon symbol={on ? "checkCircle" : "taskAlt"} size="medium" color={on ? d.teal : d.muted} />
        <View style={[{ flex: 1 }, isRTL ? { marginRight: 10 } : { marginLeft: 10 }]}>
          <Text style={[styles.hint, { color: d.ink, marginTop: 0, textAlign: align }]}>{title}</Text>
          {sub ? <Text style={[styles.hint, { color: d.muted, textAlign: align }]}>{sub}</Text> : null}
        </View>
      </Pressable>
    );
  };
  return (
    <Card style={{ marginBottom: 12, padding: 16 }}>
      <Text style={[styles.docTitle, { color: d.ink, textAlign: align }]}>{t("legacyPickTitle")}</Text>
      <Text style={[styles.hint, { color: d.text2, textAlign: align }]}>{t("legacyPickBody")}</Text>
      {list.map((l) => option(l.id, l.name, [l.address, l.phone].filter(Boolean).join(" · ")))}
      {option(null, t("legacyPickNone"), "")}
    </Card>
  );
}

function Lock({ open, style, children }: { open: boolean; style?: object; children: React.ReactNode }) {
  if (open) return style ? <View style={style}>{children}</View> : <>{children}</>;
  return (
    <View
      pointerEvents="none"
      accessibilityState={{ disabled: true }}
      style={[{ opacity: 0.45 }, style]}
    >
      {children}
    </View>
  );
}

/** What the reviewer sent back for this step (all of it on the review step). */
function CorrectionsBanner({ app, step }: { app: OrganizationApplication; step: WizardStep }) {
  const d = useDesign();
  const { t, isRTL } = useOrgText();
  const align = isRTL ? "right" : "left";
  const items = (app.review?.corrections ?? []).filter((c) => step === "review" || stepForSection(c.section) === step);
  const message = step === "review" || step === correctionSteps(app.editableItems)[0] ? app.review?.correctionMessage : "";
  if (!items.length && !message) return null;
  return (
    <Card tone="soft" style={{ padding: 14, marginBottom: 16 }}>
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center" }}>
        <Icon symbol="editNote" size="small" color={d.teal} />
        <Text style={[styles.label, { color: d.ink, flex: 1, textAlign: align }, isRTL ? { marginRight: 8 } : { marginLeft: 8 }]}>
          {t("correctionsBanner")}
        </Text>
      </View>
      {message ? <Text style={[styles.hint, { color: d.ink, textAlign: align, marginTop: 8 }]}>{message}</Text> : null}
      {items.map((c, i) => {
        const key = correctionLabelKey(c);
        return (
          <Text key={`${c.section}.${c.field}.${i}`} style={[styles.hint, { color: d.text2, textAlign: align, marginTop: 8 }]}>
            <Text style={{ color: d.ink, fontWeight: "600" }}>{key ? t(key as OrgTextKey) : c.field}: </Text>
            {c.reason}
          </Text>
        );
      })}
    </Card>
  );
}

function Gap() {
  return <View style={{ height: 14 }} />;
}

function FieldError({ text }: { text?: string }) {
  const d = useDesign();
  const { isRTL } = useOrgText();
  if (!text) return null;
  return <Text style={[styles.hint, { color: d.red, textAlign: isRTL ? "right" : "left" }]}>{text}</Text>;
}

function Note({ text }: { text: string }) {
  const d = useDesign();
  const { isRTL } = useOrgText();
  return (
    <View style={[styles.noteRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
      <Icon symbol="info" size={16} tone="info" />
      <Text style={[styles.hint, { color: d.text2, flex: 1, marginTop: 0, textAlign: isRTL ? "right" : "left" }, isRTL ? { marginRight: 6 } : { marginLeft: 6 }]}>
        {text}
      </Text>
    </View>
  );
}

export default function ApplicationWizardScreen() {
  return (
    <RequireAuth redirectTo="/login">
      <ApplicationWizard />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 40 },
  h: { ...textStyle("h3") },
  label: { ...textStyle("label", "semibold") },
  hint: { ...textStyle("bodySmall"), marginTop: 4 },
  pinRow: { alignItems: "center", marginTop: 8 },
  toggleRow: { alignItems: "center" },
  days: { flexWrap: "wrap", gap: 8, marginTop: 8 },
  day: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8 },
  dayText: { ...textStyle("label", "semibold") },
  docCard: { padding: 14, marginTop: 12 },
  docTitle: { ...textStyle("h4") },
  docActions: { flexWrap: "wrap", gap: 8, marginTop: 12 },
  authority: { padding: 14, marginBottom: 14 },
  privacy: { alignItems: "flex-start", borderWidth: 1, borderRadius: 14, padding: 12, marginTop: 10 },
  reviewCard: { padding: 16, marginBottom: 12 },
  reviewLine: { paddingVertical: 6, gap: 12 },
  reviewLabel: { ...textStyle("bodySmall"), flex: 1 },
  reviewValue: { ...textStyle("body", "medium"), flex: 1.3 },
  missingRow: { alignItems: "center", marginTop: 10 },
  fix: { ...textStyle("label", "semibold") },
  declaration: { alignItems: "flex-start", borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 4 },
  noteRow: { alignItems: "flex-start", marginTop: 10 },
  progressTrack: { height: 4, width: "100%" },
  progressFill: { height: 4 },
  footer: { borderTopWidth: 1, paddingHorizontal: 20, paddingTop: 12, gap: 12, alignItems: "center" },
});
