// The home of Other Services: find a blood bank, ambulance or hospital, open the
// organizations the person works at, and register a new one.
import React, { useCallback, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import AppHeader from "../../src/components/AppHeader";
import CoachMarks from "../../src/components/CoachMarks";
import FadeUp from "../../src/components/FadeUp";
import AppButton from "../../src/components/AppButton";
import { HOME_GAP, HOME_PAGE } from "../../src/components/HomeKit";
import WelcomeCard from "../../src/components/WelcomeCard";
import { useAlert } from "../../src/context/AlertContext";
import { useLanguage } from "../../src/context/LanguageContext";
import { useCoachScroll } from "../../src/hooks/useCoachScroll";
import { useSearchPlace } from "../../src/hooks/useSearchPlace";
import { useOrgText } from "../../src/i18n/organizationTranslations";
import { applicationsChanged, organizationsApi, workspaceApi, type OrganizationApplication, type OrganizationRequest, type TeamInvitation, type WorkspaceOrganization } from "../../src/api/organizations";
import { accessSummary, daysUntil, requestMeta, roleLabelKey, standingView } from "../../src/organizations/workspace";
import { errorMessage } from "../../src/organizations/wizard";
import { mustChoose, orgLine } from "../../src/organizations/workplaces";
import ApplicationCard from "../../src/organizations/ApplicationCard";
import { PlaceSheet } from "../../src/organizations/PlaceRow";
import ServiceCards from "../../src/organizations/ServiceCards";
import { AppGreen, BankButton, BankCard, BankPill, BankText, LineIcon, LoadingCards, OrgInitials, useBankLook } from "../../src/organizations/BankKit";

// Closed applications are on the registration page.
const SHOWN = ["draft", "submitted", "in_review", "changes_requested", "rejected"];

export default function OtherServicesHome() {
  return (
    <AppGreen.Provider value>
      <ServicesHome />
    </AppGreen.Provider>
  );
}

function ServicesHome() {
  const { c, row } = useBankLook();
  const { t } = useOrgText();
  const { t: appText } = useLanguage();
  const router = useRouter();
  const alert = useAlert();
  const [apps, setApps] = useState<OrganizationApplication[] | null>(null);
  const [orgs, setOrgs] = useState<WorkspaceOrganization[]>([]);
  const [incoming, setIncoming] = useState<OrganizationRequest[]>([]);
  const [invitations, setInvitations] = useState<TeamInvitation[]>([]);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const place = useSearchPlace();
  const [choosing, setChoosing] = useState(false);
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
      // What was here before a registration was started, changed or sent isn't true any more.
      if (applicationsChanged()) setApps(null);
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
      <AppHeader />
      <ScrollView
        {...coachScroll.props}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        <WelcomeCard
          ref={switchRef}
          line={place.label ? t("placeNear", { place: place.label }) : place.ready ? t("placeNotChosen") : null}
          place={{ label: t(place.label ? "placeChange" : "placeChoose"), accessibilityLabel: t("placeChangeLabel"), onPress: () => setChoosing(true), testID: "services-place" }}
        />
        <FadeUp duration={320} style={{ gap: HOME_GAP }}>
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
            <BankButton label={t("viewLabel")} onPress={() => router.push({ pathname: "/organization/request/[id]", params: { id: r.id, type: r.organizationType || "other" } })} />
          </BankCard>
        ))}

        <View ref={orgsRef} collapsable={false} style={styles.stack}>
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
          {(loading || shownApps.length > 0 || (!failed && !orgs.length)) && <BankText size="section">{t("yourApplications")}</BankText>}
          {loading && <LoadingCards count={2} />}
          {!loading && !failed && !shownApps.length && !orgs.length && <BankText>{t("noApplicationsYet")}</BankText>}
          {shownApps.map((a) => <ApplicationCard key={a.id} app={a} onChanged={load} />)}
          <AppButton variant="outline" adornment={<LineIcon name="plus" size={19} color={c.maroonInk} />} label={t("registerOrganization")} onPress={() => router.push("/organization/register")} />
        </View>
        </FadeUp>
      </ScrollView>
      {choosing && <PlaceSheet onClose={() => setChoosing(false)} />}
      <CoachMarks
        active={apps !== null}
        screen="org-home"
        scroller={coachScroll.scroller}
        steps={[
          { id: "find", title: appText("coachOrgFindTitle"), description: appText("coachOrgFindBody"), target: findRef },
          { id: "organizations", title: appText("coachOrgHomeTitle"), description: appText("coachOrgHomeBody"), target: orgsRef },
          { id: "switch", title: appText("coachOrgSwitchTitle"), description: appText("coachOrgSwitchBody"), target: switchRef },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { ...HOME_PAGE, gap: HOME_GAP },
  stack: { gap: 12 },
});
