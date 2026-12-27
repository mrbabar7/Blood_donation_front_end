// A blood bank's branches: where each one stands, its licence and hours, and what its owner or
// manager can do with it. Changing, pausing and closing are steps of their own.
import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import Skeleton from "../components/Skeleton";
import type { OrgBranch } from "../api/organizations";
import { useOrgText } from "../i18n/organizationTranslations";
import BankBranchFields from "./BankBranchFields";
import { LoadFailed, useFullDay } from "./BankFormParts";
import { BankButton, BankCard, BankHeader, BankLink, BankPill, BankText, LineIcon, useBankLook, whole, type BankTone, type LineIconName } from "./BankKit";
import { BankField, BankFooter, BankNote } from "./BankParts";
import { openMap } from "./BloodRequestParts";
import { useBackStep } from "./useBackStep";
import type { OrgBranches } from "./useOrgBranches";
import { formatClock } from "./wizard";
import { daysUntil, requestMeta } from "./workspace";

export const REQUEST_TONE: Record<string, BankTone> = { draft: "amber", awaiting_acceptance: "amber", submitted: "info", approved: "good", rejected: "maroon" };

export default function BankBranches({ orgId, work }: { orgId: string; work: OrgBranches }) {
  const { c, row, isRTL } = useBankLook();
  const { t } = useOrgText();
  const fullDay = useFullDay();
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const { data, failed, load, busy, editing, setEditing, startEdit, form, setForm, errors, save, closing, setClosing, pausing, setPausing, reason, setReason, setPause, confirmResume, confirmClose, addBranch, goBack } = work;

  const stepId = editing ?? pausing ?? closing;
  const branch = data?.branches.find((b) => b.id === stepId) ?? null;
  const leave = () => {
    if (busy) return;
    setEditing(null);
    setPausing(null);
    setClosing(null);
  };
  useBackStep(!!branch, leave);

  if (failed && !data) return <LoadFailed title={t("branchesTitle")} text={t("couldntLoadBranches")} onBack={goBack} onRetry={load} />;

  const comma = isRTL ? "، " : ", ";
  const begin = (b: OrgBranch, set: (id: string) => void) => {
    setReason("");
    set(b.id);
  };

  if (branch) {
    const edit = !!editing;
    const tooShort = reason.trim().length < 5;
    return (
      <View style={{ flex: 1, backgroundColor: c.page }}>
        <BankHeader title={t(edit ? "editBranch" : pausing ? "pauseBranch" : "closeBranch")} subtitle={branch.name} onBack={leave} />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {edit && form ? (
              <>
                <BankNote icon="shield" text={t("verifiedFieldsNote")} />
                <BankBranchFields form={form} onChange={setForm} errors={errors} />
              </>
            ) : (
              <>
                <BankNote tone="warn" icon="warning" text={t(pausing ? "pauseBranchBody" : "closeBranchBodyBlood")} />
                <BankField label={t(pausing ? "pauseReason" : "closeReason")} hint={t("reasonHint")} value={reason} onChangeText={setReason} multiline maxLength={500} />
              </>
            )}
          </ScrollView>
          <BankFooter>
            {edit ? (
              <BankButton kind="primary" label={t("save")} loading={busy === `save:${branch.id}`} onPress={() => save(branch)} />
            ) : pausing ? (
              <BankButton kind="primary" label={t("pauseBranch")} disabled={tooShort} loading={busy === `pause:${branch.id}`} onPress={() => setPause(branch, true)} />
            ) : (
              <BankButton kind="primary" label={t("closeBranch")} disabled={tooShort} loading={busy === `close:${branch.id}`} onPress={() => confirmClose(branch)} />
            )}
          </BankFooter>
        </KeyboardAvoidingView>
      </View>
    );
  }

  const info = (icon: LineIconName, text: string, tone?: string) => (
    <View key={icon} style={{ flexDirection: row, gap: 10 }}>
      <LineIcon name={icon} size={20} color={tone ?? c.muted} />
      <BankText color={tone ?? c.ink} style={{ flex: 1 }}>{text}</BankText>
    </View>
  );

  const card = (b: OrgBranch) => {
    const left = daysUntil(b.licence.expiryDate);
    const closed = b.status === "closed";
    const pill: [BankTone, Parameters<typeof t>[0]] = closed ? ["plain", "branchClosed"] : b.listed ? ["good", "branchListed"] : b.paused ? ["amber", "branchPaused"] : ["plain", "branchHidden"];
    const why = closed
      ? b.closedReason && t("closedBecause", { reason: b.closedReason })
      : [
          b.pausedByOwner ? t("pausedByOwnerNote", { reason: b.pausedByOwner.reason }) : "",
          b.pausedByPlatform ? t("pausedByTeamNote", { reason: b.pausedByPlatform.reason }) : "",
          b.pausedByPlatform?.stopCollections ? t("pausedCollectionsNote") : "",
          !b.listed && !b.paused ? b.hiddenReason : "",
        ].filter(Boolean).join(" ");
    const actions = [
      b.canResume && <BankButton key="resume" kind="primary" label={t("resumeBranch")} loading={busy === `pause:${b.id}`} onPress={() => confirmResume(b)} style={styles.half} />,
      !closed && <BankButton key="services" label={t("branchServices")} onPress={() => router.push({ pathname: "/organization/branch-services/[orgId]", params: { orgId, branchId: b.id, name: b.name } })} style={styles.half} />,
      b.canEdit && <BankButton key="edit" label={t("edit")} accessibilityLabel={`${t("edit")}, ${b.name}`} onPress={() => startEdit(b)} style={styles.half} />,
      b.canPause && <BankButton key="pause" label={t("pauseBranch")} onPress={() => begin(b, setPausing)} style={styles.half} />,
    ].filter(Boolean);
    return (
      <BankCard key={b.id}>
        <View style={{ flexDirection: row, alignItems: "flex-start", gap: 12 }}>
          <View style={{ flex: 1, gap: 1 }}>
            <BankText size="card">{b.name}</BankText>
            <BankText>{[b.isMain && b.name !== t("mainBranch") ? t("mainBranch") : "", b.address.city].filter(Boolean).join(comma)}</BankText>
          </View>
          <BankPill tone={pill[0]} label={t(pill[1])} />
        </View>
        {!!why && <BankNote tone={closed ? "info" : "warn"} icon={closed ? "close" : "warning"} text={why} />}
        {!closed && (
          <View style={{ gap: 8 }}>
            {info("pin", b.address.fullAddress)}
            {info("phone", whole(b.phone))}
            {info("clock", b.open24h ? t("hours24") : t("hoursFromTo", { from: formatClock(b.openMinutes), to: formatClock(b.closeMinutes) }))}
            {info("form", t("licenceLine", { number: whole(b.licence.number), date: fullDay(b.licence.expiryDate) }), left !== null && left <= 30 ? c.maroonInk : undefined)}
          </View>
        )}
        {actions.length > 0 && <View style={{ flexDirection: row, flexWrap: "wrap", gap: 10 }}>{actions}</View>}
        <View style={{ flexDirection: row, justifyContent: "space-between", gap: 12 }}>
          {!closed && <BankLink icon="pin" label={t("showOnMap")} onPress={() => openMap({ location: b.location, address: b.address.fullAddress })} />}
          {b.canClose && <BankLink label={t("closeBranch")} onPress={() => begin(b, setClosing)} />}
        </View>
      </BankCard>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader title={t("branchesTitle")} onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        {!data ? (
          <BankCard>
            <Skeleton width="50%" height={18} />
            <Skeleton width="80%" height={14} />
          </BankCard>
        ) : (
          <>
            {data.pendingBranches.map((p) => (
              <Pressable key={p.requestId} onPress={() => router.push({ pathname: "/organization/request/[id]", params: { id: p.requestId } })} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
                <BankCard>
                  <View style={{ flexDirection: row, alignItems: "flex-start", gap: 12 }}>
                    <View style={{ flex: 1, gap: 1 }}>
                      <BankText size="strong">{p.name || t("newBranchUntitled")}</BankText>
                      <BankText>{[p.city, t("newBranchPending")].filter(Boolean).join(comma)}</BankText>
                    </View>
                    <BankPill tone={REQUEST_TONE[p.status] ?? "plain"} label={t(requestMeta(p.status).labelKey)} />
                  </View>
                </BankCard>
              </Pressable>
            ))}
            {data.branches.map(card)}
            {data.canAdd && data.pendingBranches.length === 0 && (
              <BankCard>
                <BankText size="card">{t("addBranchTitle")}</BankText>
                <BankText>{t("addBranchBody")}</BankText>
                <BankButton kind="primary" icon="plus" label={t("addBranch")} onPress={addBranch} loading={busy === "add"} />
              </BankCard>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 24 },
  half: { flexGrow: 1, flexBasis: "45%", paddingHorizontal: 8 },
});
