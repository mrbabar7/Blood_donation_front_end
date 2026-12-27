import React, { useCallback, useRef, useState } from "react";
import { View, Text, ScrollView, Pressable, RefreshControl, StyleSheet } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../src/components/RequireAuth";
import {
  Card,
  DetailHeader,
  FormField,
  SectionLabel,
  SmallButton,
  StatusPill,
  Toggle,
} from "../../../src/components/DesignKit";
import CoachMarks from "../../../src/components/CoachMarks";
import { useCoachScroll } from "../../../src/hooks/useCoachScroll";
import { useLanguage } from "../../../src/context/LanguageContext";
import Icon from "../../../src/components/Icon";
import Skeleton from "../../../src/components/Skeleton";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useAlert } from "../../../src/context/AlertContext";
import { useOrgText } from "../../../src/i18n/organizationTranslations";
import { workspaceApi, ActivityItem, Dashboard, DashboardAlert, OrganizationRequest } from "../../../src/api/organizations";
import { errorCode, errorMessage, fieldErrors, isoToDisplayDate } from "../../../src/organizations/wizard";
import {
  STOCK_LEVEL_KEY,
  activityView,
  agoView,
  alertView,
  can,
  isOpenRequest,
  requestMeta,
  requestTypeKey,
  roleLabelKey,
  standingView,
} from "../../../src/organizations/workspace";
import { staffBloodRequestApi, type StaffRequestList } from "../../../src/api/bloodRequests";
import { GroupLabel, useBloodText } from "../../../src/organizations/BloodRequestParts";

// The provider dashboard of a verified organization (F3): standing, what needs attention,
// today's requests, stock, licence, ownership, requests and recent activity. Each
// section shows only what the member's role may see; the server enforces the same.
function DashboardScreen() {
  const d = useDesign();
  const { t, tt, isRTL } = useOrgText();
  const router = useRouter();
  const alert = useAlert();
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const [dash, setDash] = useState<Dashboard | null>(null);
  const [requests, setRequests] = useState<OrganizationRequest[] | null>(null);
  const [blood, setBlood] = useState<StaffRequestList | null>(null);
  const bloodText = useBloodText();
  const [branchId, setBranchId] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed" | "gone">("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState("");
  const [more, setMore] = useState<{ items: ActivityItem[]; hasMore: boolean } | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const [contact, setContact] = useState("");
  const [note, setNote] = useState("");
  const [stays, setStays] = useState(true);
  const [transferErrors, setTransferErrors] = useState<Record<string, string>>({});
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  const start = isRTL ? "flex-end" : "flex-start";

  const { t: appText } = useLanguage();
  const actionsCoachRef = useRef<View>(null);
  const tilesCoachRef = useRef<View>(null);
  const alertsCoachRef = useRef<View>(null);
  const coachScroll = useCoachScroll();
  const goHome = () =>
    typeof (router as any).dismissTo === "function" ? (router as any).dismissTo("/organization") : router.replace("/organization");

  const load = useCallback(
    async (branch: string | null = branchId) => {
      try {
        const [first, reqs] = await Promise.all([
          workspaceApi.dashboard(String(orgId), branch),
          workspaceApi.requests(String(orgId)).catch(() => null),
        ]);
        let next = first;
        // With a different role at each branch, the page shows one branch at a time.
        if (!branch && first.you.branchRoles?.length && first.branches.length) {
          branch = first.branches[0].id;
          setBranchId(branch);
          next = await workspaceApi.dashboard(String(orgId), branch);
        }
        setDash(next);
        if (reqs) setRequests(reqs);
        const seesRequests = next.organization.type === "bloodbank" && can(next.you, "reservations.view");
        setBlood(seesRequests ? await staffBloodRequestApi.list(String(orgId), { branchId: branch }).catch(() => null) : null);
        setMore(null);
        setState("ready");
      } catch (err) {
        const code = errorCode(err);
        setState(code === "NOT_FOUND" ? "gone" : "failed");
      }
    },
    [orgId, branchId],
  );

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const pickBranch = (id: string | null) => {
    setBranchId(id);
    load(id);
  };

  const ago = (iso: string | null | undefined) => {
    const a = agoView(iso);
    return a ? t(a.key, { n: a.n }) : "";
  };

  const openRequest = (id: string) => router.push({ pathname: "/organization/request/[id]", params: { id } });
  const openTeam = () => router.push({ pathname: "/organization/team/[orgId]", params: { orgId: String(orgId) } });
  const openBloodRequests = () => router.push({ pathname: "/organization/blood-requests/[orgId]", params: { orgId: String(orgId), ...(branchId ? { branchId } : {}) } });
  const openFleet = (tab?: "drivers") =>
    router.push({ pathname: "/organization/fleet/[orgId]", params: { orgId: String(orgId), ...(tab ? { tab } : {}) } });
  const openDispatch = () => router.push({ pathname: "/organization/dispatch/[orgId]", params: { orgId: String(orgId), ...(branchId ? { branchId } : {}) } });
  const openCare = (tab?: "beds") => router.push({ pathname: "/organization/care/[orgId]", params: { orgId: String(orgId), ...(tab ? { tab } : {}) } });
  const openCareRequests = () =>
    router.push({ pathname: "/organization/care-requests/[orgId]", params: { orgId: String(orgId), ...(branchId ? { branchId } : {}) } });
  const openDrive = () => router.push({ pathname: "/organization/drive/[orgId]", params: { orgId: String(orgId) } });
  const openStock = (branchId?: string | null) =>
    router.push({ pathname: "/organization/stock/[orgId]", params: { orgId: String(orgId), ...(branchId ? { branchId } : {}) } });

  const startRenewal = async (branch?: string | null) => {
    if (!dash || busy) return;
    setBusy("renewal");
    try {
      const r = await workspaceApi.startRenewal(dash.organization.id, branch);
      openRequest(r.id);
    } catch (err) {
      alert(t("couldntStartRequest"), errorMessage(err, t("tryAgain")));
    } finally {
      setBusy("");
    }
  };

  const startTransfer = async () => {
    if (!dash || busy) return;
    setBusy("transfer");
    setTransferErrors({});
    try {
      const r = await workspaceApi.startTransfer(dash.organization.id, { contact: contact.trim(), note: note.trim(), formerOwnerStays: stays });
      setTransferOpen(false);
      setContact("");
      setNote("");
      openRequest(r.id);
    } catch (err) {
      const fields = fieldErrors(err);
      setTransferErrors(fields);
      if (!fields.contact) alert(t("couldntStartRequest"), errorMessage(err, t("tryAgain")));
    } finally {
      setBusy("");
    }
  };

  const loadMore = async () => {
    if (!dash || busy) return;
    const shown = more ? more.items : dash.activity;
    setBusy("activity");
    try {
      const page = await workspaceApi.activity(dash.organization.id, shown[shown.length - 1]?.id);
      setMore({ items: [...shown, ...page.items], hasMore: page.hasMore });
    } catch (err) {
      alert(t("couldntLoadOrganization"), errorMessage(err, t("tryAgain")));
    } finally {
      setBusy("");
    }
  };

  if (state === "failed" || state === "gone")
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("organizationTitle")} onBack={goHome} />
        <Card style={styles.card}>
          <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>
            {state === "gone" ? t("noLongerMember") : t("couldntLoadOrganization")}
          </Text>
          {state === "failed" && <SmallButton label={t("tryAgain")} onPress={() => load()} style={{ marginTop: 12, alignSelf: start }} />}
        </Card>
      </View>
    );

  if (!dash)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("organizationTitle")} onBack={goHome} />
        <View style={styles.content}>
          {[0, 1, 2].map((i) => (
            <Card key={i} style={styles.card}>
              <Skeleton width="55%" height={18} style={{ marginBottom: 10 }} />
              <Skeleton width="85%" height={12} style={{ marginBottom: 8 }} />
              <Skeleton width={120} height={24} />
            </Card>
          ))}
        </View>
      </View>
    );

  const org = dash.organization;
  const you = { permissions: dash.you.permissions };
  const isOwner = dash.you.role === "owner";
  const suspended = org.status === "suspended";
  const stands = standingView(org);
  const branchName = (id?: string | null) => dash.branches.find((b) => b.id === id)?.name ?? "";
  const shownBranches = branchId ? dash.branches.filter((b) => b.id === branchId) : dash.branches;
  const main = dash.branches.find((b) => b.isMain) ?? dash.branches[0];
  const openRenewal = (requests ?? []).find((r) => r.type === "licence_renewal" && isOpenRequest(r.status));
  const openTransfer = (requests ?? []).find((r) => r.type === "ownership_transfer" && isOpenRequest(r.status));
  const mayRenew = can(you, "licence.renew");
  const lowGroups = shownBranches.flatMap((b) => (b.stock ?? []).filter((s) => s.level === "low" || s.level === "none")).length;
  const feed = more ? more.items : dash.activity;
  const feedHasMore = more ? more.hasMore : dash.activity.length >= 8;

  const runAction = (a: DashboardAlert) => {
    const action = alertView(a).action;
    const branch = dash.branches.find((b) => b.id === a.branchId) ?? main;
    if (action === "renew") startRenewal(a.branchId); // the licence of the branch the alert is about
    else if (action === "openRenewal" && openRenewal) openRequest(openRenewal.id);
    else if (action === "stock") openStock(branch?.id);
    else if (action === "team") openTeam();
    else if (action === "dispatch") openDispatch();
    else if (action === "fleet") openFleet();
    else if (action === "drivers") openFleet("drivers");
    else if (action === "careRequests") openCareRequests();
    else if (action === "care") openCare();
    else if (action === "beds") openCare("beds");
  };
  // Buttons appear only for actions this member can take today.
  const actionAllowed = (a: DashboardAlert) => {
    const action = alertView(a).action;
    if (action === "renew") return mayRenew && !openRenewal;
    if (action === "openRenewal") return !!openRenewal;
    if (action === "stock") return can(you, "inventory.view");
    if (action === "team") return can(you, "staff.manage") && !suspended;
    if (action === "dispatch") return can(you, "dispatch.view");
    if (action === "fleet" || action === "drivers") return can(you, "fleet.view");
    if (action === "careRequests") return can(you, "intake.view");
    if (action === "care") return can(you, "departments.manage") && !suspended;
    if (action === "beds") return can(you, "availability.update") && !suspended;
    return false;
  };
  const actionLabel = (a: DashboardAlert) =>
    ({ renew: t("renewLicence"), openRenewal: t("viewRenewal"), stock: t("updateStock"), team: t("inviteSomeone"), dispatch: t("openDispatch"), fleet: t("openFleet"), drivers: t("openDrivers"), careRequests: t("openCareRequests"), care: t("openCare"), beds: t("updateBeds") } as Record<string, string>)[alertView(a).action ?? ""] ?? "";

  const severityColor = (s: DashboardAlert["severity"]) => (s === "critical" ? d.red : s === "warning" ? "#B26A00" : d.muted);
  const levelColor = (level: string) =>
    level === "high" ? { bg: d.okBg, fg: d.okText } : level === "medium" ? { bg: d.tealTint, fg: d.teal } : level === "low" ? { bg: d.warnBg, fg: "#7A4E06" } : { bg: d.redTint, fg: d.red };

  const Tile = ({ label, value, sub, tone, onPress }: { label: string; value: string | number; sub?: string; tone?: string; onPress?: () => void }) => (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? "button" : undefined} style={({ pressed }) => [styles.tileWrap, { opacity: pressed ? 0.9 : 1 }]}>
      <Card style={styles.tile}>
        <Text style={[styles.tileValue, { color: tone ?? d.ink, textAlign: align }]}>{value}</Text>
        <Text style={[styles.meta, { color: d.text2, marginTop: 2, textAlign: align }]} numberOfLines={2}>{label}</Text>
        {sub ? <Text style={[styles.meta, { color: onPress ? d.teal : d.muted, marginTop: 2, textAlign: align }]} numberOfLines={1}>{sub}</Text> : null}
      </Card>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={org.name} subtitle={t(roleLabelKey(dash.you.role))} onBack={goHome} />
      <ScrollView
        {...coachScroll.props}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        keyboardShouldPersistTaps="handled"
      >
        {dash.branches.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: rowDir, gap: 8, paddingBottom: 12 }}>
            {[...(dash.you.branchRoles?.length ? [] : [{ id: null as string | null, name: t("allBranches") }]), ...dash.branches.map((b) => ({ id: b.id as string | null, name: b.name }))].map((b) => {
              const on = branchId === b.id;
              return (
                <Pressable
                  key={b.id ?? "all"}
                  onPress={() => pickBranch(b.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={[styles.chip, { backgroundColor: on ? d.ink : d.surface, borderColor: on ? d.ink : d.border }]}
                >
                  <Text style={[styles.meta, { marginTop: 0, color: on ? d.surface : d.ink }]}>{b.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        <Card style={styles.card}>
          <View style={[styles.row, { flexDirection: rowDir }]}>
            <Text style={[styles.cardTitle, { color: d.ink, flex: 1, textAlign: align }]} numberOfLines={2}>{org.legalName}</Text>
            <StatusPill kind={stands.pillKind} icon={stands.icon} label={t(stands.labelKey)} />
          </View>
          {stands.noteKey ? (
            <View style={[styles.banner, { backgroundColor: d.redTint, flexDirection: rowDir }]}>
              <Icon symbol="warning" size={18} color={d.red} />
              <Text style={[styles.body, { color: d.ink, flex: 1, marginTop: 0, textAlign: align }, isRTL ? { marginRight: 8 } : { marginLeft: 8 }]}>
                {t(stands.noteKey)}
                {org.suspension?.code === "admin" && org.suspension.reason ? ` ${org.suspension.reason}` : ""}
              </Text>
            </View>
          ) : (
            <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
              {shownBranches.every((b) => b.listed) ? tt("listedPublicly", org.type) : tt("hiddenWhileSuspended", org.type)}
            </Text>
          )}
        </Card>

        {dash.alerts.length > 0 && (
          <View ref={alertsCoachRef} collapsable={false}>
            <SectionLabel style={styles.section}>{t("needsAttention")}</SectionLabel>
            <Card style={[styles.card, { paddingVertical: 6 }]}>
              {dash.alerts.map((a, i) => {
                const v = alertView(a);
                const where = a.branchId && dash.branches.length > 1 ? `${branchName(a.branchId)}: ` : "";
                return (
                  <View key={`${a.code}-${a.branchId ?? i}`} style={[styles.alertRow, { flexDirection: rowDir, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: d.divider }]}>
                    <Icon symbol={v.icon as any} size={20} color={severityColor(a.severity)} />
                    <Text style={[styles.body, { color: d.ink, flex: 1, marginTop: 0, textAlign: align }]}>
                      {where}
                      {t(v.textKey as any, v.vars)}
                    </Text>
                    {actionAllowed(a) && (
                      <SmallButton label={actionLabel(a)} height={34} variant={a.severity === "critical" ? "primary" : "outline"} loading={busy === "renewal" && v.action === "renew"} onPress={() => runAction(a)} />
                    )}
                  </View>
                );
              })}
            </Card>
          </View>
        )}

        <View ref={actionsCoachRef} collapsable={false} style={[styles.links, { flexDirection: rowDir }]}>
          <SmallButton label={t("teamTitle")} icon="groups" onPress={openTeam} height={36} />
          <SmallButton label={t("branchesTitle")} icon="apartment" onPress={() => router.push({ pathname: "/organization/branches/[orgId]", params: { orgId: String(orgId) } })} height={36} />
          {can(you, "reservations.view") && <SmallButton label={t("brTitle")} icon="taskAlt" onPress={openBloodRequests} height={36} />}
          {can(you, "inventory.view") && <SmallButton label={t("bloodStockTitle")} icon="bloodtype" onPress={() => openStock(branchId)} height={36} />}
          {org.type === "bloodbank" && can(you, "org.edit") && (
            <SmallButton label={t("requestTimes")} icon="schedule" onPress={() => router.push({ pathname: "/organization/request-times/[orgId]", params: { orgId: String(orgId), ...(branchId || dash.you.branchIds[0] ? { branchId: branchId || dash.you.branchIds[0] } : {}) } })} height={36} />
          )}
          {can(you, "dispatch.view") && <SmallButton label={t("dispatchTitle")} icon="emergency" onPress={openDispatch} height={36} />}
          {can(you, "fleet.view") && <SmallButton label={t("fleetTitle")} icon="listAlt" onPress={() => openFleet()} height={36} />}
          {can(you, "trips.drive") && <SmallButton label={t("driveTitle")} icon="locationOn" onPress={openDrive} height={36} />}
          {can(you, "departments.view") && <SmallButton label={t("careTitle")} icon="apartment" onPress={() => openCare()} height={36} />}
          {can(you, "intake.view") && <SmallButton label={t("careRequestsTitle")} icon="taskAlt" onPress={openCareRequests} height={36} />}
          {(can(you, "reservations.manage") || can(you, "dispatch.view") || can(you, "trips.drive") || can(you, "intake.view")) && (
            <SmallButton label={t("convStaffInboxTitle" as any)} icon="forum" onPress={() => router.push({ pathname: "/organization/messages/[orgId]", params: { orgId: String(orgId), ...(branchId ? { branchId } : {}) } } as any)} height={36} />
          )}
        </View>

        <View ref={tilesCoachRef} collapsable={false} style={[styles.tiles, { flexDirection: rowDir }]}>
          {!!blood && <Tile label={t("brTileWaiting")} value={blood.counts.waiting} tone={blood.counts.waiting ? d.red : undefined} sub={t("brOpenList")} onPress={openBloodRequests} />}
          {!!blood && <Tile label={t("brTileHeld")} value={blood.counts.held + blood.counts.ready} sub={t("brReadyCount", { n: blood.counts.ready })} onPress={openBloodRequests} />}
          {shownBranches.some((b) => b.stock) && <Tile label={t("tileLowGroups")} value={lowGroups} tone={lowGroups ? "#B26A00" : undefined} />}
          {dash.trips && <Tile label={t("tileTripsWaiting")} value={dash.trips.waiting} tone={dash.trips.waiting ? d.red : undefined} sub={dash.trips.oldestWaitingAt ? t("oldestTemplate", { ago: ago(dash.trips.oldestWaitingAt) }) : t("openDispatch")} onPress={openDispatch} />}
          {dash.trips && <Tile label={t("tileTripsUnderWay")} value={dash.trips.underWay} sub={t("completedTodayTemplate", { n: dash.trips.completedToday })} onPress={openDispatch} />}
          {dash.fleet && <Tile label={t("tileVehiclesReady")} value={`${dash.fleet.ready}/${dash.fleet.vehicles}`} tone={dash.fleet.vehicles && !dash.fleet.ready ? "#B26A00" : undefined} sub={dash.fleet.unchecked ? t("uncheckedTemplate", { n: dash.fleet.unchecked }) : t("openFleet")} onPress={() => openFleet()} />}
          {dash.fleet && <Tile label={t("tileDriversOnDuty")} value={`${dash.fleet.driversOnDuty}/${dash.fleet.drivers}`} sub={t("openDrivers")} onPress={() => openFleet("drivers")} />}
          {dash.careRequests && <Tile label={t("tileCareWaiting")} value={dash.careRequests.waiting} tone={dash.careRequests.waiting ? d.red : undefined} sub={dash.careRequests.oldestWaitingAt ? t("oldestTemplate", { ago: ago(dash.careRequests.oldestWaitingAt) }) : t("openCareRequests")} onPress={openCareRequests} />}
          {dash.careRequests && <Tile label={t("tileCareAccepted")} value={dash.careRequests.accepted} sub={t("receivedTodayTemplate", { n: dash.careRequests.receivedToday })} onPress={openCareRequests} />}
          {dash.hospital && <Tile label={t("tileBedsFree")} value={`${dash.hospital.bedsFree}/${dash.hospital.bedsTotal}`} tone={dash.hospital.bedsStale || dash.hospital.bedsNotReported ? "#B26A00" : undefined} sub={t("updateBeds")} onPress={() => openCare("beds")} />}
          {dash.hospital && <Tile label={t("tileServicesAccepting")} value={`${dash.hospital.accepting}/${dash.hospital.services}`} sub={t("departmentsCountTemplate", { n: dash.hospital.departments })} onPress={() => openCare()} />}
          <Tile label={t("tileTeam")} value={dash.team.total} sub={t("viewTeam")} onPress={openTeam} />
        </View>

        {!!blood?.items.length && (
          <>
            <SectionLabel style={styles.section}>{t("brWaitingNow")}</SectionLabel>
            <Card style={[styles.card, { paddingVertical: 6 }]}>
              {blood.items.slice(0, 5).map((r, i) => (
                <Pressable key={r.id} onPress={() => router.push({ pathname: "/organization/blood-requests/[orgId]/[requestId]", params: { orgId: String(orgId), requestId: r.id } })} accessibilityRole="button" style={[styles.alertRow, { flexDirection: rowDir, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: d.divider }]}>
                  <GroupLabel group={r.bloodGroup} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.body, { color: d.ink, marginTop: 0, textAlign: align }]}>{bloodText.what(r)}</Text>
                    <Text style={[styles.meta, { color: r.urgency === "urgent" ? d.red : d.text2, marginTop: 2, textAlign: align }]}>
                      {[t(r.urgency === "urgent" ? "brUrgent" : "brPlanned"), dash.branches.length > 1 ? branchName(r.branchId) : "", ago(r.sentAt)].filter(Boolean).join(" · ")}
                    </Text>
                  </View>
                </Pressable>
              ))}
              <SmallButton label={t("brOpenList")} onPress={openBloodRequests} style={{ alignSelf: start, marginVertical: 10 }} />
            </Card>
          </>
        )}

        {shownBranches.some((b) => b.stock) && (
          <>
            <SectionLabel style={styles.section}>{t("stockTitle")}</SectionLabel>
            {shownBranches.map((b) =>
              b.stock ? (
                <Card key={b.id} style={styles.card}>
                  <View style={[styles.row, { flexDirection: rowDir }]}>
                    <Text style={[styles.label, { color: d.ink, flex: 1, marginBottom: 0, textAlign: align }]}>{b.name}</Text>
                    <Text style={[styles.meta, { color: d.muted, marginTop: 0 }]}>
                      {b.stockUpdatedAt ? t("updatedTemplate", { ago: ago(b.stockUpdatedAt) }) : t("stockNotSet")}
                    </Text>
                  </View>
                  <View style={[styles.stockGrid, { flexDirection: rowDir }]}>
                    {b.stock.map((s) => {
                      const c = levelColor(s.level);
                      return (
                        <View key={s.bloodGroup} style={[styles.stockCell, { backgroundColor: c.bg }]} accessibilityLabel={`${s.bloodGroup} ${t(STOCK_LEVEL_KEY[s.level])}`}>
                          <Text style={[styles.groupText, { color: d.ink }]}>{s.bloodGroup}</Text>
                          <Text style={[styles.meta, { color: c.fg, marginTop: 2 }]}>{t(STOCK_LEVEL_KEY[s.level])}</Text>
                        </View>
                      );
                    })}
                  </View>
                  {b.expiringUnits ? (
                    <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{t("expiringShort", { n: b.expiringUnits })}</Text>
                  ) : null}
                  <SmallButton
                    label={t(can(you, "inventory.update") && !suspended ? "updateStock" : "viewStock")}
                    onPress={() => openStock(b.id)}
                    style={{ marginTop: 12, alignSelf: start }}
                  />
                </Card>
              ) : null,
            )}
          </>
        )}

        <SectionLabel style={styles.section}>{t("licenceSection")}</SectionLabel>
        {shownBranches.map((b) => (
          <Card key={b.id} style={styles.card}>
            <View style={[styles.row, { flexDirection: rowDir }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{b.licence.number}</Text>
                <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{b.name}{b.isMain ? ` · ${t("mainBranch")}` : ""}</Text>
              </View>
            </View>
            <Text style={[styles.body, { color: b.licence.daysLeft <= 30 ? d.red : d.text2, textAlign: align }]}>
              {b.licence.daysLeft < 0
                ? t("licenceExpiredOn", { date: isoToDisplayDate(b.licence.expiryDate) })
                : t("licenceExpiresIn", { date: isoToDisplayDate(b.licence.expiryDate), n: b.licence.daysLeft })}
            </Text>
            {b.isMain && (openRenewal ? (
              <SmallButton label={t("viewRenewal")} onPress={() => openRequest(openRenewal.id)} style={{ marginTop: 12, alignSelf: start }} />
            ) : mayRenew ? (
              <SmallButton label={t("renewLicence")} variant={b.licence.daysLeft <= 60 ? "primary" : "outline"} loading={busy === "renewal"} onPress={() => startRenewal(b.id)} style={{ marginTop: 12, alignSelf: start }} />
            ) : null)}
          </Card>
        ))}

        {isOwner && !openTransfer && (
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t("transferTitle")}</Text>
            <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t("transferBody")}</Text>
            {!transferOpen ? (
              <SmallButton label={t("transferOwnership")} onPress={() => setTransferOpen(true)} style={{ marginTop: 12, alignSelf: start }} />
            ) : (
              <View style={{ marginTop: 12 }}>
                <FormField label={t("newOwnerContact")} value={contact} onChangeText={setContact} autoCapitalize="none" keyboardType="email-address" error={transferErrors.contact} maxLength={120} />
                <View style={{ height: 12 }} />
                <FormField label={t("transferNote")} value={note} onChangeText={setNote} multiline maxLength={500} />
                <View style={[styles.row, { flexDirection: rowDir, marginTop: 14 }]}>
                  <Text style={[styles.body, { color: d.ink, flex: 1, marginTop: 0, textAlign: align }]}>{t("stayAsManager")}</Text>
                  <Toggle value={stays} onChange={setStays} />
                </View>
                <View style={[styles.actions, { flexDirection: rowDir }]}>
                  <SmallButton label={t("cancel")} onPress={() => setTransferOpen(false)} />
                  <SmallButton
                    label={t("sendTransfer")}
                    variant="primary"
                    disabled={contact.trim().length < 5}
                    loading={busy === "transfer"}
                    onPress={() =>
                      alert(t("transferConfirmTitle"), t("transferConfirmBody"), [
                        { text: t("cancel"), style: "cancel" },
                        { text: t("sendTransfer"), onPress: startTransfer },
                      ])
                    }
                  />
                </View>
              </View>
            )}
          </Card>
        )}

        {(requests ?? []).length > 0 && (
          <>
            <SectionLabel style={styles.section}>{t("requestsTitle")}</SectionLabel>
            {(requests ?? []).map((r) => {
              const meta = requestMeta(r.status, r.youAreNewOwner);
              return (
                <Pressable key={r.id} onPress={() => openRequest(r.id)} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}>
                  <Card style={styles.card}>
                    <View style={[styles.row, { flexDirection: rowDir }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t(requestTypeKey(r.type))}</Text>
                        <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
                          {r.type === "ownership_transfer" && r.targetName ? t("toPersonTemplate", { name: r.targetName }) : r.data.number || ""}
                        </Text>
                      </View>
                      <StatusPill kind={meta.kind} icon={meta.icon} label={t(meta.labelKey)} />
                    </View>
                  </Card>
                </Pressable>
              );
            })}
          </>
        )}

        <SectionLabel style={styles.section}>{t("recentActivity")}</SectionLabel>
        <Card style={[styles.card, { paddingVertical: 6 }]}>
          {feed.length === 0 ? (
            <Text style={[styles.meta, { color: d.muted, textAlign: align, marginVertical: 10 }]}>{t("noActivity")}</Text>
          ) : (
            feed.map((a, i) => {
              const v = activityView(a);
              return (
                <View key={a.id} style={[styles.feedRow, { borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: d.divider }]}>
                  <Text style={[styles.body, { color: d.ink, marginTop: 0, textAlign: align }]}>{t(v.textKey as any, v.vars)}</Text>
                  <Text style={[styles.meta, { color: d.muted, marginTop: 2, textAlign: align }]}>
                    {a.branchId && dash.branches.length > 1 ? `${branchName(a.branchId)} · ` : ""}
                    {ago(a.at)}
                  </Text>
                </View>
              );
            })
          )}
          {feedHasMore && feed.length > 0 && (
            <SmallButton label={t("showMore")} loading={busy === "activity"} onPress={loadMore} style={{ alignSelf: start, marginVertical: 10 }} />
          )}
        </Card>
      </ScrollView>
      <CoachMarks
        active
        screen={`org-${org.type}`}
        scroller={coachScroll.scroller}
        steps={[
          { title: appText("coachOrgAlertsTitle"), description: appText("coachOrgAlertsBody"), target: alertsCoachRef },
          {
            title: appText("coachOrgToolsTitle"),
            description: appText(org.type === "ambulance" ? "coachOrgToolsAmbulance" : org.type === "hospital" ? "coachOrgToolsHospital" : "coachOrgToolsBloodBank"),
            target: actionsCoachRef,
          },
          { title: appText("coachOrgTilesTitle"), description: appText("coachOrgTilesBody"), target: tilesCoachRef },
        ]}
      />
    </View>
  );
}

export default function OrganizationDashboardScreen() {
  return (
    <RequireAuth redirectTo="/login">
      <DashboardScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  section: { marginTop: 8, marginBottom: 10 },
  card: { marginBottom: 12, padding: 18 },
  row: { alignItems: "center", gap: 10 },
  cardTitle: { ...textStyle("h3") },
  label: { ...textStyle("label", "semibold"), marginBottom: 4 },
  body: { ...textStyle("body"), marginTop: 6 },
  meta: { ...textStyle("bodySmall"), marginTop: 6 },
  banner: { borderRadius: 12, padding: 12, marginTop: 12, alignItems: "flex-start" },
  actions: { justifyContent: "flex-end", gap: 8, marginTop: 14 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 7 },
  alertRow: { alignItems: "center", gap: 10, paddingVertical: 12 },
  tiles: { flexWrap: "wrap", gap: 10, marginBottom: 12 },
  links: { flexWrap: "wrap", gap: 8, marginBottom: 12 },
  tileWrap: { flexGrow: 1, flexBasis: "45%" },
  tile: { padding: 14, flex: 1 },
  tileValue: { ...textStyle("h2") },
  groupText: { ...textStyle("label", "semibold") },
  stockGrid: { flexWrap: "wrap", gap: 8, marginTop: 12 },
  stockCell: { width: "22%", flexGrow: 1, borderRadius: 12, paddingVertical: 10, alignItems: "center" },
  feedRow: { paddingVertical: 10 },
});
