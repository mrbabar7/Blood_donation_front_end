// The branches of an organization and what its owner or manager can do with them. The pages
// for blood banks and for other organizations show this in their own way.
import { useCallback, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { useAlert } from "../context/AlertContext";
import { useOrgText } from "../i18n/organizationTranslations";
import { workspaceApi, type OrgBranch } from "../api/organizations";
import { errorCode, errorMessage, fieldErrors } from "./wizard";
import { useMyOrg } from "./useMyOrg";
import { branchFormFrom, branchPayload, type BranchForm } from "./workspace";

const EDIT_FIELDS: (keyof BranchForm)[] = ["name", "phone", "open24h", "opensAt", "closesAt", "operatingDays"];

export function useOrgBranches(orgId: string) {
  const { t, tt } = useOrgText();
  const router = useRouter();
  const alert = useAlert();
  const [data, setData] = useState<Awaited<ReturnType<typeof workspaceApi.branches>> | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<BranchForm | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [closing, setClosing] = useState<string | null>(null);
  const [pausing, setPausing] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const type = useMyOrg(orgId)?.type ?? "";

  const load = useCallback(async () => {
    try {
      setData(await workspaceApi.branches(orgId));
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

  const startEdit = (b: OrgBranch) => {
    setEditing(b.id);
    setForm(branchFormFrom(b));
    setErrors({});
  };

  const save = async (b: OrgBranch) => {
    if (!form || busy) return;
    const { payload, errors: local } = branchPayload(form, EDIT_FIELDS);
    if (Object.keys(local).length) {
      setErrors(local);
      return;
    }
    setBusy(`save:${b.id}`);
    try {
      await workspaceApi.updateBranch(orgId, b.id, { ...payload, updatedAt: b.updatedAt });
      setEditing(null);
      await load();
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(fields);
      if (errorCode(err) === "STALE") {
        alert(t("couldntSave"), t("branchChanged"));
        setEditing(null);
        load();
      } else if (!Object.keys(fields).length) alert(t("couldntSave"), errorMessage(err, t("tryAgain")));
    } finally {
      setBusy("");
    }
  };

  const blood = type === "bloodbank";
  const setPause = async (b: OrgBranch, pause: boolean) => {
    setBusy(`pause:${b.id}`);
    try {
      const closed = pause ? (await workspaceApi.pauseBranch(orgId, b.id, reason.trim())).requestsClosed : (await workspaceApi.resumeBranch(orgId, b.id), 0);
      setPausing(null);
      setReason("");
      if (closed) alert(t("branchPausedTitle"), t("branchClosedRequests", { n: closed }));
    } catch (err) {
      alert(t("couldntPause"), errorMessage(err, t("tryAgain")));
    } finally {
      await load();
      setBusy("");
    }
  };
  const confirmResume = (b: OrgBranch) =>
    alert(t("resumeBranchTitle", { name: b.name }), t("resumeBranchBody"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("resumeBranch"), onPress: () => setPause(b, false) },
    ]);

  const confirmClose = (b: OrgBranch) =>
    alert(t("closeBranchTitle", { name: b.name }), blood ? t("closeBranchBodyBlood") : tt("closeBranchBody", type), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("closeBranch"),
        style: "destructive",
        onPress: async () => {
          setBusy(`close:${b.id}`);
          try {
            const r = await workspaceApi.closeBranch(orgId, b.id, reason.trim());
            setClosing(null);
            setReason("");
            await load();
            if (r.requestsClosed) alert(t("branchClosedTitle"), t("branchClosedRequests", { n: r.requestsClosed }));
          } catch (err) {
            alert(t("couldntCloseBranch"), errorMessage(err, t("tryAgain")));
          } finally {
            setBusy("");
          }
        },
      },
    ]);

  const addBranch = async () => {
    if (busy) return;
    setBusy("add");
    try {
      const r = await workspaceApi.startNewBranch(orgId);
      router.push({ pathname: "/organization/request/[id]", params: { id: r.id, type } });
    } catch (err) {
      alert(t("couldntStartRequest"), errorMessage(err, t("tryAgain")));
    } finally {
      setBusy("");
    }
  };

  return { data, failed, load, busy, editing, setEditing, startEdit, form, setForm, errors, save, closing, setClosing, pausing, setPausing, reason, setReason, blood, setPause, confirmResume, confirmClose, addBranch, goBack };
}
export type OrgBranches = ReturnType<typeof useOrgBranches>;
