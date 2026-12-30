// The two pages of a blood bank that share one screen: Today, for the work at hand, and More,
// for the team, the branches, the licence and everything else.
import React, { useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import CoachMarks from "../components/CoachMarks";
import { Toggle } from "../components/DesignKit";
import { useLanguage } from "../context/LanguageContext";
import { useCoachScroll } from "../hooks/useCoachScroll";
import { InBloodBank } from "../theme/redesign";
import type { ActivityItem, Dashboard, DashboardAlert, OrganizationRequest } from "../api/organizations";
import BankBar from "./BankBar";
import BankBell from "./BankBell";
import { BankSheetPick, useFullDay } from "./BankFormParts";
import { BankButton, BankCard, BankPill, BankRow, BankText, LineIcon, OrgInitials, useBankLook, PAGE_END, type BankTone, type LineIconName } from "./BankKit";
import { BankField, BankNote } from "./BankParts";
import BankToday from "./BankToday";
import { useStockText } from "./BloodStockParts";
import { activityView, agoView, can, requestMeta, requestTypeKey, roleLabelKey, standingView } from "./workspace";

export type TransferForm = {
  open: boolean;
  setOpen: (v: boolean) => void;
  contact: string;
  setContact: (v: string) => void;
  note: string;
  setNote: (v: string) => void;
  stays: boolean;
  setStays: (v: boolean) => void;
  errors: Record<string, string>;
  ask: () => void;
};

export default function BankHome({ page, dash, requests, branchId, reload, busy, transfer, feed, onBranch, onRefresh, onAlert, onMoreActivity, onRenew, renewalOf, openRequest, onLeave }: {
  page: "today" | "more";
  dash: Dashboard;
  requests: OrganizationRequest[];
  branchId: string | null;
  reload: number;
  busy: string;
  /** Only the owner can hand the bank over, one transfer at a time. */
  transfer: TransferForm | null;
  feed: { items: ActivityItem[]; hasMore: boolean };
  onBranch: (id: string | null) => void;
  onRefresh: () => Promise<void>;
  onAlert: (a: DashboardAlert) => (() => void) | undefined;
  onMoreActivity: () => void;
  onRenew: (branchId: string) => void;
  renewalOf: (branchId: string) => OrganizationRequest | undefined;
  openRequest: (id: string, branchId?: string | null) => void;
  onLeave: () => void;
}) {
  const { c, row, isRTL } = useBankLook();
  const { t } = useStockText();
  const { t: appText } = useLanguage();
  const fullDay = useFullDay();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const coachScroll = useCoachScroll();
  const barRef = useRef<View>(null);
  const attentionRef = useRef<View>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [choosing, setChoosing] = useState(false);

  const org = dash.organization;
  const orgId = org.id;
  const you = { permissions: dash.you.permissions };
  const several = dash.branches.length > 1;
  const branchName = (id?: string | null) => dash.branches.find((b) => b.id === id)?.name ?? "";
  const shown = branchId ? dash.branches.filter((b) => b.id === branchId) : dash.branches;
  const place = [branchId || !several ? shown[0]?.name : t("allBranches"), t(roleLabelKey(dash.you.role))].filter(Boolean).join(isRTL ? "، " : ", ");
  const stands = standingView(org);
  const branchParam = branchId || dash.you.branchIds[0];
  const ago = (iso: string) => {
    const a = agoView(iso);
    return a ? t(a.key, { n: a.n }) : "";
  };
  const links: { label: string; text: string; icon: LineIconName; onPress: () => void }[] = [
    { label: t("teamTitle"), text: t("moreTeamText"), icon: "person", onPress: () => router.push({ pathname: "/organization/team/[orgId]", params: { orgId } }) },
    { label: t("branchesTitle"), text: t("moreBranchesText"), icon: "pin", onPress: () => router.push({ pathname: "/organization/branches/[orgId]", params: { orgId } }) },
    ...(can(you, "org.edit") ? [{ label: t("requestTimes"), text: t("moreTimesText"), icon: "clock" as const, onPress: () => router.push({ pathname: "/organization/request-times/[orgId]", params: { orgId, ...(branchParam ? { branchId: branchParam } : {}) } }) }] : []),
    ...(can(you, "reports.view") ? [{ label: t("reportTitle"), text: t("moreReportText"), icon: "list" as const, onPress: () => router.push({ pathname: "/organization/bank-report/[orgId]", params: { orgId, ...(branchId ? { branchId } : {}) } }) }] : []),
  ];
  const licencePill = (days: number): { tone: BankTone; label: string } =>
    days < 0 ? { tone: "maroon", label: t("licenceOver") } : days <= 60 ? { tone: "amber", label: t("licencePillDays", { n: days }) } : { tone: "good", label: t("licenceValid") };
  const requestTone = (status: string): BankTone => ({ draft: "amber", awaiting_acceptance: "amber", submitted: "info", approved: "good", rejected: "maroon" } as Record<string, BankTone>)[status] ?? "plain";

  const more = (
    <>
      <BankCard style={{ gap: 14 }}>
        {links.map((l) => <BankRow key={l.label} icon={l.icon} tone="maroon" title={l.label} text={l.text} onPress={l.onPress} />)}
      </BankCard>

      <BankText size="section">{t("licenceSection")}</BankText>
      {shown.map((b) => {
        const renewal = renewalOf(b.id);
        const pill = licencePill(b.licence.daysLeft);
        return (
          <BankCard key={b.id}>
            <View style={{ flexDirection: row, alignItems: "flex-start", gap: 12 }}>
              <View style={{ flex: 1, gap: 1 }}>
                <BankText size="strong">{b.licence.number}</BankText>
                <BankText>{b.name}</BankText>
              </View>
              <BankPill tone={pill.tone} label={pill.label} />
            </View>
            <BankText>{b.licence.daysLeft < 0 ? t("licenceExpiredOn", { date: fullDay(b.licence.expiryDate) }) : t("licenceExpiresIn", { date: fullDay(b.licence.expiryDate), n: b.licence.daysLeft })}</BankText>
            {renewal ? (
              <BankButton label={t("viewRenewal")} onPress={() => openRequest(renewal.id, b.id)} />
            ) : can(you, "licence.renew") ? (
              <BankButton label={t("renewLicence")} kind={b.licence.daysLeft <= 60 ? "primary" : "outline"} loading={busy === "renewal"} onPress={() => onRenew(b.id)} />
            ) : null}
          </BankCard>
        );
      })}

      {requests.length > 0 && (
        <>
          <BankText size="section">{t("requestsTitle")}</BankText>
          {requests.map((r) => (
            <Pressable key={r.id} onPress={() => openRequest(r.id, r.branchId)} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
              <BankCard>
                <View style={{ flexDirection: row, alignItems: "flex-start", gap: 12 }}>
                  <View style={{ flex: 1, gap: 1 }}>
                    <BankText size="strong">{t(requestTypeKey(r.type))}</BankText>
                    <BankText>{r.type === "ownership_transfer" && r.targetName ? t("toPersonTemplate", { name: r.targetName }) : [several ? branchName(r.branchId) : "", r.data.number].filter(Boolean).join(", ")}</BankText>
                  </View>
                  <BankPill tone={requestTone(r.status)} label={t(requestMeta(r.status, r.youAreNewOwner).labelKey)} />
                </View>
              </BankCard>
            </Pressable>
          ))}
        </>
      )}

      {transfer && (
        <BankCard>
          <BankText size="card">{t("transferTitle")}</BankText>
          <BankText>{t("transferBody")}</BankText>
          {!transfer.open ? (
            <BankButton label={t("transferOwnership")} onPress={() => transfer.setOpen(true)} />
          ) : (
            <>
              <BankField label={t("newOwnerContact")} value={transfer.contact} onChangeText={transfer.setContact} autoCapitalize="none" keyboardType="email-address" error={transfer.errors.contact} maxLength={120} />
              <BankField label={t("transferNote")} value={transfer.note} onChangeText={transfer.setNote} multiline maxLength={500} />
              <View style={{ flexDirection: row, alignItems: "center", gap: 12, minHeight: 44 }}>
                <BankText size="place" style={{ flex: 1 }}>{t("stayAsManager")}</BankText>
                <InBloodBank><Toggle value={transfer.stays} onChange={transfer.setStays} /></InBloodBank>
              </View>
              <View style={{ flexDirection: row, gap: 12 }}>
                <BankButton kind="plain" label={t("cancel")} onPress={() => transfer.setOpen(false)} style={{ flex: 1 }} />
                <BankButton kind="primary" label={t("sendTransfer")} disabled={transfer.contact.trim().length < 5} loading={busy === "transfer"} onPress={transfer.ask} style={{ flex: 1 }} />
              </View>
            </>
          )}
        </BankCard>
      )}

      <BankText size="section">{t("recentActivity")}</BankText>
      <BankCard>
        {feed.items.length === 0 && <BankText>{t("noActivity")}</BankText>}
        {feed.items.map((a) => {
          const v = activityView(a);
          return (
            <View key={a.id} style={{ gap: 1 }}>
              <BankText color={c.ink}>{t(v.textKey, v.vars)}</BankText>
              <BankText size="small" color={c.muted}>{[a.branchId && several ? branchName(a.branchId) : "", ago(a.at)].filter(Boolean).join(", ")}</BankText>
            </View>
          );
        })}
        {feed.hasMore && feed.items.length > 0 && <BankButton label={t("showMore")} loading={busy === "activity"} onPress={onMoreActivity} />}
      </BankCard>
      <BankButton kind="plain" label={t("backToServices")} onPress={onLeave} />
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <View style={[styles.header, { flexDirection: row, paddingTop: insets.top + 14, backgroundColor: c.surface, borderBottomColor: c.line }]}>
        <Pressable onPress={() => setChoosing(true)} accessibilityRole="button" accessibilityLabel={`${org.name}, ${place}`} accessibilityHint={t("switchBranch")} style={({ pressed }) => [styles.name, { flexDirection: row, opacity: pressed ? 0.7 : 1 }]}>
          <OrgInitials name={org.name} />
          <View style={{ flexShrink: 1 }}>
            <BankText size="card" accessibilityRole="header" numberOfLines={1}>{org.name}</BankText>
            <BankText size="small" color={c.muted} numberOfLines={1}>{place}</BankText>
          </View>
          <LineIcon name="down" size={18} color={c.muted} />
        </Pressable>
        <BankBell />
      </View>
      <ScrollView
        key={page}
        {...coachScroll.props}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await onRefresh(); setRefreshing(false); }} />}
      >
        {!!stands.noteKey && <BankNote tone="warn" icon="warning" text={[t(stands.noteKey), org.suspension?.code === "admin" ? org.suspension.reason : ""].filter(Boolean).join(" ")} />}
        {page === "today" ? (
          <BankToday orgId={orgId} branchId={branchId} branches={dash.branches} permissions={you.permissions} alerts={dash.alerts.filter((a) => a.code !== "SUSPENDED")} reload={reload} attentionRef={attentionRef} opening={busy === "renewal"} onAlert={onAlert} />
        ) : (
          more
        )}
      </ScrollView>
      <View ref={barRef} collapsable={false}>
        <BankBar orgId={orgId} active={page} branchId={branchId} />
      </View>
      {choosing && (
        <BankSheetPick
          title={t("switchBranch")}
          options={[...(several && !dash.you.branchRoles?.length ? [{ id: "", label: t("allBranches") }] : []), ...dash.branches.map((b) => ({ id: b.id, label: b.name, text: b.city }))]}
          value={branchId ?? (several ? "" : dash.branches[0]?.id ?? "")}
          onSelect={(id) => onBranch(id || null)}
          onClose={() => setChoosing(false)}
        >
          <BankButton kind="plain" label={t("otherWorkplaces")} onPress={() => { setChoosing(false); router.push("/organization/workplaces"); }} />
        </BankSheetPick>
      )}
      <CoachMarks
        active={page === "today"}
        screen="org-bloodbank"
        scroller={coachScroll.scroller}
        steps={[
          { id: "alerts", title: appText("coachOrgAlertsTitle"), description: appText("coachOrgAlertsBody"), target: attentionRef },
          { id: "tools", title: appText("coachOrgToolsTitle"), description: appText("coachOrgToolsBloodBank"), target: barRef, fixed: true, when: can(you, "reservations.view") && can(you, "inventory.view") },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: "center", gap: 8, paddingHorizontal: 16, paddingBottom: 14, borderBottomWidth: 1 },
  name: { flex: 1, alignItems: "center", gap: 10, minHeight: 44 },
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: PAGE_END },
});
