import React, { useCallback, useState } from "react";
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
} from "../../src/api/organizations";
import { daysUntil, requestMeta, roleLabelKey, suspensionKey } from "../../src/organizations/workspace";
import { leaveServicesMode } from "../../src/organizations/appMode";
import { errorMessage, formatWhen, statusMeta } from "../../src/organizations/wizard";

const MAX_OPEN = 3;

function formatDay(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

// Other Services home: the person's organization workspace. In F1 it holds the
// Blood Bank registration applications; the organization dashboard arrives with F3.
function OtherServicesHome() {
  const d = useDesign();
  const { t, isRTL } = useOrgText();
  const router = useRouter();
  const alert = useAlert();
  const insets = useSafeAreaInsets();
  const { role } = useRole();
  const [apps, setApps] = useState<OrganizationApplication[] | null>(null);
  const [orgs, setOrgs] = useState<WorkspaceOrganization[]>([]);
  const [incoming, setIncoming] = useState<OrganizationRequest[]>([]);
  const [invitations, setInvitations] = useState<TeamInvitation[]>([]);
  const [answering, setAnswering] = useState("");
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [starting, setStarting] = useState(false);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  const load = useCallback(async () => {
    try {
      // The workspace and incoming transfers are extras: the page still works without them.
      const [list, mine, offers, invites] = await Promise.all([
        organizationsApi.list(),
        workspaceApi.organizations().catch(() => null),
        workspaceApi.incoming().catch(() => null),
        workspaceApi.myInvitations().catch(() => null),
      ]);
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

  const switchToDonorSeeker = async () => {
    await leaveServicesMode();
    router.replace(role ? "/(tabs)/home" : "/role-select");
  };

  const start = async () => {
    if (starting) return;
    setStarting(true);
    try {
      const app = await organizationsApi.create("bloodbank");
      router.push({ pathname: "/organization/apply/[id]", params: { id: app.id } });
    } catch (err) {
      alert(t("couldntStartApplication"), errorMessage(err, t("tryAgain")));
    } finally {
      setStarting(false);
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
    if (app.status === "approved")
      return app.review?.organizationStatus === "suspended" ? t("suspendedSummary") : t("approvedSummary");
    if (app.status === "rejected") return t("rejectedSummary");
    if (app.status === "withdrawn")
      return t("withdrawnOnTemplate", { date: formatDay(app.withdrawnAt) });
    const n = app.missing.length;
    return n === 0 ? t("readyToSubmit") : n === 1 ? t("oneItemLeft") : t("itemsLeftTemplate", { n });
  };

  const needs: string[] = [
    t("needLicence"),
    t("needRegistration"),
    t("needCnic"),
    t("needAuthorization"),
    t("needBranch"),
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
        <SmallButton
          label={t("switchToDonorSeeker")}
          icon="swapHoriz"
          onPress={switchToDonorSeeker}
          height={36}
        />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
      >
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
            <View style={[styles.heroTile, { backgroundColor: d.redTint }]}>
              <Icon symbol="bloodtype" size={30} color={d.red} />
            </View>
            <Text style={[styles.heroTitle, { color: d.ink, textAlign: align }]}>
              {t("registerBloodBankTitle")}
            </Text>
            <Text style={[styles.body, { color: d.text2, textAlign: align }]}>
              {t("registerBloodBankBody")}
            </Text>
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
            <LargeButton
              label={t("startApplication")}
              onPress={start}
              loading={starting}
              style={{ marginTop: 16 }}
            />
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
                  {t("inviteCardBody", { name: inv.invitedByName, role: t(roleLabelKey(inv.role)) })}
                  {inv.branchNames && inv.branchNames.length ? ` ${t("atBranches", { names: inv.branchNames.join(", ") })}` : ""}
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
              const suspended = o.status === "suspended";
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
                          {t("orgTypeBloodBank")} · {t(roleLabelKey(o.role))}
                        </Text>
                      </View>
                      <StatusPill kind={suspended ? "warn" : "ok"} icon={suspended ? "warning" : "verified"} label={t(suspended ? "orgStatusSuspended" : "orgStatusApproved")} />
                    </View>
                    {suspended && o.suspension ? (
                      <Text style={[styles.body, { color: d.red, textAlign: align }]}>{t(suspensionKey(o.suspension.code))}</Text>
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
              const meta = statusMeta(app.status, app.review?.organizationStatus);
              const primary = app.status === "draft" || app.status === "changes_requested";
              const name =
                app.organization.tradingName ||
                app.organization.legalName ||
                t("untitledBloodBank");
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
                          {t("orgTypeBloodBank")}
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
            {openCount < MAX_OPEN && (
              <LargeButton
                label={t("newApplication")}
                variant="outline"
                onPress={start}
                loading={starting}
                icon={<Icon symbol="add" size="medium" tone="active" />}
                style={{ marginTop: 4 }}
              />
            )}
          </>
        )}

        <Text style={[styles.note, { color: d.muted, textAlign: align, marginTop: 20 }]}>
          {t("otherTypesNote")}
        </Text>

        <Pressable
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
  actions: { justifyContent: "flex-end", gap: 8, marginTop: 12 },
});
