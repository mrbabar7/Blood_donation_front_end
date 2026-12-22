import React, { useCallback, useState } from "react";
import { View, Text, ScrollView, Pressable, RefreshControl, StyleSheet } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../src/components/RequireAuth";
import {
  Card,
  DetailHeader,
  FormField,
  LargeButton,
  SectionLabel,
  SmallButton,
  StatusPill,
  Toggle,
} from "../../../src/components/DesignKit";
import Icon from "../../../src/components/Icon";
import Skeleton from "../../../src/components/Skeleton";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useAlert } from "../../../src/context/AlertContext";
import { useOrgText } from "../../../src/i18n/organizationTranslations";
import { workspaceApi, OrganizationRequest, WorkspaceOrganization } from "../../../src/api/organizations";
import { errorMessage, fieldErrors, isoToDisplayDate } from "../../../src/organizations/wizard";
import {
  can,
  daysUntil,
  isOpenRequest,
  isOwner,
  requestMeta,
  requestTypeKey,
  roleLabelKey,
  suspensionKey,
} from "../../../src/organizations/workspace";

// A verified organization's page in Other Services: its standing, licence, the person's
// role, and licence renewals and ownership transfers. The full provider dashboard (F3)
// builds on this screen.
function OrganizationScreen() {
  const d = useDesign();
  const { t, isRTL } = useOrgText();
  const router = useRouter();
  const alert = useAlert();
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const [org, setOrg] = useState<WorkspaceOrganization | null>(null);
  const [requests, setRequests] = useState<OrganizationRequest[] | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed" | "gone">("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState("");
  const [transferOpen, setTransferOpen] = useState(false);
  const [contact, setContact] = useState("");
  const [note, setNote] = useState("");
  const [stays, setStays] = useState(true);
  const [transferErrors, setTransferErrors] = useState<Record<string, string>>({});
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  const goHome = () =>
    typeof (router as any).dismissTo === "function" ? (router as any).dismissTo("/organization") : router.replace("/organization");

  const load = useCallback(async () => {
    try {
      const list = await workspaceApi.organizations();
      const found = list.find((o) => o.id === String(orgId)) ?? null;
      if (!found) {
        setState("gone");
        return;
      }
      setOrg(found);
      setRequests(await workspaceApi.requests(found.id).catch(() => []));
      setState("ready");
    } catch {
      setState("failed");
    }
  }, [orgId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const openRequest = (id: string) => router.push({ pathname: "/organization/request/[id]", params: { id } });

  const startRenewal = async () => {
    if (!org || busy) return;
    setBusy("renewal");
    try {
      const r = await workspaceApi.startRenewal(org.id);
      openRequest(r.id);
    } catch (err) {
      alert(t("couldntStartRequest"), errorMessage(err, t("tryAgain")));
    } finally {
      setBusy("");
    }
  };

  const startTransfer = async () => {
    if (!org || busy) return;
    setBusy("transfer");
    setTransferErrors({});
    try {
      const r = await workspaceApi.startTransfer(org.id, { contact: contact.trim(), note: note.trim(), formerOwnerStays: stays });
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

  const confirmTransfer = () =>
    alert(t("transferConfirmTitle"), t("transferConfirmBody"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("sendTransfer"), onPress: startTransfer },
    ]);

  if (state === "failed" || state === "gone")
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("organizationTitle")} onBack={goHome} />
        <Card style={styles.card}>
          <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>
            {state === "gone" ? t("noLongerMember") : t("couldntLoadOrganization")}
          </Text>
          {state === "failed" && <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12, alignSelf: isRTL ? "flex-end" : "flex-start" }} />}
        </Card>
      </View>
    );

  if (!org)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("organizationTitle")} onBack={goHome} />
        <Card style={styles.card}>
          <Skeleton width="60%" height={18} style={{ marginBottom: 10 }} />
          <Skeleton width="85%" height={12} style={{ marginBottom: 8 }} />
          <Skeleton width={120} height={24} />
        </Card>
      </View>
    );

  const suspended = org.status === "suspended";
  const expiry = org.mainBranch?.licence.expiryDate;
  const left = daysUntil(expiry);
  const openRenewal = (requests ?? []).find((r) => r.type === "licence_renewal" && isOpenRequest(r.status));
  const openTransfer = (requests ?? []).find((r) => r.type === "ownership_transfer" && isOpenRequest(r.status));
  const mayRenew = can(org, "licence.renew");
  const owner = isOwner(org);

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={org.name} subtitle={t(roleLabelKey(org.role))} onBack={goHome} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        <Card style={styles.card}>
          <View style={[styles.row, { flexDirection: rowDir }]}>
            <Text style={[styles.cardTitle, { color: d.ink, flex: 1, textAlign: align }]} numberOfLines={2}>{org.legalName}</Text>
            <StatusPill kind={suspended ? "warn" : "ok"} icon={suspended ? "warning" : "verified"} label={t(suspended ? "orgStatusSuspended" : "orgStatusApproved")} />
          </View>
          {suspended && org.suspension && (
            <View style={[styles.banner, { backgroundColor: d.redTint, flexDirection: rowDir }]}>
              <Icon symbol="warning" size={18} color={d.red} />
              <Text style={[styles.body, { color: d.ink, flex: 1, marginTop: 0, textAlign: align }, isRTL ? { marginRight: 8 } : { marginLeft: 8 }]}>
                {t(suspensionKey(org.suspension.code))}
                {org.suspension.code === "admin" && org.suspension.reason ? ` ${org.suspension.reason}` : ""}
              </Text>
            </View>
          )}
          <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{t("hiddenWhileSuspended")}</Text>
        </Card>

        {org.mainBranch && (
          <Card style={styles.card}>
            <Text style={[styles.label, { color: d.muted, textAlign: align }]}>{t("licenceSection")}</Text>
            <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{org.mainBranch.licence.number}</Text>
            <Text style={[styles.body, { color: left !== null && left <= 30 ? d.red : d.text2, textAlign: align }]}>
              {left === null
                ? ""
                : left < 0
                  ? t("licenceExpiredOn", { date: isoToDisplayDate(expiry) })
                  : t("licenceExpiresIn", { date: isoToDisplayDate(expiry), n: left })}
            </Text>
            {openRenewal ? (
              <SmallButton label={t("viewRenewal")} onPress={() => openRequest(openRenewal.id)} style={{ marginTop: 12, alignSelf: isRTL ? "flex-end" : "flex-start" }} />
            ) : mayRenew ? (
              <SmallButton
                label={t("renewLicence")}
                variant={left !== null && left <= 60 ? "primary" : "outline"}
                loading={busy === "renewal"}
                onPress={startRenewal}
                style={{ marginTop: 12, alignSelf: isRTL ? "flex-end" : "flex-start" }}
              />
            ) : null}
          </Card>
        )}

        {owner && !openTransfer && (
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t("transferTitle")}</Text>
            <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t("transferBody")}</Text>
            {!transferOpen ? (
              <SmallButton label={t("transferOwnership")} onPress={() => setTransferOpen(true)} style={{ marginTop: 12, alignSelf: isRTL ? "flex-end" : "flex-start" }} />
            ) : (
              <View style={{ marginTop: 12 }}>
                <FormField
                  label={t("newOwnerContact")}
                  value={contact}
                  onChangeText={setContact}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  error={transferErrors.contact}
                  maxLength={120}
                />
                <View style={{ height: 12 }} />
                <FormField label={t("transferNote")} value={note} onChangeText={setNote} multiline maxLength={500} />
                <View style={[styles.row, { flexDirection: rowDir, marginTop: 14 }]}>
                  <Text style={[styles.body, { color: d.ink, flex: 1, marginTop: 0, textAlign: align }]}>{t("stayAsManager")}</Text>
                  <Toggle value={stays} onChange={setStays} />
                </View>
                <View style={[styles.actions, { flexDirection: rowDir }]}>
                  <SmallButton label={t("cancel")} onPress={() => setTransferOpen(false)} />
                  <SmallButton label={t("sendTransfer")} variant="primary" disabled={contact.trim().length < 5} loading={busy === "transfer"} onPress={confirmTransfer} />
                </View>
              </View>
            )}
          </Card>
        )}

        <SectionLabel style={{ marginTop: 8, marginBottom: 10 }}>{t("requestsTitle")}</SectionLabel>
        {requests === null ? (
          <Card style={styles.card}><Skeleton width="70%" height={14} /></Card>
        ) : requests.length === 0 ? (
          <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t("noRequests")}</Text>
        ) : (
          requests.map((r) => {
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
          })
        )}

        <Text style={[styles.meta, { color: d.muted, textAlign: align, marginTop: 16 }]}>{t("dashboardComing")}</Text>
      </ScrollView>
    </View>
  );
}

export default function OrganizationHomeScreen() {
  return (
    <RequireAuth redirectTo="/login">
      <OrganizationScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 40 },
  card: { marginBottom: 12, padding: 18 },
  row: { alignItems: "center", gap: 10 },
  cardTitle: { ...textStyle("h3") },
  label: { ...textStyle("label", "semibold"), marginBottom: 4 },
  body: { ...textStyle("body"), marginTop: 6 },
  meta: { ...textStyle("bodySmall"), marginTop: 6 },
  banner: { borderRadius: 12, padding: 12, marginTop: 12, alignItems: "flex-start" },
  actions: { justifyContent: "flex-end", gap: 8, marginTop: 14 },
});
