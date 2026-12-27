// The home of Other Services: find a blood bank, ambulance or hospital, open the
// organizations the person works at, and register a new one.
import React, { useCallback, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import CoachMarks from "../../src/components/CoachMarks";
import ModeSwitch from "../../src/components/ModeSwitch";
import Skeleton from "../../src/components/Skeleton";
import { useAlert } from "../../src/context/AlertContext";
import { useLanguage } from "../../src/context/LanguageContext";
import { useUnreadCount } from "../../src/context/NotificationsContext";
import { useCoachScroll } from "../../src/hooks/useCoachScroll";
import { useOrgText } from "../../src/i18n/organizationTranslations";
import { organizationsApi, workspaceApi, type OrganizationApplication, type OrganizationRequest, type TeamInvitation, type WorkspaceOrganization } from "../../src/api/organizations";
import { accessSummary, daysUntil, requestMeta, roleLabelKey, standingView } from "../../src/organizations/workspace";
import { errorMessage } from "../../src/organizations/wizard";
import { mustChoose, orgLine } from "../../src/organizations/workplaces";
import ApplicationCard from "../../src/organizations/ApplicationCard";
import PlaceRow from "../../src/organizations/PlaceRow";
import ServiceCards from "../../src/organizations/ServiceCards";
import { BankButton, BankCard, BankLink, BankPill, BankText, LineIcon, OrgInitials, useBankLook } from "../../src/organizations/BankKit";

// Closed applications are on the registration page.
const SHOWN = ["draft", "submitted", "in_review", "changes_requested", "rejected"];

export default function OtherServicesHome() {
  const { c, row } = useBankLook();
  const { t } = useOrgText();
  const { t: appText } = useLanguage();
  const router = useRouter();
  const alert = useAlert();
  const insets = useSafeAreaInsets();
  const unread = useUnreadCount();
  const [apps, setApps] = useState<OrganizationApplication[] | null>(null);
  const [orgs, setOrgs] = useState<WorkspaceOrganization[]>([]);
  const [incoming, setIncoming] = useState<OrganizationRequest[]>([]);
  const [invitations, setInvitations] = useState<TeamInvitation[]>([]);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [answering, setAnswering] = useState("");
  const switchRef = useRef<View>(null);
  const findRef = useRef<View>(null);
  const orgsRef = useRef<View>(null);
  const coachScroll = useCoachScroll();

  const load = useCallback(async () => {
    // Each list stands alone: one that couldn't be loaded keeps what it showed before.
    const [a, o, i, v] = await Promise.allSettled([organizationsApi.list(), workspaceApi.organizations(), workspaceApi.incoming(), workspaceApi.myInvitations()]);
    if (a.status === "fulfilled") setApps(a.value);
    if (o.status === "fulfilled") setOrgs(o.value);
    if (i.status === "fulfilled") setIncoming(i.value);
    if (v.status === "fulfilled") setInvitations(v.value);
    setFailed(a.status === "rejected" || o.status === "rejected");
  }, []);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const openOrg = (o: WorkspaceOrganization) =>
    mustChoose(o) ? router.push("/organization/workplaces") : router.push({ pathname: "/organization/org/[orgId]", params: { orgId: o.id } });

  const answer = async (inv: TeamInvitation, accept: boolean) => {
    setAnswering(`${accept}:${inv.id}`);
    try {
      if (accept) {
        const r = await workspaceApi.acceptInvitation(inv.id);
        router.push({ pathname: "/organization/org/[orgId]", params: { orgId: r.organizationId } });
      } else await workspaceApi.declineInvitation(inv.id);
    } catch (err) {
      alert(t(accept ? "couldntAccept" : "couldntDecline"), errorMessage(err, t("tryAgain")));
    }
    await load();
    setAnswering("");
  };

  const shownApps = (apps ?? []).filter((a) => SHOWN.includes(a.status));
  const loading = apps === null && !failed;
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <View style={[styles.header, { flexDirection: row, paddingTop: insets.top + 16 }]}>
        <BankText size="page" style={{ flex: 1 }}>{t("servicesModeTitle")}</BankText>
        <Pressable onPress={() => router.push("/(tabs)/alerts")} accessibilityRole="button" accessibilityLabel={unread ? `${appText("notificationsTitle")}, ${unread}` : appText("notificationsTitle")} style={({ pressed }) => [styles.bell, { opacity: pressed ? 0.6 : 1 }]}>
          <LineIcon name="bell" color={c.ink} />
          {unread > 0 && <View style={[styles.dot, { backgroundColor: c.maroon, borderColor: c.page }]} />}
        </Pressable>
      </View>
      <ScrollView
        {...coachScroll.props}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        <View ref={switchRef} collapsable={false}>
          <ModeSwitch plain />
        </View>
        <PlaceRow />
        <View ref={findRef} collapsable={false} style={styles.stack}>
          <ServiceCards onOpen={(type) => router.push({ pathname: "/directory/[type]", params: { type } })} />
        </View>

        {invitations.map((inv) => (
          <BankCard key={inv.id} style={{ borderColor: c.maroonLine }}>
            <BankText size="strong">{t("inviteCardTitle", { org: inv.organizationName })}</BankText>
            <BankText>
              {inv.branchRoles?.length
                ? t("inviteCardRoles", { name: inv.invitedByName, roles: accessSummary(inv, inv.branchIds.map((id, i) => ({ id, name: inv.branchNames?.[i] ?? "" })), "", (r) => t(roleLabelKey(r)), ", ") })
                : t("inviteCardBody", { name: inv.invitedByName, role: t(roleLabelKey(inv.role)) })}
              {!inv.branchRoles?.length && inv.branchNames?.length ? ` ${t("atBranches", { names: inv.branchNames.join(", ") })}` : ""}
            </BankText>
            <View style={{ flexDirection: row, gap: 10 }}>
              <BankButton label={t("decline")} style={{ flex: 1 }} loading={answering === `false:${inv.id}`} disabled={!!answering} onPress={() => answer(inv, false)} />
              <BankButton label={t("acceptInvite")} kind="primary" style={{ flex: 1 }} loading={answering === `true:${inv.id}`} disabled={!!answering} onPress={() => answer(inv, true)} />
            </View>
          </BankCard>
        ))}
        {incoming.map((r) => (
          <BankCard key={r.id} style={{ borderColor: c.maroonLine }}>
            <View style={{ flexDirection: row, alignItems: "flex-start", gap: 12 }}>
              <BankText size="strong" style={{ flex: 1 }}>{t("incomingTitle", { org: r.organizationName })}</BankText>
              <BankPill tone="amber" label={t(requestMeta(r.status, true).labelKey)} />
            </View>
            <BankText>{t("incomingSummary", { name: r.requestedByName })}</BankText>
            <BankButton label={t("viewLabel")} onPress={() => router.push({ pathname: "/organization/request/[id]", params: { id: r.id } })} />
          </BankCard>
        ))}

        <View ref={orgsRef} collapsable={false} style={styles.stack}>
          {loading && (
            <BankCard>
              <Skeleton width="60%" height={16} />
              <Skeleton width="85%" height={12} />
            </BankCard>
          )}
          {failed && (
            <BankCard>
              <BankText size="strong">{t("couldntLoadApplications")}</BankText>
              <BankButton label={t("tryAgain")} onPress={load} />
            </BankCard>
          )}
          {orgs.length > 0 && <BankText size="section">{t("yourOrganizations")}</BankText>}
          {orgs.map((o, i) => {
            const line = orgLine(o);
            const stands = standingView(o);
            const left = daysUntil(o.mainBranch?.licence.expiryDate);
            const warning = stands.noteKey ? t(stands.noteKey) : left !== null && left <= 60 ? t("licenceDaysLeft", { n: Math.max(0, left) }) : "";
            return (
              <BankCard key={o.id}>
                <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
                  <OrgInitials name={o.name} slate={i % 2 === 1} />
                  <View style={{ flex: 1, gap: 1 }}>
                    <BankText size="strong">{o.name}</BankText>
                    <BankText>
                      {line.branch ? t("orgRoleAtBranch", { role: t(line.roleKey as "roleOwner"), branch: line.branch }) : line.more && line.roleKey !== "rolesDiffer" ? t("orgRoleBranches", { role: t(line.roleKey as "roleOwner"), n: line.more }) : t(line.roleKey as "roleOwner")}
                    </BankText>
                  </View>
                  <BankButton label={t("openLabel")} accessibilityLabel={`${t("openLabel")}, ${o.name}`} onPress={() => openOrg(o)} />
                </View>
                {!!warning && <BankText color={c.maroonInk}>{warning}</BankText>}
              </BankCard>
            );
          })}
          {shownApps.length > 0 && <BankText size="section">{t("yourApplications")}</BankText>}
          {shownApps.map((a) => <ApplicationCard key={a.id} app={a} onChanged={load} />)}
          <BankLink icon="plus" label={t("registerOrganization")} onPress={() => router.push("/organization/register")} />
        </View>
      </ScrollView>
      <CoachMarks
        active={apps !== null}
        screen="org-home"
        scroller={coachScroll.scroller}
        steps={[
          { title: appText("coachOrgFindTitle"), description: appText("coachOrgFindBody"), target: findRef },
          { title: appText("coachOrgHomeTitle"), description: appText("coachOrgHomeBody"), target: orgsRef },
          { title: appText("coachOrgSwitchTitle"), description: appText("coachOrgSwitchBody"), target: switchRef },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: "center", gap: 12, paddingHorizontal: 16, paddingBottom: 4 },
  bell: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  dot: { position: "absolute", top: 9, right: 10, width: 11, height: 11, borderRadius: 6, borderWidth: 2 },
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 20 },
  stack: { gap: 16 },
});
