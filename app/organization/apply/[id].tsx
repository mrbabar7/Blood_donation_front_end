import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import OrgLocationFields, { PinSet, useBranchPin, type OrgPlace } from "../../../src/organizations/OrgLocationFields";
import { useRegions } from "../../../src/hooks/useRegions";
import { useOrgText, OrgTextKey } from "../../../src/i18n/organizationTranslations";
import {
  organizationsApi,
  OrganizationApplication,
  OrganizationConfig,
  PickedFile,
  SectionName,
} from "../../../src/api/organizations";
import { chooseDocument, takeDocumentPhoto, type PickResult } from "../../../src/organizations/pickFile";
import { BankLabel, BloodServicesFields, DoctorFields, LicenceKindField, Lock, useOptionNames } from "../../../src/organizations/BloodBankFields";
import {
  errorsForForm,
  mergeSaved,
  registrationFormFrom,
  sectionOf,
  sectionPayload,
  sectionsOfStep,
  type RegistrationForm as Form,
} from "../../../src/organizations/registration";
import {
  BLOOD_FORM,
  DAYS,
  Day,
  DocumentKind,
  MissingItem,
  WizardStep,
  correctionLabelKey,
  correctionSteps,
  documentOpen,
  documentsOnStep,
  errorCode,
  errorMessage,
  fieldErrors,
  firstIncompleteStep,
  formatBytes,
  formatClock,
  formatCnicInput,
  formFieldOpen,
  isEditableStatus,
  isoToDisplayDate,
  missingTextKey,
  missingByStep,
  stepForItem,
} from "../../../src/organizations/wizard";

const STEP_TITLE: Record<WizardStep, OrgTextKey> = {
  organization: "stepOrganization",
  branch: "stepBranch",
  representative: "stepRepresentative",
  documents: "stepDocuments",
  licence: "stepLicenceDoctor",
  services: "stepServices",
  review: "stepReview",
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

const placeFields = ["province", "city", "fullAddress", "location"] as const;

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
  // The sections with something typed that isn't saved yet.
  const dirty = useRef(new Set<SectionName>());
  const [chosenStep, setStep] = useState<WizardStep>("organization");
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<Partial<Record<DocumentKind, boolean>>>({});
  const [failedUploads, setFailedUploads] = useState<
    Partial<Record<DocumentKind, { file: PickedFile; message: string }>>
  >({});
  const [declared, setDeclared] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  const optionNames = useOptionNames();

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
      setApp(a);
      setForm(registrationFormFrom(a));
      dirty.current.clear();
      setConfig(c);
      // While corrections are requested, start on the first step with something to change.
      const first = firstIncompleteStep(a.missing, a.form);
      const allowed = correctionSteps(a.editableItems, a.form);
      // Nothing is missing from what was sent back, so "review" alone would skip the changes.
      setStep(allowed.includes(first) && !(a.editableItems && first === "review") ? first : allowed[0]);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, [id, goStatus]);

  useEffect(() => {
    load();
  }, [load]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => (f ? { ...f, [key]: value } : f));
    dirty.current.add(sectionOf(key));
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
  };

  const setPlace = ({ province, city, fullAddress, location }: OrgPlace) => {
    setForm((f) => (f ? { ...f, province, city, fullAddress, location } : f));
    dirty.current.add("branch");
    setErrors((e) => ({ ...e, province: undefined, city: undefined, fullAddress: undefined, location: undefined }));
  };
  const { regions } = useRegions();

  const legalForms = config?.legalForms ?? [];
  const legalForm = legalForms.find((f) => f.key === form?.legalForm);
  const provinces = (config?.provinces ?? [{ name: "Punjab", enabled: true }])
    .filter((p) => p.enabled)
    .map((p) => p.name);
  const authority = app?.licence?.authority ?? null;
  // Blood banks have their own form once the server has it on.
  const blood = app?.form === BLOOD_FORM;
  const bloodOptions = config?.bloodBank ?? null;
  const missing = useMemo(() => missingByStep(app?.missing, app?.form), [app?.missing, app?.form]);
  const missingText = (m: MissingItem) => {
    const key = blood ? missingTextKey(m) : null;
    return key ? t(key as OrgTextKey) : m.message;
  };
  // In a draft every step is open; while corrections are requested only the steps
  // with something sent back (and the review step) are shown.
  const correcting = app?.status === "changes_requested";
  const editableItems = app?.editableItems ?? null;
  const steps = useMemo(() => correctionSteps(app?.editableItems, app?.form), [app?.editableItems, app?.form]);
  const step = steps.includes(chosenStep) ? chosenStep : steps[0];
  const stepIndex = Math.max(steps.indexOf(step), 0);
  const fieldOpen = (field: keyof Form) => formFieldOpen(editableItems, field);

  /** Saves what changed on the current step. Resolves true when it is safe to move on. */
  const saveStep = async (): Promise<boolean> => {
    if (!form || !app) return true;
    const parts = sectionsOfStep(step, app.form).map((section) => ({ section, ...sectionPayload(section, form, app.form) }));
    const unreadable = Object.entries(Object.assign({}, ...parts.map((p) => p.local)) as Record<string, "invalidTime" | "invalidDate">);
    if (unreadable.length) {
      setErrors(Object.fromEntries(unreadable.map(([k, key]) => [k, t(key)])));
      return false;
    }
    const changed = parts.filter((p) => dirty.current.has(p.section));
    if (!changed.length) return true;
    setSaving(true);
    let section = changed[0].section;
    try {
      let revision = app.revision;
      for (const part of changed) {
        section = part.section;
        const next = await organizationsApi.saveSection(app.id, section, part.data, revision);
        revision = next.revision;
        dirty.current.delete(section);
        setApp(next);
        // Only this section is taken from the answer; the rest may not be saved yet.
        setForm((f) => (f ? mergeSaved(f, next, part.section) : f));
      }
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
        setErrors(errorsForForm(section, fe));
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

  const { pin: pinFromCurrentLocation, locating } = useBranchPin((at) => set("location", at));

  // ---- documents --------------------------------------------------------------

  const upload = async (kind: DocumentKind, file: PickedFile) => {
    if (!app) return;
    setUploading((u) => ({ ...u, [kind]: true }));
    setFailedUploads((f) => ({ ...f, [kind]: undefined }));
    try {
      // Unsaved details of this step are saved first, so nothing typed is lost.
      if (!(await saveStep())) return;
      setApp(await organizationsApi.uploadDocument(app.id, kind, file));
    } catch (err) {
      setFailedUploads((f) => ({
        ...f,
        [kind]: { file, message: errorMessage(err, t("uploadFailed")) },
      }));
    } finally {
      setUploading((u) => ({ ...u, [kind]: false }));
    }
  };

  const pick = async (kind: DocumentKind, open: (name: string) => Promise<PickResult>) => {
    // Saved before the camera or the picker opens: the phone may close the app behind it.
    if (!(await saveStep())) return;
    const picked = await open(kind);
    if (!picked) return;
    if ("problem" in picked) alert(t(DOC_TEXT[kind].title), t(picked.problem));
    else await upload(kind, picked.file);
  };
  const chooseFile = (kind: DocumentKind) => pick(kind, chooseDocument);
  const takePhoto = (kind: DocumentKind) => pick(kind, takeDocumentPhoto);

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
            setApp(await organizationsApi.removeDocument(app.id, documentId));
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
  const cities = regions.cities[form.province] ?? [];

  // ---- step bodies ------------------------------------------------------------

  const documentCard = (kind: DocumentKind) => {
    const doc = app.documents.find((x) => x.kind === kind);
    const busy = !!uploading[kind];
    const failed = failedUploads[kind];
    const missingHere = (app.missing ?? []).some((m) => m.section === "documents" && m.field === kind);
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

  const privacyNote = (
    <View style={[styles.privacy, { flexDirection: rowDir, backgroundColor: d.surface, borderColor: d.borderSoft }]}>
      <Icon symbol="lock" size="small" color={d.indigo} />
      <Text style={[styles.hint, { color: d.text2, flex: 1, marginTop: 0, textAlign: align }, isRTL ? { marginRight: 8 } : { marginLeft: 8 }]}>
        {t("documentsPrivate")} {t("fileRules")}.
      </Text>
    </View>
  );

  /** On the new form: the documents asked for beside the facts of this step. */
  const stepDocuments = (s: WizardStep) => {
    const kinds = blood ? documentsOnStep(s, app.form, form.isOwner) : [];
    return kinds.length ? (
      <>
        <SectionLabel style={{ marginTop: 24 }}>{t("documentsSection")}</SectionLabel>
        {privacyNote}
        {kinds.map(documentCard)}
      </>
    ) : null;
  };

  const hoursFields = (
    <>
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
      {stepDocuments("organization")}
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
      {placeFields.every(fieldOpen) ? (
        <>
          <Note text={t("punjabOnlyNote")} />
          <OrgLocationFields value={form} onChange={setPlace} errors={errors as Record<string, string>} provinces={provinces} />
        </>
      ) : (
        // Corrections: only what the reviewer sent back can change
        <>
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
            <PinSet />
          )}
          <SmallButton
            label={t(form.location ? "pinMoveHere" : "pinSetHere")}
            icon="locationOn"
            onPress={pinFromCurrentLocation}
            loading={locating}
            style={{ marginTop: 10, alignSelf: isRTL ? "flex-end" : "flex-start" }}
          />
          </Lock>
          <FieldError text={err("location")} />
        </>
      )}
      {!blood && (
        <>
          <Gap />
          {hoursFields}
        </>
      )}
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
      {stepDocuments("representative")}
    </>
  );

  const licenceFields = (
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
    </>
  );

  const documentsStep = (
    <>
      {licenceFields}
      <SectionLabel style={{ marginTop: 24 }}>{t("documentsSection")}</SectionLabel>
      {privacyNote}
      {documentsOnStep("documents", app.form, app.representative?.isOwner).map(documentCard)}
    </>
  );

  const licenceStep = (
    <>
      {licenceFields}
      <Gap />
      <LicenceKindField value={form.licenceKind} onChange={(v) => set("licenceKind", v)} error={err("licenceKind")} options={bloodOptions} open={fieldOpen("licenceKind")} />
      {stepDocuments("licence")}
      <SectionLabel style={{ marginTop: 24 }}>{t("doctorSection")}</SectionLabel>
      <DoctorFields value={form} onChange={(k, v) => set(k, v)} errors={errors} hint={t("doctorHint")} locked={(f) => !fieldOpen(f)} />
    </>
  );

  const servicesStep = (
    <>
      <BloodServicesFields value={form} onChange={(k, v) => set(k, v as never)} errors={errors} options={bloodOptions} locked={(f) => !fieldOpen(f)} />
      <SectionLabel style={{ marginTop: 24, marginBottom: 12 }}>{t("openingHours")}</SectionLabel>
      {hoursFields}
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
  const hoursLines = (
    <>
      {line("openingDays", (b.operatingDays ?? []).map((x) => t(DAY_TEXT[x as Day])).join(", "))}
      {line("openingHours", hours)}
    </>
  );
  const licenceLines = (
    <>
      {line("licenceNumber", app.licence.number)}
      {line("issueDate", isoToDisplayDate(app.licence.issueDate))}
      {line("expiryDate", isoToDisplayDate(app.licence.expiryDate))}
    </>
  );
  const documentLines = (s: WizardStep) =>
    documentsOnStep(s, app.form, app.representative?.isOwner).map((k) => (
      <React.Fragment key={k}>{line(DOC_TEXT[k].title, app.documents.some((x) => x.kind === k) ? "✓" : "")}</React.Fragment>
    ));
  const services = app.services ?? {};

  const reviewStep = (
    <>
      {blood && (
        <BankLabel
          name={app.organization.tradingName || app.organization.legalName || t("untitledBloodBank")}
          city={b.city}
          licenceNumber={app.licence.number}
          expiry={isoToDisplayDate(app.licence.expiryDate)}
        />
      )}
      <Card tone={allMissing.length ? "danger" : "default"} style={styles.reviewCard}>
        <Text style={[styles.docTitle, { color: d.ink, textAlign: align }]}>
          {allMissing.length ? t("stillNeeded") : t("allComplete")}
        </Text>
        {allMissing.map((m) => (
          <View key={`${m.section}.${m.field}`} style={[styles.missingRow, { flexDirection: rowDir }]}>
            <Icon symbol="priorityHigh" size={16} color={d.red} />
            <Text style={[styles.hint, { color: d.ink, flex: 1, marginTop: 0, textAlign: align }, isRTL ? { marginRight: 6 } : { marginLeft: 6 }]}>
              {missingText(m)}
            </Text>
            <Pressable onPress={() => goTo(stepForItem(m, app.form))} accessibilityRole="button" hitSlop={8}>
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
          {blood && documentLines("organization")}
        </>,
      )}
      {reviewBlock(
        "branch",
        <>
          {line("branchName", b.name)}
          {line("branchPhone", b.phone)}
          {line("address", [b.fullAddress, b.city, b.province].filter(Boolean).join(", "))}
          {line("mapPin", b.location ? `${b.location.latitude}, ${b.location.longitude}` : "")}
          {!blood && hoursLines}
        </>,
      )}
      {blood &&
        reviewBlock(
          "licence",
          <>
            {line("issuedBy", authority ? authority.code : "")}
            {licenceLines}
            {line("licenceKind", app.licence.kind ? optionNames.licenceKind(app.licence.kind, bloodOptions) : "")}
            {line("doctorName", app.doctor?.fullName)}
            {line("pmdcNumber", app.doctor?.pmdcNumber)}
            {documentLines("licence")}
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
          {blood && documentLines("representative")}
        </>,
      )}
      {!blood &&
        reviewBlock(
          "documents",
          <>
            {line("issuedBy", authority ? authority.code : "")}
            {licenceLines}
            {documentLines("documents")}
          </>,
        )}
      {blood &&
        reviewBlock(
          "services",
          <>
            {line("bloodComponents", (services.components ?? []).map((k) => optionNames.component(k, bloodOptions)).join(", "))}
            {line("bloodFacilities", (services.facilities ?? []).map((k) => optionNames.facility(k, bloodOptions)).join(", "))}
            {line(
              "hospitalBased",
              services.hospitalBased === true ? services.parentHospital || t("yes") : services.hospitalBased === false ? t("no") : "",
            )}
            {line("secondPhone", services.secondPhone)}
            {line("publicEmail", services.email)}
            {line("website", services.website)}
            {hoursLines}
          </>,
        )}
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
    licence: licenceStep,
    services: servicesStep,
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
              {t("stillNeeded")}: {missing[step]!.map(missingText).join(", ")}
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

/** What the reviewer sent back for this step (all of it on the review step). */
function CorrectionsBanner({ app, step }: { app: OrganizationApplication; step: WizardStep }) {
  const d = useDesign();
  const { t, isRTL } = useOrgText();
  const align = isRTL ? "right" : "left";
  const items = (app.review?.corrections ?? []).filter((c) => step === "review" || stepForItem(c, app.form) === step);
  const message = step === "review" || step === correctionSteps(app.editableItems, app.form)[0] ? app.review?.correctionMessage : "";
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
