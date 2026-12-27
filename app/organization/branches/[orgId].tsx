import React, { useCallback, useState } from "react";
import { View, Text, ScrollView, Pressable, RefreshControl, StyleSheet, Linking } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../src/components/RequireAuth";
import { Card, DetailHeader, FormField, LargeButton, SectionLabel, SmallButton, StatusPill } from "../../../src/components/DesignKit";
import Skeleton from "../../../src/components/Skeleton";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useAlert } from "../../../src/context/AlertContext";
import { useOrgText } from "../../../src/i18n/organizationTranslations";
import { workspaceApi, OrgBranch } from "../../../src/api/organizations";
import { errorCode, errorMessage, fieldErrors, formatClock, isoToDisplayDate } from "../../../src/organizations/wizard";
import { BranchForm, branchFormFrom, branchPayload, daysUntil, requestMeta } from "../../../src/organizations/workspace";
import BranchFields from "../../../src/organizations/BranchFields";

const EDIT_FIELDS: (keyof BranchForm)[] = ["name", "phone", "open24h", "opensAt", "closesAt", "operatingDays"];

// Branches of a verified organization (F5): each branch's standing, licence and hours;
// edit what wasn't verified, close a branch, and add a new one through review.
function BranchesScreen() {
  const d = useDesign();
  const { t, tt, isRTL } = useOrgText();
  const router = useRouter();
  const alert = useAlert();
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const [data, setData] = useState<Awaited<ReturnType<typeof workspaceApi.branches>> | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<BranchForm | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [closing, setClosing] = useState<string | null>(null);
  const [pausing, setPausing] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [type, setType] = useState("");
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  const start = isRTL ? "flex-end" : "flex-start";

  const load = useCallback(async () => {
    try {
      const [next, orgs] = await Promise.all([workspaceApi.branches(String(orgId)), workspaceApi.organizations().catch(() => null)]);
      if (orgs) setType(orgs.find((o) => o.id === String(orgId))?.type ?? "");
      setData(next);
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

  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/organization/org/[orgId]", params: { orgId: String(orgId) } }));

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
      await workspaceApi.updateBranch(String(orgId), b.id, { ...payload, updatedAt: b.updatedAt });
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
      const closed = pause ? (await workspaceApi.pauseBranch(String(orgId), b.id, reason.trim())).requestsClosed : (await workspaceApi.resumeBranch(String(orgId), b.id), 0);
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
  const confirmPause = (b: OrgBranch) =>
    alert(t("pauseBranchTitle", { name: b.name }), t("pauseBranchBody"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("pauseBranch"), style: "destructive", onPress: () => setPause(b, true) },
    ]);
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
            const r = await workspaceApi.closeBranch(String(orgId), b.id, reason.trim());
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
      const r = await workspaceApi.startNewBranch(String(orgId));
      router.push({ pathname: "/organization/request/[id]", params: { id: r.id } });
    } catch (err) {
      alert(t("couldntStartRequest"), errorMessage(err, t("tryAgain")));
    } finally {
      setBusy("");
    }
  };

  if (failed && !data)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("branchesTitle")} onBack={goBack} />
        <Card style={styles.card}>
          <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t("couldntLoadBranches")}</Text>
          <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12, alignSelf: start }} />
        </Card>
      </View>
    );

  const hours = (b: OrgBranch) => (b.open24h ? t("hours24") : `${formatClock(b.openMinutes)} to ${formatClock(b.closeMinutes)}`);

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("branchesTitle")} onBack={goBack} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        {!data ? (
          [0, 1].map((i) => (
            <Card key={i} style={styles.card}>
              <Skeleton width="50%" height={16} style={{ marginBottom: 8 }} />
              <Skeleton width="80%" height={12} />
            </Card>
          ))
        ) : (
          <>
            {data.pendingBranches.map((p) => {
              const meta = requestMeta(p.status);
              return (
                <Pressable key={p.requestId} onPress={() => router.push({ pathname: "/organization/request/[id]", params: { id: p.requestId } })} accessibilityRole="button">
                  <Card style={[styles.card, { borderColor: d.teal, borderWidth: 1 }]}>
                    <View style={[styles.row, { flexDirection: rowDir }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{p.name || t("newBranchUntitled")}</Text>
                        <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{p.city ? `${p.city} · ` : ""}{t("newBranchPending")}</Text>
                      </View>
                      <StatusPill kind={meta.kind} icon={meta.icon} label={t(meta.labelKey)} />
                    </View>
                  </Card>
                </Pressable>
              );
            })}

            {data.branches.map((b) => {
              const left = daysUntil(b.licence.expiryDate);
              const closed = b.status === "closed";
              return (
                <Card key={b.id} style={[styles.card, closed ? { opacity: 0.7 } : null]}>
                  <View style={[styles.row, { flexDirection: rowDir }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{b.name}</Text>
                      <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
                        {b.isMain ? `${t("mainBranch")} · ` : ""}
                        {b.address.city}
                      </Text>
                    </View>
                    <StatusPill
                      kind={closed ? "neutral" : b.listed ? "ok" : "warn"}
                      icon={closed ? "block" : b.listed ? "verified" : b.paused ? "warning" : "visibilityOff"}
                      label={closed ? t("branchClosed") : b.listed ? t("branchListed") : b.paused ? t("branchPaused") : t("branchHidden")}
                    />
                  </View>
                  {editing === b.id && form ? (
                    <View style={{ marginTop: 14 }}>
                      <BranchFields form={form} onChange={setForm} errors={errors} verified={false} />
                      <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t("verifiedFieldsNote")}</Text>
                      <View style={[styles.actions, { flexDirection: rowDir }]}>
                        <SmallButton label={t("cancel")} onPress={() => setEditing(null)} />
                        <SmallButton label={t("save")} variant="primary" loading={busy === `save:${b.id}`} onPress={() => save(b)} />
                      </View>
                    </View>
                  ) : (
                    <>
                      <Text style={[styles.body, { color: d.ink, textAlign: align }]}>{b.address.fullAddress}</Text>
                      <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>
                        {b.phone} · {hours(b)}
                      </Text>
                      <Text style={[styles.meta, { color: left !== null && left <= 30 ? d.red : d.text2, textAlign: align }]}>
                        {t("licenceLine", { number: b.licence.number, date: isoToDisplayDate(b.licence.expiryDate) })}
                      </Text>
                      {!closed && b.pausedByOwner ? <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{t("pausedByOwnerNote", { reason: b.pausedByOwner.reason })}</Text> : null}
                      {!closed && b.pausedByPlatform ? (
                        <Text style={[styles.meta, { color: d.red, textAlign: align }]}>
                          {t("pausedByTeamNote", { reason: b.pausedByPlatform.reason })}
                          {b.pausedByPlatform.stopCollections ? ` ${t("pausedCollectionsNote")}` : ""}
                        </Text>
                      ) : null}
                      {!b.listed && !closed && !b.paused && b.hiddenReason ? <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{b.hiddenReason}</Text> : null}
                      {closed && b.closedReason ? <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t("closedBecause", { reason: b.closedReason })}</Text> : null}
                      <View style={[styles.actions, { flexDirection: rowDir }]}>
                        <SmallButton
                          label={t("openMap")}
                          height={34}
                          onPress={() => Linking.openURL(`https://www.google.com/maps?q=${b.location.latitude},${b.location.longitude}`)}
                        />
                        {b.canClose && closing !== b.id && <SmallButton label={t("closeBranch")} variant="dangerOutline" height={34} onPress={() => { setClosing(b.id); setPausing(null); setReason(""); }} />}
                        {b.canPause && pausing !== b.id && <SmallButton label={t("pauseBranch")} height={34} onPress={() => { setPausing(b.id); setClosing(null); setReason(""); }} />}
                        {b.canResume && <SmallButton label={t("resumeBranch")} variant="primary" height={34} loading={busy === `pause:${b.id}`} onPress={() => confirmResume(b)} />}
                        {blood && !closed && <SmallButton label={t("branchServices")} height={34} onPress={() => router.push({ pathname: "/organization/branch-services/[orgId]", params: { orgId: String(orgId), branchId: b.id, name: b.name } })} />}
                        {b.canEdit && <SmallButton label={t("edit")} height={34} onPress={() => startEdit(b)} />}
                      </View>
                      {pausing === b.id && (
                        <View style={{ marginTop: 12 }}>
                          <FormField label={t("pauseReason")} value={reason} onChangeText={setReason} maxLength={500} />
                          <View style={[styles.actions, { flexDirection: rowDir }]}>
                            <SmallButton label={t("cancel")} onPress={() => setPausing(null)} />
                            <SmallButton label={t("pauseBranch")} variant="red" disabled={reason.trim().length < 5} loading={busy === `pause:${b.id}`} onPress={() => confirmPause(b)} />
                          </View>
                        </View>
                      )}
                      {closing === b.id && (
                        <View style={{ marginTop: 12 }}>
                          <FormField label={t("closeReason")} value={reason} onChangeText={setReason} maxLength={500} />
                          <View style={[styles.actions, { flexDirection: rowDir }]}>
                            <SmallButton label={t("cancel")} onPress={() => setClosing(null)} />
                            <SmallButton label={t("closeBranch")} variant="red" disabled={reason.trim().length < 5} loading={busy === `close:${b.id}`} onPress={() => confirmClose(b)} />
                          </View>
                        </View>
                      )}
                    </>
                  )}
                </Card>
              );
            })}

            {data.canAdd && data.pendingBranches.length === 0 && (
              <>
                <SectionLabel style={styles.section}>{t("addBranchTitle")}</SectionLabel>
                <Text style={[styles.body, { color: d.text2, textAlign: align, marginTop: 0, marginBottom: 12 }]}>{t("addBranchBody")}</Text>
                <LargeButton label={t("addBranch")} onPress={addBranch} loading={busy === "add"} />
              </>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

export default function BranchesRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <BranchesScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  section: { marginTop: 8, marginBottom: 6 },
  card: { marginBottom: 12, padding: 18 },
  row: { alignItems: "center", gap: 12 },
  cardTitle: { ...textStyle("h4") },
  body: { ...textStyle("body"), marginTop: 8 },
  meta: { ...textStyle("bodySmall"), marginTop: 4 },
  actions: { justifyContent: "flex-end", gap: 8, marginTop: 12, flexWrap: "wrap" },
});
