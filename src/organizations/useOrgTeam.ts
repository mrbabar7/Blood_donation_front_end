// An organization's team: members, waiting invitations, and inviting, changing or removing
// people. The server decides who may do what; the pages only offer what this member is allowed.
import { useCallback, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { useAlert } from "../context/AlertContext";
import { useOrgText } from "../i18n/organizationTranslations";
import { workspaceApi, type Dashboard, type Team, type TeamMember } from "../api/organizations";
import { errorCode, errorMessage, fieldErrors } from "./wizard";
import { useMyOrg } from "./useMyOrg";
import { accessDraftFrom, accessPayload, type AccessDraft } from "./workspace";

export function useOrgTeam(orgId: string) {
  const { t } = useOrgText();
  const router = useRouter();
  const alert = useAlert();
  const [team, setTeam] = useState<Team | null>(null);
  const [branches, setBranches] = useState<Dashboard["branches"]>([]);
  const type = useMyOrg(orgId)?.type;
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState("");
  const [inviting, setInviting] = useState(false);
  const [contact, setContact] = useState("");
  const [invite, setInvite] = useState<AccessDraft>(accessDraftFrom());
  const [inviteErrors, setInviteErrors] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [edit, setEdit] = useState<AccessDraft>(accessDraftFrom());
  const limited = (team?.yourBranchIds ?? []).length > 0;

  const load = useCallback(async () => {
    try {
      const [tm, dash] = await Promise.all([workspaceApi.team(orgId), workspaceApi.dashboard(orgId).catch(() => null)]);
      setTeam(tm);
      if (dash) setBranches(dash.branches);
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

  const failedAlert = (title: string, err: unknown) => {
    if (errorCode(err) === "STALE") {
      alert(title, t("teamChanged"));
      load();
    } else alert(title, errorMessage(err, t("tryAgain")));
  };

  const sendInvite = async () => {
    const access = accessPayload(invite, limited);
    if (busy || !access) return;
    setBusy("invite");
    setInviteErrors({});
    try {
      await workspaceApi.invite(orgId, { contact: contact.trim(), ...access });
      setInviting(false);
      setContact("");
      setInvite(accessDraftFrom());
      await load();
      alert(t("inviteSentTitle"), t("inviteSentBody"));
    } catch (err) {
      const fields = fieldErrors(err);
      setInviteErrors(fields);
      if (!Object.keys(fields).length) failedAlert(t("couldntInvite"), err);
    } finally {
      setBusy("");
    }
  };

  const saveEdit = async (m: TeamMember) => {
    const access = accessPayload(edit, limited);
    if (busy || !access) return;
    setBusy(`edit:${m.id}`);
    try {
      await workspaceApi.updateMember(orgId, m.id, access);
      setEditing(null);
      await load();
    } catch (err) {
      failedAlert(t("couldntSave"), err);
    } finally {
      setBusy("");
    }
  };

  const removeMember = (m: TeamMember) =>
    alert(t("removeMemberTitle", { name: m.name }), t("removeMemberBody"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("remove"),
        style: "destructive",
        onPress: async () => {
          setBusy(`remove:${m.id}`);
          try {
            await workspaceApi.removeMember(orgId, m.id);
            await load();
          } catch (err) {
            failedAlert(t("couldntRemove"), err);
          } finally {
            setBusy("");
          }
        },
      },
    ]);

  const cancelInvite = async (id: string) => {
    setBusy(`cancel:${id}`);
    try {
      await workspaceApi.cancelInvitation(orgId, id);
      await load();
    } catch (err) {
      failedAlert(t("couldntCancel"), err);
    } finally {
      setBusy("");
    }
  };

  const leave = () =>
    alert(t("leaveTitle"), t("leaveBody"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("leaveOrganization"),
        style: "destructive",
        onPress: async () => {
          try {
            await workspaceApi.leave(orgId);
            typeof (router as any).dismissTo === "function" ? (router as any).dismissTo("/(tabs)/services") : router.replace("/(tabs)/services");
          } catch (err) {
            failedAlert(t("couldntLeave"), err);
          }
        },
      },
    ]);

  // The branches this member may give someone a role at.
  const pickable = limited ? branches.filter((b) => team!.yourBranchIds.includes(b.id)) : branches;
  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/organization/org/[orgId]", params: { orgId } }));

  return { bank: (team?.organizationType ?? type) === "bloodbank", team, branches, pickable, limited, failed, load, busy, inviting, setInviting, contact, setContact, invite, setInvite, inviteErrors, sendInvite, editing, setEditing, edit, setEdit, saveEdit, removeMember, cancelInvite, leave, goBack };
}
export type OrgTeam = ReturnType<typeof useOrgTeam>;
