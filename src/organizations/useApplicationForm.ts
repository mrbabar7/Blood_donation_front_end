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
import { pktToday } from "./workspace";
import { useBranchPin, type OrgPlace } from "./OrgLocationFields";
import { cantBeSaved, errorsForForm, mergeSaved, registrationFormFrom, sectionOf, sectionPayload, sectionsOfStep, stepChanged, stepProblems, type Problem, type RegistrationForm as Form } from "./registration";
import {
  BLOOD_FORM,
  badFile,
  correctionSteps,
  errorCode,
  errorMessage,
  fieldErrors,
  firstIncompleteStep,
  formFieldOpen,
  isEditableStatus,
  isImage,
  missingTextKey,
  type DocumentKind,
  type FailedUpload,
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

/** What a field is called where the page says what is still needed. */
const FIELD_TEXT: Partial<Record<keyof Form, OrgTextKey>> = {
  legalName: "legalName", tradingName: "tradingName", legalForm: "legalForm", registrationNumber: "registrationNumber", registrationAuthority: "registrationAuthority",
  branchName: "branchName", phone: "branchPhone", province: "province", city: "city", fullAddress: "address", location: "mapPin",
  licenceNumber: "licenceNumber", issueDate: "issuedOn", expiryDate: "expiresOn", doctorName: "responsibleDoctor", pmdcNumber: "pmdcNumber",
  fullName: "fullName", designation: "designation", cnic: "cnic", isOwner: "areYouOwner",
  components: "bloodComponents", parentHospital: "parentHospital", secondPhone: "secondPhone", email: "publicEmail", website: "website",
  opensAt: "opensAt", closesAt: "closesAt", operatingDays: "openingDays",
};
// Typed by hand: what is wrong with these is said when the person leaves them, not while typing.
const TYPED = new Set<string>(["legalName", "tradingName", "registrationNumber", "registrationAuthority", "branchName", "phone", "fullAddress", "licenceNumber", "doctorName", "pmdcNumber", "fullName", "designation", "cnic", "parentHospital", "secondPhone", "email", "website", "opensAt", "closesAt"]);

/** A picture just uploaded, still on this phone, so it is seen without fetching it again. */
export type LocalPreview = { documentId?: string; uri: string };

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
  const [progress, setProgress] = useState<Partial<Record<DocumentKind, number>>>({});
  const [failedUploads, setFailedUploads] = useState<Partial<Record<DocumentKind, FailedUpload>>>({});
  const [previews, setPreviews] = useState<Partial<Record<DocumentKind, LocalPreview>>>({});
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [declared, setDeclared] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitProblem, setSubmitProblem] = useState("");
  const [sent, setSent] = useState<"first" | "again" | null>(null);
  // Fields the person has left, whose problems may be shown.
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  // Changing one step from the review: what it held before.
  const [before, setBefore] = useState<Form | null>(null);
  // One tap at a time, even when the second comes before the page is drawn again.
  const acting = useRef(false);
  const once = async (work: () => Promise<unknown>) => {
    if (acting.current) return;
    acting.current = true;
    try {
      await work();
    } finally {
      acting.current = false;
    }
  };
  // The application as the server last sent it, and saves and uploads one after the other, so
  // each one goes out with the revision the one before it left.
  const latest = useRef<OrganizationApplication | null>(null);
  const keep = useCallback((a: OrganizationApplication) => {
    latest.current = a;
    setApp(a);
  }, []);
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const inTurn = <T,>(work: () => Promise<T>): Promise<T> => {
    const mine = line.current.then(work, work);
    line.current = mine.catch(() => {});
    return mine;
  };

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
      const isBlood = a.form === BLOOD_FORM;
      if (isBlood && !c) throw new Error("The form's choices couldn't be loaded.");
      const filled = registrationFormFrom(a);
      keep(a);
      setForm(filled);
      setBefore(null);
      dirty.current.clear();
      // What was saved earlier says at once when it no longer holds, like a licence that expired.
      setTouched(new Set(Object.entries(filled).filter(([, v]) => v !== "" && v !== null && !(Array.isArray(v) && !v.length)).map(([k]) => k)));
      setConfig(c);
      // While corrections are requested, start on the first step with something to change.
      const first = firstIncompleteStep(a.missing, a.form);
      const allowed = correctionSteps(a.editableItems, a.form);
      setSavedAt(a.updatedAt ?? null);
      // A blood bank's draft goes on where it stopped: no step is skipped.
      const ahead = isBlood && !a.editableItems && !!wanted && allowed.indexOf(wanted) > allowed.indexOf(first);
      // Nothing is missing from what was sent back, so "review" alone would skip the changes.
      setStep(wanted && !ahead && allowed.includes(wanted) ? wanted : allowed.includes(first) && !(a.editableItems && first === "review") ? first : allowed[0]);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, [id, goStatus, wanted, keep]);

  useEffect(() => {
    load();
  }, [load]);

  const touch = (keys: string[], on = true) =>
    setTouched((now) => {
      if (keys.every((k) => now.has(k) === on)) return now;
      const next = new Set(now);
      for (const k of keys) if (on) next.add(k); else next.delete(k);
      return next;
    });

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => (f ? { ...f, [key]: value } : f));
    dirty.current.add(sectionOf(key));
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
    touch([key], !TYPED.has(key));
  };

  const setPlace = ({ province, city, fullAddress, location }: OrgPlace) => {
    setForm((f) => (f ? { ...f, province, city, fullAddress, location } : f));
    dirty.current.add("branch");
    // Only what was just answered: the rest of the place may still be to come.
    if (form && fullAddress !== form.fullAddress) touch(["fullAddress"], false);
    touch([...(province ? ["province"] : []), ...(city ? ["city"] : []), ...(location ? ["location"] : [])]);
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

  // ---- what this step still needs (blood banks) --------------------------------

  const government = !!legalForm && !legalForm.registrationRequired;
  /** The answers as they are saved: a government body has no registration, whatever was typed before. */
  const answers = (f: Form): Form => (blood && government && fieldOpen("registrationNumber") && fieldOpen("registrationAuthority") ? { ...f, registrationNumber: "", registrationAuthority: "" } : f);
  const problems = blood && form && app
    ? stepProblems(step, form, { documents: app.documents.map((d) => d.kind), uploading, registrationRequired: !government, today: pktToday(), open: fieldOpen })
    : {};
  const nameOf = (key: string) => t(DOC_TEXT[key as DocumentKind]?.title ?? FIELD_TEXT[key as keyof Form] ?? "couldntSave");
  const sentence = (key: string, p: Problem) => (key === "location" && p.key === "needChoose" ? t("needPin") : t(p.key, p.values));
  const needs = Object.keys(problems).map(nameOf);
  const complete = !needs.length;
  /** What to say under each field: the server's words, or what is wrong once the person has left it. */
  const shown = { ...errors };
  for (const [key, p] of Object.entries(problems)) if (p && touched.has(key) && !shown[key as keyof Form]) shown[key as keyof Form] = sentence(key, p);
  /** Shows everything this step still needs. */
  const showNeeds = () => touch(Object.keys(problems));

  const editing = before !== null;
  const changed = !!before && !!form && stepChanged(step, answers(before), answers(form), app?.form);

  const goHome = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/services");
  };

  /** Saves what changed on the current step. Resolves true when it is safe to move on.
   *  `leave` is offered as well when it can't be saved. */
  const saveStep = async (leave?: () => void): Promise<boolean> => {
    if (!form || !app) return true;
    const parts = sectionsOfStep(step, app.form).map((section) => ({ section, ...sectionPayload(section, answers(form), app.form) }));
    // A blood bank's hours are asked for on another step than the branch they are saved with.
    const unreadable = blood && step !== "services" && step !== "licence" ? [] : Object.entries(Object.assign({}, ...parts.map((p) => p.local)) as Record<string, "invalidTime" | "invalidDate">);
    if (unreadable.length) {
      setErrors(Object.fromEntries(unreadable.map(([k, key]) => [k, t(key)])));
      return false;
    }
    const unsaved = parts.filter((p) => dirty.current.has(p.section));
    if (!unsaved.length) return true;
    const say = (title: string, body: string) =>
      leave ? alert(title, body, [{ text: t("stayHere"), style: "cancel" }, { text: t("leaveWithoutSaving"), style: "destructive", onPress: leave }]) : alert(title, body);
    setSaving(true);
    let section = unsaved[0].section;
    try {
      await inTurn(async () => {
        for (const part of unsaved) {
          section = part.section;
          const next = await organizationsApi.saveSection(app.id, section, part.data, latest.current!.revision);
          dirty.current.delete(section);
          keep(next);
          setSavedAt(new Date().toISOString());
          // Only this section is taken from the answer; the rest may not be saved yet.
          setForm((f) => (f ? mergeSaved(f, next, part.section) : f));
          setBefore((f) => (f ? mergeSaved(f, next, part.section) : f));
        }
      });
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
        say(t("couldntSave"), t("fixHighlighted"));
      } else {
        say(t("couldntSave"), errorMessage(err, t(blood ? "saveFailedRetry" : "tryAgain")));
      }
      return false;
    } finally {
      setSaving(false);
    }
  };

  const show = (target: WizardStep) => {
    setErrors({});
    setSubmitProblem("");
    setBefore(null);
    setStep(target);
  };

  const goTo = (target: WizardStep) =>
    once(async () => {
      if (target !== step && (await saveStep())) show(target);
    });

  const next = () => {
    if (!blood) return goTo(steps[Math.min(stepIndex + 1, steps.length - 1)]);
    return once(async () => {
      if (!complete) return showNeeds();
      if (!(await saveStep())) return;
      const target = steps[Math.min(stepIndex + 1, steps.length - 1)];
      // Something on an earlier step may have stopped being right since, like a date that passed.
      const first = firstIncompleteStep(latest.current?.missing, latest.current?.form);
      show(target === "review" && steps.includes(first) ? first : target);
    });
  };
  const back = () => {
    const target = steps[Math.max(stepIndex - 1, 0)];
    if (!blood) return goTo(target);
    return once(async () => {
      if (target === step) return;
      // What can't be saved yet stays on the page and is asked for again on the way forward.
      if (cantBeSaved(problems) || (await saveStep())) show(target);
    });
  };

  const saveAndExit = () =>
    once(async () => {
      if (blood && cantBeSaved(problems)) {
        showNeeds();
        alert(t("leaveStepTitle"), t("leaveStepBody"), [{ text: t("stayHere"), style: "cancel" }, { text: t("leaveWithoutSaving"), style: "destructive", onPress: goHome }]);
        return;
      }
      if (await saveStep(goHome)) goHome();
    });

  // ---- changing one step from the review ---------------------------------------

  const edit = (target: WizardStep) => {
    if (!form || acting.current) return;
    show(target);
    setBefore(form);
  };
  /** Saves the changes and goes back to the review, or stays here with them when that fails. */
  const saveEdit = () =>
    once(async () => {
      if (!complete) return showNeeds();
      if (await saveStep()) show("review");
    });
  const closeEdit = () => {
    if (acting.current) return;
    if (!changed) {
      // A value typed back to what it was isn't a change to save.
      for (const section of sectionsOfStep(step, app?.form)) dirty.current.delete(section);
      if (before) setForm(before);
      show("review");
      return;
    }
    alert(t("discardChangesTitle"), t("discardChangesBody"), [
      { text: t("stayHere"), style: "cancel" },
      {
        text: t("discardChanges"),
        style: "destructive",
        onPress: () => {
          for (const section of sectionsOfStep(step, app?.form)) dirty.current.delete(section);
          setForm(before);
          show("review");
        },
      },
    ]);
  };

  // ---- map pin ----------------------------------------------------------------

  const { pin: pinFromCurrentLocation, locating } = useBranchPin((at) => set("location", at));

  // ---- documents --------------------------------------------------------------

  const upload = async (kind: DocumentKind, file: PickedFile) => {
    if (!app || uploading[kind]) return;
    const had = latest.current?.documents.find((d) => d.kind === kind)?.id;
    const arrived = (a: OrganizationApplication) => {
      keep(a);
      setSavedAt(new Date().toISOString());
      setFailedUploads((f) => ({ ...f, [kind]: undefined }));
      setPreviews((p) => ({ ...p, [kind]: isImage(file.mimeType) ? { documentId: a.documents.find((d) => d.kind === kind)?.id, uri: file.uri } : undefined }));
    };
    setUploading((u) => ({ ...u, [kind]: true }));
    setProgress((p) => ({ ...p, [kind]: undefined }));
    setFailedUploads((f) => ({ ...f, [kind]: undefined }));
    setPreviews((p) => ({ ...p, [kind]: isImage(file.mimeType) ? { uri: file.uri } : undefined }));
    try {
      await inTurn(async () => arrived(await organizationsApi.uploadDocument(app.id, kind, file, (part) => setProgress((p) => ({ ...p, [kind]: part })))));
    } catch (err) {
      // The answer can get lost after the file has arrived; then there is nothing to send again.
      const now = (err as any)?.response ? null : await organizationsApi.get(app.id).catch(() => null);
      const doc = now?.documents.find((d) => d.kind === kind);
      if (now && doc && doc.id !== had) arrived(now);
      else {
        const bad = badFile(err);
        setPreviews((p) => ({ ...p, [kind]: undefined }));
        setFailedUploads((f) => ({ ...f, [kind]: { name: file.name, message: bad ? t(bad) : errorMessage(err, t("uploadFailedRetry")), file: bad ? undefined : file } }));
      }
    } finally {
      setUploading((u) => ({ ...u, [kind]: false }));
    }
  };

  const pick = async (kind: DocumentKind, open: (name: string) => Promise<PickResult>) => {
    if (uploading[kind]) return;
    // Saved before the camera or the picker opens: the phone may close the app behind it. Changes
    // made from the review wait for Save changes, and what can't be saved yet doesn't stand in the way.
    if (!editing && !(blood && cantBeSaved(problems)) && !(await saveStep())) return;
    const picked = await open(kind);
    if (!picked) return;
    if (!("problem" in picked)) await upload(kind, picked.file);
    else if (picked.problem === "cameraDenied") alert(t(DOC_TEXT[kind].title), t(picked.problem));
    else setFailedUploads((f) => ({ ...f, [kind]: { name: picked.name, message: t(picked.problem) } }));
  };
  const chooseFile = (kind: DocumentKind) => pick(kind, chooseDocument);
  const takePhoto = (kind: DocumentKind) => pick(kind, takeDocumentPhoto);
  /** Forgets a file that couldn't be used. */
  const clearFailed = (kind: DocumentKind) => setFailedUploads((f) => ({ ...f, [kind]: undefined }));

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
            keep(await inTurn(() => organizationsApi.removeDocument(app.id, documentId)));
          } catch (err) {
            alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
          }
        },
      },
    ]);
  };

  // ---- submit -----------------------------------------------------------------

  const submit = () =>
    once(async () => {
      if (!app) return;
      const again = app.status === "changes_requested";
      const done = () => (blood ? setSent(again ? "again" : "first") : goStatus());
      setSubmitting(true);
      setSubmitProblem("");
      try {
        await inTurn(() => organizationsApi.submit(app.id, latest.current!.revision));
        done();
      } catch (err) {
        // The answer can get lost after the application has arrived.
        const now = (err as any)?.response ? null : await organizationsApi.get(app.id).catch(() => null);
        if (now && !isEditableStatus(now.status)) return done();
        const code = errorCode(err);
        if (code === "STALE" || code === "INCOMPLETE" || code === "INVALID" || code?.startsWith("DUPLICATE")) await load();
        if (code === "NOT_EDITABLE") return goStatus();
        const why = errorMessage(err, t(blood ? "sendFailedRetry" : "tryAgain"));
        if (blood && (!code || code.startsWith("DUPLICATE"))) setSubmitProblem(why);
        else alert(t("couldntSubmit"), why);
      } finally {
        setSubmitting(false);
      }
    });

  return {
    app, form, config, loadFailed, load, errors: blood ? shown : errors, touch, set, setPlace, saving, savedAt, steps, step, stepIndex, goTo, next, back, saveAndExit,
    correcting, editableItems, fieldOpen, blood, missingText, legalForms, legalForm, provinces, authority, bloodOptions, regions,
    pinFromCurrentLocation, locating, uploading, progress, failedUploads, clearFailed, previews, upload, chooseFile, takePhoto, viewDocument, removeDocument,
    declared, setDeclared, submitting, submitProblem, submit, sent, goStatus,
    complete, needs, problems, showNeeds, editing, changed, edit, saveEdit, closeEdit,
  };
}
export type ApplicationForm = ReturnType<typeof useApplicationForm>;
