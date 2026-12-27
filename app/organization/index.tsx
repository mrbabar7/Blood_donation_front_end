import React, { useCallback, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  RefreshControl,
  StyleSheet,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import RequireAuth from "../../src/components/RequireAuth";
import {
  Card,
  LargeButton,
  SectionLabel,
  SmallButton,
  StatusPill,
} from "../../src/components/DesignKit";
import Skeleton from "../../src/components/Skeleton";
import { useLanguage } from "../../src/context/LanguageContext";
import { useFeatureFlag } from "../../src/context/FeatureFlagContext";
import CoachMarks from "../../src/components/CoachMarks";
import { useCoachScroll } from "../../src/hooks/useCoachScroll";
import Icon from "../../src/components/Icon";
import { useDesign } from "../../src/theme/redesign";
import { textStyle } from "../../src/theme/typography";
import { useAlert } from "../../src/context/AlertContext";
import { useRole } from "../../src/context/RoleContext";
import { useOrgText } from "../../src/i18n/organizationTranslations";
import {
  organizationsApi,
  workspaceApi,
  OrganizationApplication,
  OrganizationRequest,
  TeamInvitation,
  WorkspaceOrganization,
  OrganizationType,
} from "../../src/api/organizations";
import { accessSummary, daysUntil, requestMeta, roleLabelKey, standingView } from "../../src/organizations/workspace";
import ModeSwitch from "../../src/components/ModeSwitch";
import { BLOOD_FORM, errorMessage, formatWhen, statusMeta } from "../../src/organizations/wizard";

const MAX_OPEN = 3;

function formatDay(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

// Other Services home: the person's organizations, invitations and registration applications.
function OtherServicesHome() {
  const d = useDesign();
  const { t, tt, isRTL } = useOrgText();
  const router = useRouter();
  const alert = useAlert();
  const insets = useSafeAreaInsets();
  // Admins can pause new registrations; drafts and organizations already here stay usable.
  const registrationOpen = useFeatureFlag("directory_registration");
  const [apps, setApps] = useState<OrganizationApplication[] | null>(null);
  const [orgs, setOrgs] = useState<WorkspaceOrganization[]>([]);
  const [incoming, setIncoming] = useState<OrganizationRequest[]>([]);
  const [invitations, setInvitations] = useState<TeamInvitation[]>([]);
  const [answering, setAnswering] = useState("");
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const { t: appText } = useLanguage();
  const switchCoachRef = useRef<View>(null);
  const listCoachRef = useRef<View>(null);
  const findCoachRef = useRef<View>(null);
  const coachScroll = useCoachScroll();
  const [bloodForm, setBloodForm] = useState(false); // the server has the new blood bank form on
  const [starting, setStarting] = useState<"" | OrganizationType>("");
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  const load = useCallback(async () => {
    try {
      // The workspace and incoming transfers are extras: the page still works without them.
      const [list, mine, offers, invites, config] = await Promise.all([
        organizationsApi.list(),
        workspaceApi.organizations().catch(() => null),
        workspaceApi.incoming().catch(() => null),
        workspaceApi.myInvitations().catch(() => null),
        organizationsApi.config().catch(() => null),
      ]);
      if (config) setBloodForm(!!config.bloodBank);
      if (invites) setInvitations(invites);
      setApps(list);
      if (mine) setOrgs(mine);
      if (offers) setIncoming(offers);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const start = async (type: OrganizationType) => {
    if (starting) return;
    setStarting(type);
    try {
      const app = await organizationsApi.create(type);
      router.push({ pathname: "/organization/apply/[id]", params: { id: app.id } });
    } catch (err) {
      alert(t("couldntStartApplication"), errorMessage(err, t("tryAgain")));
    } finally {
      setStarting("");
    }
  };

  const open = (app: OrganizationApplication) => {
    if (app.status === "draft")
      router.push({ pathname: "/organization/apply/[id]", params: { id: app.id } });
    else
      router.push({ pathname: "/organization/application/[id]", params: { id: app.id } });
  };

  const discard = (app: OrganizationApplication) => {
    alert(t("discardTitle"), t("discardBody"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("discardDraft"),
        style: "destructive",
        onPress: async () => {
          try {
            await organizationsApi.discard(app.id);
            setApps((prev) => (prev ?? []).filter((a) => a.id !== app.id));
          } catch (err) {
            alert(t("couldntDiscard"), errorMessage(err, t("tryAgain")));
          }
        },
      },
    ]);
  };

  // Counted the way the server counts open applications.
  const openCount = (apps ?? []).filter((a) =>
    ["draft", "submitted", "in_review", "changes_requested"].includes(a.status),
  ).length;

  const summary = (app: OrganizationApplication) => {
    const video = app.review?.video;
    if ((app.status === "submitted" || app.status === "in_review") && video?.status === "scheduled" && video.scheduledAt)
      return t("videoOnTemplate", { date: formatWhen(video.scheduledAt) });
    if (app.status === "submitted")
      return t("submittedOnTemplate", { date: formatDay(app.resubmittedAt || app.submittedAt) });
    if (app.status === "in_review")
      return t("inReviewSinceTemplate", { date: formatDay(app.resubmittedAt || app.submittedAt) });
    if (app.status === "changes_requested") return t("changesRequestedSummary");
    const standing = app.type === "bloodbank" ? app.review?.standing : null;
    if (app.status === "approved" && standing === "licence_expired") return t("licenceExpiredSummary");
    if (app.status === "approved" && standing === "paused") return t("pausedSummary");
    if (app.status === "approved" && app.form === BLOOD_FORM && app.review?.organizationStatus !== "suspended") return t("approvedSummaryBlood");
    if (app.status === "approved")
      return app.review?.organizationStatus === "suspended" ? t("suspendedSummary") : tt("approvedSummary", app.type);
    if (app.status === "rejected") return t("rejectedSummary");
    if (app.status === "withdrawn")
      return t("withdrawnOnTemplate", { date: formatDay(app.withdrawnAt) });
    const n = app.missing.length;
    return n === 0 ? t("readyToSubmit") : n === 1 ? t("oneItemLeft") : t("itemsLeftTemplate", { n });
  };

  const [chosen, setChosen] = useState<OrganizationType>("bloodbank");
  const needs: string[] = [
    tt("needLicence", chosen),
    t("needRegistration"),
    t("needCnic"),
    t("needAuthorization"),
    t("needBranch"),
    ...(chosen === "bloodbank" && bloodForm ? [t("needComponents")] : []),
  ];

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 12,
            backgroundColor: d.surface,
            borderBottomColor: d.divider,
            flexDirection: rowDir,
          },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: d.ink, textAlign: align }]}>
            {t("servicesModeTitle")}
          </Text>
          <Text style={[styles.subtitle, { color: d.text2, textAlign: align }]}>
            {t("servicesModeSubtitle")}
          </Text>
        </View>
      </View>
      <View ref={switchCoachRef} collapsable={false} style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4 }}>
        <ModeSwitch />
      </View>

      <ScrollView
        {...coachScroll.props}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
      >
        <View ref={listCoachRef} collapsable={false}>
        {apps === null && !failed ? (
          [0, 1].map((i) => (
            <Card key={i} style={styles.card}>
              <Skeleton width="60%" height={16} style={{ marginBottom: 10 }} />
              <Skeleton width="85%" height={12} style={{ marginBottom: 8 }} />
              <Skeleton width={100} height={24} />
            </Card>
          ))
        ) : failed && apps === null ? (
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>
              {t("couldntLoadApplications")}
            </Text>
            <SmallButton
              label={t("tryAgain")}
              onPress={load}
              style={{ marginTop: 12, alignSelf: isRTL ? "flex-end" : "flex-start" }}
            />
          </Card>
        ) : apps && apps.length === 0 && orgs.length === 0 && incoming.length === 0 && invitations.length === 0 ? (
          <Card style={styles.card}>
            <Text style={[styles.heroTitle, { color: d.ink, textAlign: align }]}>
              {t("registerServiceTitle")}
            </Text>
            <Text style={[styles.body, { color: d.text2, textAlign: align }]}>
              {tt("registerBloodBankBody", chosen)}
            </Text>
            <View style={{ gap: 10, marginTop: 14 }}>
              {(["bloodbank", "ambulance", "hospital"] as const).map((type) => {
                const on = chosen === type;
                return (
                  <Pressable
                    key={type}
                    onPress={() => setChosen(type)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    style={[styles.typeOption, { flexDirection: rowDir, borderColor: on ? d.teal : d.border, backgroundColor: on ? d.tealTint : d.surface }]}
                  >
                    <View style={[styles.typeTile, { backgroundColor: d.redTint }]}>
                      {type === "ambulance" ? <Icon name="car-outline" size={22} color={d.red} /> : type === "hospital" ? <Icon symbol="apartment" size={22} color={d.red} /> : <Icon symbol="bloodtype" size={22} color={d.red} />}
                    </View>
                    <View style={[{ flex: 1 }, isRTL ? { marginRight: 12 } : { marginLeft: 12 }]}>
                      <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{tt("orgTypeBloodBank", type)}</Text>
                      <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{tt("typeBloodBankDesc", type)}</Text>
                    </View>
                    <Icon symbol={on ? "checkCircle" : "taskAlt"} size="medium" color={on ? d.teal : d.muted} />
                  </Pressable>
                );
              })}
            </View>
            <Text style={[styles.needTitle, { color: d.ink, textAlign: align }]}>
              {t("whatYouNeed")}
            </Text>
            {needs.map((line) => (
              <View key={line} style={[styles.needRow, { flexDirection: rowDir }]}>
                <Icon symbol="checkCircle" size={18} tone="active" />
                <Text
                  style={[
                    styles.needText,
                    { color: d.text2, textAlign: align },
                    isRTL ? { marginRight: 8 } : { marginLeft: 8 },
                  ]}
                >
                  {line}
                </Text>
              </View>
            ))}
            <Text style={[styles.note, { color: d.muted, textAlign: align }]}>
              {t("punjabOnlyNote")} {t("saveAnytimeNote")}
            </Text>
            {registrationOpen ? (
              <LargeButton
                label={t("startApplication")}
                onPress={() => start(chosen)}
                loading={starting === chosen}
                style={{ marginTop: 16 }}
              />
            ) : (
              <Text style={[styles.body, { color: d.ink, textAlign: align }]}>{t("registrationPaused")}</Text>
            )}
          </Card>
        ) : (
          <>
            {invitations.map((inv) => (
              <Card key={inv.id} style={[styles.card, { borderColor: d.teal, borderWidth: 1 }]}>
                <View style={[styles.appTop, { flexDirection: rowDir }]}>
                  <Icon symbol="groups" size="medium" color={d.teal} />
                  <Text style={[styles.cardTitle, { color: d.ink, flex: 1, textAlign: align }]} numberOfLines={2}>
                    {t("inviteCardTitle", { org: inv.organizationName })}
                  </Text>
                </View>
                <Text style={[styles.body, { color: d.text2, textAlign: align }]}>
                  {inv.branchRoles?.length
                    ? t("inviteCardRoles", { name: inv.invitedByName, roles: accessSummary(inv, inv.branchIds.map((id, i) => ({ id, name: inv.branchNames?.[i] ?? "" })), "", (r) => t(roleLabelKey(r)), ", ") })
                    : t("inviteCardBody", { name: inv.invitedByName, role: t(roleLabelKey(inv.role)) })}
                  {!inv.branchRoles?.length && inv.branchNames && inv.branchNames.length ? ` ${t("atBranches", { names: inv.branchNames.join(", ") })}` : ""}
                </Text>
                <View style={[styles.actions, { flexDirection: rowDir }]}>
                  <SmallButton
                    label={t("decline")}
                    variant="dangerOutline"
                    loading={answering === `decline:${inv.id}`}
                    disabled={!!answering}
                    onPress={async () => {
                      setAnswering(`decline:${inv.id}`);
                      try {
                        await workspaceApi.declineInvitation(inv.id);
                        await load();
                      } catch (err) {
                        alert(t("couldntDecline"), errorMessage(err, t("tryAgain")));
                      } finally {
                        setAnswering("");
                      }
                    }}
                  />
                  <SmallButton
                    label={t("acceptInvite")}
                    variant="primary"
                    loading={answering === `accept:${inv.id}`}
                    disabled={!!answering}
                    onPress={async () => {
                      setAnswering(`accept:${inv.id}`);
                      try {
                        const r = await workspaceApi.acceptInvitation(inv.id);
                        await load();
                        router.push({ pathname: "/organization/org/[orgId]", params: { orgId: r.organizationId } });
                      } catch (err) {
                        alert(t("couldntAccept"), errorMessage(err, t("tryAgain")));
                        load();
                      } finally {
                        setAnswering("");
                      }
                    }}
                  />
                </View>
              </Card>
            ))}
            {incoming.map((r) => (
              <Pressable
                key={r.id}
                onPress={() => router.push({ pathname: "/organization/request/[id]", params: { id: r.id } })}
                accessibilityRole="button"
                style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}
              >
                <Card style={[styles.card, { borderColor: d.red, borderWidth: 1 }]}>
                  <View style={[styles.appTop, { flexDirection: rowDir }]}>
                    <Icon symbol="swapHoriz" size="medium" color={d.red} />
                    <Text style={[styles.cardTitle, { color: d.ink, flex: 1, textAlign: align }]} numberOfLines={2}>
                      {t("incomingTitle", { org: r.organizationName })}
                    </Text>
                    <StatusPill {...(() => { const m = requestMeta(r.status, true); return { kind: m.kind, icon: m.icon, label: t(m.labelKey) }; })()} />
                  </View>
                  <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t("incomingSummary", { name: r.requestedByName })}</Text>
                </Card>
              </Pressable>
            ))}
            {orgs.length > 0 && <SectionLabel style={styles.section}>{t("yourOrganizations")}</SectionLabel>}
            {orgs.map((o) => {
              const left = daysUntil(o.mainBranch?.licence.expiryDate);
              const stands = standingView(o);
              return (
                <Pressable
                  key={o.id}
                  onPress={() => router.push({ pathname: "/organization/org/[orgId]", params: { orgId: o.id } })}
                  accessibilityRole="button"
                  style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}
                >
                  <Card style={styles.card}>
                    <View style={[styles.appTop, { flexDirection: rowDir }]}>
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{o.name}</Text>
                        <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
                          {tt("orgTypeBloodBank", o.type)} · {t(o.branchRoles?.length ? "rolesDiffer" : roleLabelKey(o.role))}
                        </Text>
                      </View>
                      <StatusPill kind={stands.pillKind} icon={stands.icon} label={t(stands.labelKey)} />
                    </View>
                    {stands.noteKey ? (
                      <Text style={[styles.body, { color: d.red, textAlign: align }]}>{t(stands.noteKey)}</Text>
                    ) : left !== null && left <= 60 ? (
                      <Text style={[styles.body, { color: d.red, textAlign: align }]}>
                        {t("licenceDaysLeft", { n: Math.max(0, left) })}
                      </Text>
                    ) : null}
                  </Card>
                </Pressable>
              );
            })}
            {(apps ?? []).length > 0 && <SectionLabel style={styles.section}>{t("yourApplications")}</SectionLabel>}
            {(apps ?? []).map((app) => {
              const meta = statusMeta(app.status, app.review?.organizationStatus, app.type === "bloodbank" ? app.review?.standing : null);
              const primary = app.status === "draft" || app.status === "changes_requested";
              const name =
                app.organization.tradingName ||
                app.organization.legalName ||
                tt("untitledBloodBank", app.type);
              return (
                <Pressable
                  key={app.id}
                  onPress={() => open(app)}
                  accessibilityRole="button"
                  style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}
                >
                  <Card style={styles.card}>
                    <View style={[styles.appTop, { flexDirection: rowDir }]}>
                      <View style={{ flex: 1 }}>
                        <Text
                          numberOfLines={1}
                          style={[styles.cardTitle, { color: d.ink, textAlign: align }]}
                        >
                          {name}
                        </Text>
                        <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
                          {tt("orgTypeBloodBank", app.type)}
                        </Text>
                      </View>
                      <StatusPill
                        kind={meta.kind}
                        icon={meta.icon}
                        label={t(meta.labelKey)}
                      />
                    </View>
                    <Text style={[styles.body, { color: d.text2, textAlign: align }]}>
                      {summary(app)}
                    </Text>
                    <View style={[styles.actions, { flexDirection: rowDir }]}>
                      {app.status === "draft" && (
                        <SmallButton
                          label={t("discardDraft")}
                          variant="dangerOutline"
                          onPress={() => discard(app)}
                        />
                      )}
                      <SmallButton
                        label={
                          app.status === "draft"
                            ? t("continueLabel")
                            : app.status === "changes_requested"
                              ? t("makeChanges")
                              : t("viewLabel")
                        }
                        variant={primary ? "primary" : "outline"}
                        onPress={() => open(app)}
                      />
                    </View>
                  </Card>
                </Pressable>
              );
            })}
            {registrationOpen &&
              openCount < MAX_OPEN &&
              (["bloodbank", "ambulance", "hospital"] as const).map((type) => (
                <LargeButton
                  key={type}
                  label={tt("newApplication", type)}
                  variant="outline"
                  onPress={() => start(type)}
                  loading={starting === type}
                  disabled={!!starting}
                  icon={<Icon symbol="add" size="medium" tone="active" />}
                  style={{ marginTop: 4, marginBottom: 6 }}
                />
              ))}
          </>
        )}
        </View>

        <Text style={[styles.note, { color: d.muted, textAlign: align, marginTop: 20 }]}>
          {t("otherTypesNote")}
        </Text>

        <Pressable
          ref={findCoachRef}
          onPress={() => router.push("/directories")}
          accessibilityRole="button"
          style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1, marginTop: 16 })}
        >
          <Card style={[styles.linkRow, { flexDirection: rowDir }]}>
            <Icon symbol="search" size="medium" tone="active" />
            <View style={[{ flex: 1 }, isRTL ? { marginRight: 12 } : { marginLeft: 12 }]}>
              <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>
                {t("findServices")}
              </Text>
              <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
                {t("findServicesDesc")}
              </Text>
            </View>
            <View style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}>
              <Icon symbol="chevronRight" size="medium" tone="secondary" />
            </View>
          </Card>
        </Pressable>
      </ScrollView>
      <CoachMarks
        active={apps !== null}
        screen="org-home"
        scroller={coachScroll.scroller}
        steps={[
          { title: appText("coachOrgHomeTitle"), description: appText("coachOrgHomeBody"), target: listCoachRef },
          { title: appText("coachOrgFindTitle"), description: appText("coachOrgFindBody"), target: findCoachRef },
          { title: appText("coachOrgSwitchTitle"), description: appText("coachOrgSwitchBody"), target: switchCoachRef, fixed: true },
        ]}
      />
    </View>
  );
}

export default function OtherServicesHomeScreen() {
  return (
    <RequireAuth redirectTo="/login">
      <OtherServicesHome />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    alignItems: "center",
    gap: 12,
  },
  title: { ...textStyle("h2") },
  subtitle: { ...textStyle("bodySmall"), marginTop: 2 },
  content: { padding: 20 },
  section: { marginBottom: 10 },
  card: { marginBottom: 12, padding: 18 },
  heroTile: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  heroTitle: { ...textStyle("h3") },
  body: { ...textStyle("body"), marginTop: 6 },
  needTitle: { ...textStyle("label", "semibold"), marginTop: 16, marginBottom: 6 },
  needRow: { alignItems: "flex-start", marginTop: 6 },
  needText: { flex: 1, ...textStyle("body") },
  note: { ...textStyle("bodySmall"), marginTop: 14 },
  appTop: { alignItems: "center", gap: 10 },
  cardTitle: { ...textStyle("h3") },
  meta: { ...textStyle("bodySmall"), marginTop: 2 },
  linkRow: { alignItems: "center", padding: 16 },
  typeOption: { alignItems: "center", borderWidth: 1, borderRadius: 14, padding: 12 },
  typeTile: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  actions: { justifyContent: "flex-end", gap: 8, marginTop: 12 },
});
