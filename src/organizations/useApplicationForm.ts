// Filling in a registration, whatever its look: loading it, what is typed, saving one step at a
// time, the documents, the corrections a reviewer sent back, and sending it.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useAlert } from "../context/AlertContext";
import { useRegions } from "../hooks/useRegions";
import { useOrgText, type OrgTextKey } from "../i18n/organizationTranslations";
import { organizationsApi, type OrganizationApplication, type OrganizationConfig, type PickedFile, type SectionName } from "../api/organizations";
import { chooseDocument, takeDocumentPhoto, type PickResult } from "./pickFile";
import { useBranchPin, type OrgPlace } from "./OrgLocationFields";
import { errorsForForm, mergeSaved, registrationFormFrom, sectionOf, sectionPayload, sectionsOfStep, type RegistrationForm as Form } from "./registration";
import {
  BLOOD_FORM,
  correctionSteps,
  errorCode,
  errorMessage,
  fieldErrors,
  firstIncompleteStep,
  formFieldOpen,
  isEditableStatus,
  missingTextKey,
  type DocumentKind,
  type MissingItem,
  type WizardStep,
} from "./wizard";

export const DOC_TEXT: Record<DocumentKind, { title: OrgTextKey; hint: OrgTextKey }> = {
  licence: { title: "docLicence", hint: "docLicenceHint" },
  legal_registration: { title: "docLegalRegistration", hint: "docLegalRegistrationHint" },
  cnic_front: { title: "docCnicFront", hint: "docCnicFrontHint" },
  cnic_back: { title: "docCnicBack", hint: "docCnicBackHint" },
  authorization_letter: { title: "docAuthorization", hint: "docAuthorizationHint" },
};

export const PLACE_FIELDS = ["province", "city", "fullAddress", "location"] as const;

export function useApplicationForm() {
  const { t } = useOrgText();
  const router = useRouter();
  const alert = useAlert();
  const { id, step: wanted } = useLocalSearchParams<{ id: string; step?: WizardStep }>();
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
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [declared, setDeclared] = useState(false);
  const [submitting, setSubmitting] = useState(false);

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
      setSavedAt(a.updatedAt ?? null);
      // Nothing is missing from what was sent back, so "review" alone would skip the changes.
      setStep(wanted && allowed.includes(wanted) ? wanted : allowed.includes(first) && !(a.editableItems && first === "review") ? first : allowed[0]);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, [id, goStatus, wanted]);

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
        setSavedAt(new Date().toISOString());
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
      else router.replace("/(tabs)/services");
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
      setSavedAt(new Date().toISOString());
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

  return {
    app, form, config, loadFailed, load, errors, set, setPlace, saving, savedAt, steps, step, stepIndex, goTo, next, back, saveAndExit,
    correcting, editableItems, fieldOpen, blood, missingText, legalForms, legalForm, provinces, authority, bloodOptions, regions,
    pinFromCurrentLocation, locating, uploading, failedUploads, upload, chooseFile, takePhoto, viewDocument, removeDocument,
    declared, setDeclared, submitting, submit,
  };
}
export type ApplicationForm = ReturnType<typeof useApplicationForm>;
