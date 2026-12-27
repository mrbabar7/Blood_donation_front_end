// One licence renewal, new branch or ownership transfer: what was entered, its documents and the
// steps this person can take. The pages for blood banks and for other organizations show it in
// their own way.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useAlert } from "../context/AlertContext";
import { useOrgText } from "../i18n/organizationTranslations";
import { organizationsApi, workspaceApi, type BloodBankOptions, type OrganizationRequest, type PickedFile, type RequestFileKind, type WorkspaceOrganization } from "../api/organizations";
import { badFile, displayDateToIso, errorCode, errorMessage, fieldErrors, isImage, isoToDisplayDate, type FailedUpload } from "./wizard";
import { FILE_LABEL_KEY, branchFormFrom, branchPayload, can, requestActions, type BranchForm } from "./workspace";
import { chooseDocument, takeDocumentPhoto } from "./pickFile";
import { doctorFormFrom, doctorPayload, servicesFormFrom, servicesPayload } from "./registration";

const BRANCH_FIELDS: (keyof BranchForm)[] = ["name", "phone", "province", "city", "fullAddress", "location", "open24h", "opensAt", "closesAt", "operatingDays"];

export function useOrgRequest(id: string) {
  const { t } = useOrgText();
  const router = useRouter();
  const alert = useAlert();
  const [req, setReq] = useState<OrganizationRequest | null>(null);
  const [org, setOrg] = useState<WorkspaceOrganization | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  // licence renewal fields
  const [number, setNumber] = useState("");
  const [issueDate, setIssueDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [dirty, setDirty] = useState(false);
  const [branchForm, setBranchForm] = useState<BranchForm>(branchFormFrom(null));
  // Blood banks give more: the kind of licence, the doctor and what a branch offers.
  const [options, setOptions] = useState<BloodBankOptions | null>(null);
  const [kind, setKind] = useState("");
  const [doctor, setDoctor] = useState(doctorFormFrom(null));
  const [services, setServices] = useState(servicesFormFrom(null));
  // acceptance fields
  const [fullName, setFullName] = useState("");
  const [designation, setDesignation] = useState("");
  const [cnic, setCnic] = useState("");
  const [declared, setDeclared] = useState(false);

  // files
  const [progress, setProgress] = useState<number | undefined>(undefined);
  const [failedUploads, setFailedUploads] = useState<Partial<Record<RequestFileKind, FailedUpload>>>({});
  const [previews, setPreviews] = useState<Partial<Record<RequestFileKind, { fileId?: string; uri: string }>>>({});

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/services"));

  const adopt = useCallback((r: OrganizationRequest, resetForm: boolean) => {
    setReq(r);
    if (resetForm) {
      const lic = r.type === "new_branch" ? r.data.licence ?? {} : r.data;
      setNumber(lic.number ?? "");
      setIssueDate(isoToDisplayDate(lic.issueDate));
      setExpiryDate(isoToDisplayDate(lic.expiryDate));
      if (r.type === "new_branch") setBranchForm(branchFormFrom(r.data.branch));
      setKind(lic.kind ?? "");
      setDoctor(doctorFormFrom(r.data.doctor));
      setServices(servicesFormFrom(r.data.services));
      setDirty(false);
    }
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await workspaceApi.get(id);
      adopt(r, true);
      if (!r.youAreNewOwner) {
        const [orgs, config] = await Promise.all([
          workspaceApi.organizations().catch(() => []),
          r.organizationType === "bloodbank" && r.type !== "ownership_transfer" ? organizationsApi.config().catch(() => null) : null,
        ]);
        setOrg(orgs.find((o) => o.id === r.organizationId) ?? null);
        setOptions(config?.bloodBank ?? null);
      }
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [id, adopt]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (label: string, fn: () => Promise<OrganizationRequest>, failTitle: string, resetForm = false) => {
    setBusy(label);
    setErrors({});
    try {
      const next = await fn();
      adopt(next, resetForm);
      return next;
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(fields);
      if (errorCode(err) === "STALE") {
        alert(failTitle, t("requestChanged"));
        load();
      } else if (!Object.keys(fields).length) {
        alert(failTitle, errorMessage(err, t("tryAgain")));
      }
      return null;
    } finally {
      setBusy("");
    }
  };

  /** Saves unsaved licence fields; returns the latest request, or null when it failed. */
  const saveRenewal = async (): Promise<OrganizationRequest | null> => {
    if (!req) return null;
    const issue = displayDateToIso(issueDate);
    const expiry = displayDateToIso(expiryDate);
    const local: Record<string, string> = {};
    if (issue === null) local.issueDate = t("invalidDate");
    if (expiry === null) local.expiryDate = t("invalidDate");
    const licence = { number: number.trim(), issueDate: issue ?? "", expiryDate: expiry ?? "" };
    const blood = req.organizationType === "bloodbank";
    let body: Record<string, unknown> = blood ? { ...licence, kind, doctor: doctorPayload(doctor) } : licence;
    if (req.type === "new_branch") {
      const b = branchPayload(branchForm, BRANCH_FIELDS);
      Object.assign(local, b.errors);
      // Blank fields stay unsaved in a draft; the server says what is missing on sending.
      const branch = Object.fromEntries(Object.entries(b.payload).filter(([, v]) => v !== "" && v !== null && !(Array.isArray(v) && !v.length)));
      const lic = Object.fromEntries(Object.entries(licence).filter(([, v]) => v !== ""));
      body = { branch, licence: lic };
      if (blood) body = { branch, licence: { ...lic, kind }, services: servicesPayload(services), doctor: doctorPayload(doctor) };
    }
    if (Object.keys(local).length) {
      setErrors(local);
      return null;
    }
    if (!dirty) return req;
    return run("save", () => workspaceApi.update(req.id, body, req.revision), t("couldntSave"), true);
  };

  const send = async (kind: RequestFileKind, file: PickedFile) => {
    if (!req || busy) return;
    const local = (r: OrganizationRequest | null) => setPreviews((p) => ({ ...p, [kind]: isImage(file.mimeType) ? { fileId: r?.files.find((f) => f.kind === kind)?.id, uri: file.uri } : undefined }));
    const had = req.files.find((f) => f.kind === kind)?.id;
    setBusy(`upload:${kind}`);
    setProgress(undefined);
    setFailedUploads((f) => ({ ...f, [kind]: undefined }));
    local(null);
    try {
      const next = await workspaceApi.uploadFile(req.id, kind, file, setProgress);
      adopt(next, false);
      local(next);
    } catch (err) {
      // The answer can get lost after the file has arrived; then there is nothing to send again.
      const now = (err as any)?.response ? null : await workspaceApi.get(req.id).catch(() => null);
      const saved = now?.files.find((f) => f.kind === kind);
      if (now && saved && saved.id !== had) {
        adopt(now, false);
        local(now);
      } else {
        const bad = badFile(err);
        setPreviews((p) => ({ ...p, [kind]: undefined }));
        setFailedUploads((f) => ({ ...f, [kind]: { name: file.name, message: bad ? t(bad) : errorMessage(err, t("uploadFailedRetry")), file: bad ? undefined : file } }));
        if (errorCode(err) === "STALE") load();
      }
    } finally {
      setBusy("");
    }
  };

  const upload = async (kind: RequestFileKind, how: "file" | "photo") => {
    if (!req) return;
    const picked = how === "file" ? await chooseDocument(kind) : await takeDocumentPhoto(kind);
    if (!picked) return;
    if ("problem" in picked) {
      if (picked.problem === "cameraDenied") alert(t(FILE_LABEL_KEY[kind]), t(picked.problem));
      else setFailedUploads((f) => ({ ...f, [kind]: { name: picked.name, message: t(picked.problem) } }));
      return;
    }
    if (kind === "licence" && dirty && !(await saveRenewal())) return;
    await send(kind, picked.file);
  };
  const clearFailed = (kind: RequestFileKind) => setFailedUploads((f) => ({ ...f, [kind]: undefined }));

  const viewFile = async (fileId: string) => {
    if (!req) return;
    try {
      const link = await workspaceApi.fileLink(req.id, fileId);
      await WebBrowser.openBrowserAsync(link.url);
    } catch (err) {
      alert(t("couldntOpenDocument"), errorMessage(err, t("tryAgain")));
    }
  };

  const submit = async () => {
    const latest = await saveRenewal();
    if (!latest) return;
    await run("submit", () => workspaceApi.submit(latest.id, latest.revision), t("couldntSend"));
  };

  const cancelRequest = () =>
    req &&
    alert(t("cancelRequestTitle"), t("cancelRequestBody"), [
      { text: t("keepIt"), style: "cancel" },
      { text: t("cancelRequest"), style: "destructive", onPress: () => run("cancel", () => workspaceApi.cancel(req.id), t("couldntCancel")) },
    ]);

  const accept = () =>
    req &&
    run(
      "accept",
      () => workspaceApi.accept(req.id, { fullName: fullName.trim(), designation: designation.trim(), cnic, declarationAccepted: declared, revision: req.revision }),
      t("couldntAccept"),
    );

  const decline = () =>
    req &&
    alert(t("declineTitle"), t("declineBody"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("decline"), style: "destructive", onPress: () => run("decline", () => workspaceApi.decline(req.id), t("couldntDecline")) },
    ]);

  const newBranch = req?.type === "new_branch";
  const renewal = req?.type === "licence_renewal" || newBranch; // both carry a licence the requester fills in
  const actions = requestActions(req, {
    canRenew: can(org, newBranch ? "branch.manage" : "licence.renew"),
    isOwner: org?.role === "owner",
    startedIt: req?.youStartedIt,
  });
  const kinds: RequestFileKind[] = renewal ? ["licence"] : ["cnic_front", "cnic_back", "ownership_document"];
  const shownKinds = kinds.filter((k) => k !== "ownership_document" || req?.startedByPlatform || req?.files.some((f) => f.kind === k));
  const uploadable = renewal ? actions.edit : actions.uploadAsTarget;
  const unfinished = !!req?.missingFiles.length || !number.trim() || !issueDate || !expiryDate;

  return {
    req, failed, load, busy, errors, options, actions, newBranch, renewal, shownKinds, uploadable, unfinished, goBack,
    number, setNumber, issueDate, setIssueDate, expiryDate, setExpiryDate, dirty, setDirty, branchForm, setBranchForm, kind, setKind, doctor, setDoctor, services, setServices,
    fullName, setFullName, designation, setDesignation, cnic, setCnic, declared, setDeclared,
    progress, failedUploads, previews, send, clearFailed,
    saveRenewal, upload, viewFile, submit, cancelRequest, accept, decline,
  };
}
export type OrgRequestWork = ReturnType<typeof useOrgRequest>;
