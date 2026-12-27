// A blood bank's team: its members with their roles and branches, waiting invitations, and
// inviting or changing someone, which is a step of its own.
import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Toggle } from "../components/DesignKit";
import Skeleton from "../components/Skeleton";
import { InBloodBank } from "../theme/redesign";
import { LoadFailed } from "./BankFormParts";
import { BankButton, BankCard, BankHeader, BankLink, BankPill, BankText, LineIcon, OrgInitials, useBankLook, whole } from "./BankKit";
import { BankChip, BankChoice, BankError, BankField, BankFooter, FieldName } from "./BankParts";
import { useStockText } from "./BloodStockParts";
import { useBackStep } from "./useBackStep";
import type { OrgTeam } from "./useOrgTeam";
import { ROLE_DESC_KEY, accessDraftFrom, accessPayload, accessSummary, roleLabelKey, type AccessDraft } from "./workspace";

const ALL_ROLES = ["owner", "manager", "inventory_officer", "front_desk"] as const;

export default function BankTeam({ work }: { work: OrgTeam }) {
  const { c, row } = useBankLook();
  const { t } = useStockText();
  const [refreshing, setRefreshing] = useState(false);
  const { team, branches, pickable, limited, failed, load, busy, inviting, setInviting, contact, setContact, invite, setInvite, inviteErrors, sendInvite, editing, setEditing, edit, setEdit, saveEdit, removeMember, cancelInvite, leave, goBack } = work;
  const member = team?.members.find((m) => m.id === editing) ?? null;
  const back = () => {
    if (busy) return;
    setInviting(false);
    setEditing(null);
  };
  useBackStep(inviting || !!member, back);

  if (failed && !team) return <LoadFailed title={t("teamTitle")} text={t("couldntLoadTeam")} onBack={goBack} onRetry={load} />;

  const roleName = (role: string) => t(roleLabelKey(role));
  const roleText = (role: string) => t(ROLE_DESC_KEY[role as keyof typeof ROLE_DESC_KEY]);
  const summary = (m: Parameters<typeof accessSummary>[0]) => accessSummary(m, branches, t("allBranches"), roleName);
  const roles = team?.assignableRoles ?? [];

  // The role and the branches of one person: the same role everywhere, or one for each branch.
  const access = (value: AccessDraft, onChange: (next: AccessDraft) => void) => (
    <>
      {team?.perBranchRoles && pickable.length > 1 && (
        <View style={{ flexDirection: row, alignItems: "center", gap: 12, minHeight: 44 }}>
          <BankText size="place" style={{ flex: 1 }}>{t("perBranchRoles")}</BankText>
          <InBloodBank><Toggle value={value.perBranch} onChange={(perBranch) => onChange({ ...value, perBranch })} /></InBloodBank>
        </View>
      )}
      {value.perBranch ? (
        pickable.map((b) => (
          <BankChoice
            key={b.id}
            label={b.name}
            options={[{ id: "", label: t("noAccess") }, ...roles.map((r) => ({ id: r as string, label: roleName(r) }))]}
            value={value.branchRoles[b.id] ?? ""}
            onSelect={(role) => onChange({ ...value, branchRoles: { ...value.branchRoles, [b.id]: role } })}
          />
        ))
      ) : (
        <>
          <View style={{ gap: 8 }}>
            <FieldName text={t("roleLabel")} />
            {roles.map((r) => {
              const on = value.role === r;
              return (
                <Pressable key={r} onPress={() => onChange({ ...value, role: r })} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${roleName(r)}, ${roleText(r)}`} style={({ pressed }) => [styles.role, { flexDirection: row, backgroundColor: on ? c.maroonTint : c.surface, borderColor: on ? c.maroonInk : c.line, opacity: pressed ? 0.8 : 1 }]}>
                  <View style={{ flex: 1, gap: 1 }}>
                    <BankText size="strong" color={on ? c.maroonInk : c.ink}>{roleName(r)}</BankText>
                    <BankText size="small">{roleText(r)}</BankText>
                  </View>
                  <View style={styles.tick}>{on && <LineIcon name="check" size={20} color={c.maroonInk} weight={2.4} />}</View>
                </Pressable>
              );
            })}
          </View>
          {(pickable.length > 1 || limited) && (
            <View style={{ gap: 6 }}>
              <FieldName text={t("branchesLabel")} />
              <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
                {!limited && <BankChip label={t("allBranches")} on={!value.branchIds.length} onPress={() => onChange({ ...value, branchIds: [] })} />}
                {pickable.map((b) => {
                  const on = value.branchIds.includes(b.id);
                  return <BankChip key={b.id} label={b.name} on={on} onPress={() => onChange({ ...value, branchIds: on ? value.branchIds.filter((x) => x !== b.id) : [...value.branchIds, b.id] })} />;
                })}
              </View>
              <BankError text={inviteErrors.branchIds} />
            </View>
          )}
        </>
      )}
    </>
  );

  if (inviting || member)
    return (
      <View style={{ flex: 1, backgroundColor: c.page }}>
        <BankHeader title={t(member ? "changeRole" : "inviteSomeone")} subtitle={member?.name} onBack={back} />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {member ? (
              access(edit, setEdit)
            ) : (
              <>
                <BankText>{t("inviteBody")}</BankText>
                <BankField label={t("inviteContact")} value={contact} onChangeText={setContact} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" maxLength={120} error={inviteErrors.contact} />
                {access(invite, setInvite)}
                <BankError text={inviteErrors.role ?? inviteErrors.branchRoles} />
              </>
            )}
          </ScrollView>
          <BankFooter>
            {member ? (
              <BankButton kind="primary" label={t("save")} loading={busy === `edit:${member.id}`} disabled={!accessPayload(edit, limited)} onPress={() => saveEdit(member)} />
            ) : (
              <BankButton kind="primary" label={t("sendInvite")} loading={busy === "invite"} disabled={contact.trim().length < 5 || !accessPayload(invite, limited)} onPress={sendInvite} />
            )}
          </BankFooter>
        </KeyboardAvoidingView>
      </View>
    );

  const me = team?.members.find((m) => m.you);
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader title={t("teamTitle")} onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        {!team ? (
          <BankCard>
            <Skeleton width="50%" height={18} />
            <Skeleton width="30%" height={14} />
          </BankCard>
        ) : (
          <>
            {team.canManage && <BankButton kind="primary" icon="plus" label={t("inviteSomeone")} onPress={() => setInviting(true)} />}
            <BankText size="section">{t("teamMembersTemplate", { n: team.members.length })}</BankText>
            {team.members.map((m) => (
              <BankCard key={m.id}>
                <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
                  <OrgInitials name={m.name || "?"} slate={!m.you} />
                  <View style={{ flex: 1, gap: 1 }}>
                    <BankText size="strong">{m.you ? `${m.name} (${t("you")})` : m.name}</BankText>
                    <BankText>{summary(m)}</BankText>
                    {!!(m.email || m.phone) && <BankText size="small" color={c.muted}>{[m.email, m.phone].filter(Boolean).map(whole).join(" · ")}</BankText>}
                  </View>
                </View>
                {m.canEdit && (
                  <View style={{ flexDirection: row, gap: 10 }}>
                    <BankButton label={t("changeRole")} accessibilityLabel={`${t("changeRole")}, ${m.name}`} onPress={() => { setEdit(accessDraftFrom(m, pickable)); setEditing(m.id); }} style={{ flex: 1 }} />
                    <BankButton kind="plain" label={t("remove")} accessibilityLabel={`${t("remove")}, ${m.name}`} loading={busy === `remove:${m.id}`} onPress={() => removeMember(m)} style={{ flex: 1 }} />
                  </View>
                )}
              </BankCard>
            ))}

            {team.invitations.length > 0 && (
              <>
                <BankText size="section">{t("waitingInvitations")}</BankText>
                {team.invitations.map((i) => {
                  const days = Math.max(1, Math.ceil((Date.parse(i.expiresAt) - Date.now()) / 86400000));
                  return (
                    <BankCard key={i.id}>
                      <View style={{ flexDirection: row, alignItems: "flex-start", gap: 12 }}>
                        <View style={{ flex: 1, gap: 1 }}>
                          <BankText size="strong">{i.targetName}</BankText>
                          <BankText>{summary(i)}</BankText>
                          <BankText size="small" color={c.muted}>{t("invitedByTemplate", { name: i.invitedByName })} · {t("expiresInDays", { n: days })}</BankText>
                        </View>
                        <BankPill tone="amber" icon="clock" label={t("invitePending")} />
                      </View>
                      {i.canCancel && <BankLink label={t("cancelInvite")} loading={busy === `cancel:${i.id}`} onPress={() => cancelInvite(i.id)} />}
                    </BankCard>
                  );
                })}
              </>
            )}

            <BankText size="section">{t("rolesExplained")}</BankText>
            <BankCard>
              {(team.roles ?? ALL_ROLES).map((r) => (
                <View key={r} style={{ gap: 1 }}>
                  <BankText size="place">{roleName(r)}</BankText>
                  <BankText size="small">{roleText(r)}</BankText>
                </View>
              ))}
            </BankCard>
            {!!me && me.role !== "owner" && <BankButton kind="plain" label={t("leaveOrganization")} onPress={leave} />}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 24 },
  role: { alignItems: "center", gap: 12, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  tick: { width: 20 },
});
