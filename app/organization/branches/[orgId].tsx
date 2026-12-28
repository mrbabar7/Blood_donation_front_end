import React, { useState } from "react";
import { View, Text, Pressable, RefreshControl, StyleSheet, Linking } from "react-native";
import KeyboardFormView from "../../../src/components/KeyboardFormView";
import { useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../src/components/RequireAuth";
import { Card, DetailHeader, FormField, LargeButton, SectionLabel, SmallButton, StatusPill } from "../../../src/components/DesignKit";
import Skeleton from "../../../src/components/Skeleton";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useOrgText } from "../../../src/i18n/organizationTranslations";
import type { OrgBranch } from "../../../src/api/organizations";
import { formatClock, isoToDisplayDate } from "../../../src/organizations/wizard";
import { daysUntil, requestMeta } from "../../../src/organizations/workspace";
import BankBranches from "../../../src/organizations/BankBranches";
import BranchFields from "../../../src/organizations/BranchFields";
import { useOrgBranches, type OrgBranches } from "../../../src/organizations/useOrgBranches";

// Branches of a verified organization (F5): each branch's standing, licence and hours;
// edit what wasn't verified, close a branch, and add a new one through review.
function BranchesScreen({ work }: { work: OrgBranches }) {
  const d = useDesign();
  const { t, isRTL } = useOrgText();
  const router = useRouter();
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  const start = isRTL ? "flex-end" : "flex-start";
  const [refreshing, setRefreshing] = useState(false);
  const { data, failed, load, busy, editing, setEditing, startEdit, form, setForm, errors, save, closing, setClosing, reason, setReason, confirmClose, addBranch, goBack } = work;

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
      <KeyboardFormView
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
                <Pressable key={p.requestId} onPress={() => router.push({ pathname: "/organization/request/[id]", params: { id: p.requestId, type: "other" } })} accessibilityRole="button">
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
                      icon={closed ? "block" : b.listed ? "verified" : "visibilityOff"}
                      label={closed ? t("branchClosed") : b.listed ? t("branchListed") : t("branchHidden")}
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
                      {!b.listed && !closed && b.hiddenReason ? <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{b.hiddenReason}</Text> : null}
                      {closed && b.closedReason ? <Text style={[styles.meta, { color: d.muted, textAlign: align }]}>{t("closedBecause", { reason: b.closedReason })}</Text> : null}
                      <View style={[styles.actions, { flexDirection: rowDir }]}>
                        <SmallButton
                          label={t("openMap")}
                          height={34}
                          onPress={() => Linking.openURL(`https://www.google.com/maps?q=${b.location.latitude},${b.location.longitude}`)}
                        />
                        {b.canClose && closing !== b.id && <SmallButton label={t("closeBranch")} variant="dangerOutline" height={34} onPress={() => { setClosing(b.id); setReason(""); }} />}
                        {b.canEdit && <SmallButton label={t("edit")} height={34} onPress={() => startEdit(b)} />}
                      </View>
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
      </KeyboardFormView>
    </View>
  );
}

function Branches() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const work = useOrgBranches(String(orgId));
  return work.blood ? <BankBranches orgId={String(orgId)} work={work} /> : <BranchesScreen work={work} />;
}

export default function BranchesRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <Branches />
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
