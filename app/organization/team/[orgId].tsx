import React, { useState } from "react";
import { View, Text, Pressable, RefreshControl, StyleSheet } from "react-native";
import KeyboardFormView from "../../../src/components/KeyboardFormView";
import { useLocalSearchParams } from "expo-router";
import RequireAuth from "../../../src/components/RequireAuth";
import { Card, DetailHeader, FormField, LargeButton, SectionLabel, SmallButton, StatusPill } from "../../../src/components/DesignKit";
import Icon from "../../../src/components/Icon";
import Skeleton from "../../../src/components/Skeleton";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useOrgText } from "../../../src/i18n/organizationTranslations";
import { ROLE_DESC_KEY, accessDraftFrom, accessPayload, accessSummary, roleLabelKey, type AccessDraft } from "../../../src/organizations/workspace";
import BankTeam from "../../../src/organizations/BankTeam";
import { useOrgTeam, type OrgTeam } from "../../../src/organizations/useOrgTeam";

// The organization's team (F4): members with their roles and branches, waiting
// invitations, and inviting, changing or removing people. The server decides who may
// do what; this screen only offers what the member is allowed.
function TeamScreen({ work }: { work: OrgTeam }) {
  const d = useDesign();
  const { t, tt, isRTL } = useOrgText();
  const [refreshing, setRefreshing] = useState(false);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";
  const start = isRTL ? "flex-end" : "flex-start";
  const { team, branches, pickable, limited, failed, load, busy, inviting, setInviting, contact, setContact, invite, setInvite, inviteErrors, sendInvite, editing, setEditing, edit, setEdit, saveEdit, removeMember, cancelInvite, leave, goBack } = work;

  // Choices: one per role, and branches (only when there is more than one, or the
  // manager is limited to some).
  const RolePicker = ({ value, onChange }: { value: string; onChange: (r: string) => void }) => (
    <View style={{ gap: 8, marginTop: 12 }}>
      {(team?.assignableRoles ?? []).map((r) => {
        const on = value === r;
        return (
          <Pressable
            key={r}
            onPress={() => onChange(r)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            style={[styles.option, { flexDirection: rowDir, borderColor: on ? d.teal : d.border, backgroundColor: d.surface }]}
          >
            <Icon symbol={on ? "checkCircle" : "taskAlt"} size="medium" color={on ? d.teal : d.muted} />
            <View style={[{ flex: 1 }, isRTL ? { marginRight: 10 } : { marginLeft: 10 }]}>
              <Text style={[styles.body, { color: d.ink, marginTop: 0, textAlign: align }]}>{t(roleLabelKey(r))}</Text>
              <Text style={[styles.meta, { color: d.muted, marginTop: 2, textAlign: align }]}>{tt(ROLE_DESC_KEY[r], team?.organizationType)}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );

  const BranchPicker = ({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) =>
    pickable.length > 1 || limited ? (
      <View style={{ marginTop: 14 }}>
        <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("branchesLabel")}</Text>
        <View style={[styles.chips, { flexDirection: rowDir }]}>
          {!limited && (
            <Pressable
              onPress={() => onChange([])}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: value.length === 0 }}
              style={[styles.chip, { backgroundColor: value.length === 0 ? d.ink : d.surface, borderColor: value.length === 0 ? d.ink : d.border }]}
            >
              <Text style={[styles.meta, { marginTop: 0, color: value.length === 0 ? d.surface : d.ink }]}>{t("allBranches")}</Text>
            </Pressable>
          )}
          {pickable.map((b) => {
            const on = value.includes(b.id);
            return (
              <Pressable
                key={b.id}
                onPress={() => onChange(on ? value.filter((x) => x !== b.id) : [...value, b.id])}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                style={[styles.chip, { backgroundColor: on ? d.ink : d.surface, borderColor: on ? d.ink : d.border }]}
              >
                <Text style={[styles.meta, { marginTop: 0, color: on ? d.surface : d.ink }]}>{b.name}</Text>
              </Pressable>
            );
          })}
        </View>
        {inviteErrors.branchIds ? <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{inviteErrors.branchIds}</Text> : null}
      </View>
    ) : null;

  const roleName = (role: string) => t(roleLabelKey(role));
  // The role and the branches of one person.
  const accessFields = (value: AccessDraft, onChange: (next: AccessDraft) => void) => (
    <>
      <RolePicker value={value.role} onChange={(role) => onChange({ ...value, role })} />
      <BranchPicker value={value.branchIds} onChange={(branchIds) => onChange({ ...value, branchIds })} />
    </>
  );

  if (failed && !team)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("teamTitle")} onBack={goBack} />
        <Card style={styles.card}>
          <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t("couldntLoadTeam")}</Text>
          <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12, alignSelf: start }} />
        </Card>
      </View>
    );

  const me = team?.members.find((m) => m.you);

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("teamTitle")} onBack={goBack} />
      <KeyboardFormView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        {!team ? (
          [0, 1].map((i) => (
            <Card key={i} style={styles.card}>
              <Skeleton width="50%" height={16} style={{ marginBottom: 8 }} />
              <Skeleton width="30%" height={12} />
            </Card>
          ))
        ) : (
          <>
            {team.canManage && (
              <Card style={styles.card}>
                {!inviting ? (
                  <>
                    <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{t("inviteTitle")}</Text>
                    <Text style={[styles.body, { color: d.text2, textAlign: align }]}>{t("inviteBody")}</Text>
                    <SmallButton label={t("inviteSomeone")} variant="primary" onPress={() => setInviting(true)} style={{ marginTop: 12, alignSelf: start }} />
                  </>
                ) : (
                  <>
                    <FormField label={t("inviteContact")} value={contact} onChangeText={setContact} autoCapitalize="none" keyboardType="email-address" maxLength={120} error={inviteErrors.contact} />
                    {accessFields(invite, setInvite)}
                    {inviteErrors.role ? <Text style={[styles.meta, { color: d.red, textAlign: align }]}>{inviteErrors.role}</Text> : null}
                    <View style={[styles.actions, { flexDirection: rowDir }]}>
                      <SmallButton label={t("cancel")} onPress={() => setInviting(false)} />
                      <SmallButton label={t("sendInvite")} variant="primary" loading={busy === "invite"} disabled={contact.trim().length < 5 || !accessPayload(invite, limited)} onPress={sendInvite} />
                    </View>
                  </>
                )}
              </Card>
            )}

            <SectionLabel style={styles.section}>{t("teamMembersTemplate", { n: team.members.length })}</SectionLabel>
            {team.members.map((m) => (
              <Card key={m.id} style={styles.card}>
                <View style={[styles.row, { flexDirection: rowDir }]}>
                  <View style={[styles.avatar, { backgroundColor: d.tealTint }]}>
                    <Text style={[styles.label, { color: d.teal, marginBottom: 0 }]}>{(m.name || "?").slice(0, 1).toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]} numberOfLines={1}>
                      {m.name}
                      {m.you ? ` (${t("you")})` : ""}
                    </Text>
                    <Text style={[styles.meta, { color: d.text2, marginTop: 2, textAlign: align }]} numberOfLines={m.branchRoles?.length || 1}>
                      {accessSummary(m, branches, t("allBranches"), roleName)}
                    </Text>
                    {m.email || m.phone ? (
                      <Text style={[styles.meta, { color: d.muted, marginTop: 2, textAlign: align }]} numberOfLines={1}>{[m.email, m.phone].filter(Boolean).join(" · ")}</Text>
                    ) : null}
                  </View>
                </View>
                {m.canEdit && editing !== m.id && (
                  <View style={[styles.actions, { flexDirection: rowDir }]}>
                    <SmallButton label={t("remove")} variant="dangerOutline" height={34} loading={busy === `remove:${m.id}`} onPress={() => removeMember(m)} />
                    <SmallButton label={t("changeRole")} height={34} onPress={() => { setEditing(m.id); setEdit(accessDraftFrom(m, pickable)); }} />
                  </View>
                )}
                {editing === m.id && (
                  <>
                    {accessFields(edit, setEdit)}
                    <View style={[styles.actions, { flexDirection: rowDir }]}>
                      <SmallButton label={t("cancel")} onPress={() => setEditing(null)} />
                      <SmallButton label={t("save")} variant="primary" loading={busy === `edit:${m.id}`} disabled={!accessPayload(edit, limited)} onPress={() => saveEdit(m)} />
                    </View>
                  </>
                )}
              </Card>
            ))}

            {team.invitations.length > 0 && (
              <>
                <SectionLabel style={styles.section}>{t("waitingInvitations")}</SectionLabel>
                {team.invitations.map((i) => {
                  const daysLeft = Math.max(1, Math.ceil((Date.parse(i.expiresAt) - Date.now()) / 86400000));
                  return (
                    <Card key={i.id} style={styles.card}>
                      <View style={[styles.row, { flexDirection: rowDir }]}>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.cardTitle, { color: d.ink, textAlign: align }]}>{i.targetName}</Text>
                          <Text style={[styles.meta, { color: d.text2, marginTop: 2, textAlign: align }]}>
                            {accessSummary(i, branches, t("allBranches"), roleName)}
                          </Text>
                          <Text style={[styles.meta, { color: d.muted, marginTop: 2, textAlign: align }]}>
                            {t("invitedByTemplate", { name: i.invitedByName })}
                            {` · ${t("expiresInDays", { n: daysLeft })}`}
                          </Text>
                        </View>
                        <StatusPill kind="neutral" icon="hourglass" label={t("invitePending")} />
                      </View>
                      {i.canCancel && (
                        <SmallButton label={t("cancelInvite")} variant="dangerOutline" height={34} loading={busy === `cancel:${i.id}`} onPress={() => cancelInvite(i.id)} style={{ marginTop: 12, alignSelf: start }} />
                      )}
                    </Card>
                  );
                })}
              </>
            )}

            <Card style={[styles.card, { marginTop: 8 }]}>
              <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("rolesExplained")}</Text>
              {(team?.roles ?? (["owner", "manager", "inventory_officer", "front_desk"] as const)).map((r) => (
                <Text key={r} style={[styles.meta, { color: d.text2, textAlign: align }]}>
                  <Text style={{ fontWeight: "600", color: d.ink }}>{t(roleLabelKey(r))}: </Text>
                  {tt(ROLE_DESC_KEY[r], team?.organizationType)}
                </Text>
              ))}
            </Card>

            {me && me.role !== "owner" && (
              <LargeButton label={t("leaveOrganization")} variant="outline" onPress={leave} style={{ marginTop: 8 }} />
            )}
          </>
        )}
      </KeyboardFormView>
    </View>
  );
}

function TeamPage() {
  const { orgId } = useLocalSearchParams<{ orgId: string }>();
  const work = useOrgTeam(String(orgId));
  return work.bank ? <BankTeam work={work} /> : <TeamScreen work={work} />;
}

export default function TeamRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <TeamPage />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  section: { marginTop: 8, marginBottom: 10 },
  card: { marginBottom: 12, padding: 18 },
  row: { alignItems: "center", gap: 12 },
  cardTitle: { ...textStyle("h4") },
  label: { ...textStyle("label", "semibold"), marginBottom: 6 },
  body: { ...textStyle("body"), marginTop: 6 },
  meta: { ...textStyle("bodySmall"), marginTop: 6 },
  actions: { justifyContent: "flex-end", gap: 8, marginTop: 14 },
  option: { alignItems: "flex-start", borderWidth: 1, borderRadius: 14, padding: 12 },
  chips: { flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 7 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
