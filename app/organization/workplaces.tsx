// Choose a workplace: every branch the person works at, with their role there and the
// requests waiting for an answer.
import React, { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import RequireAuth from "../../src/components/RequireAuth";
import Skeleton from "../../src/components/Skeleton";
import { workspaceApi, type WorkspaceOrganization } from "../../src/api/organizations";
import { useStockText } from "../../src/organizations/BloodStockParts";
import { branchLine, verifiedLine } from "../../src/organizations/workplaces";
import { BankButton, BankCard, BankHeader, BankPill, BankText, LineIcon, OrgInitials, useBankLook, PAGE_END } from "../../src/organizations/BankKit";

function WorkplacesScreen() {
  const { c, row } = useBankLook();
  const { t } = useStockText();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [orgs, setOrgs] = useState<WorkspaceOrganization[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setOrgs(await workspaceApi.organizations());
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

  const n = orgs?.length ?? 0;
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader
        title={t("workplacesTitle")}
        subtitle={orgs ? t(n === 1 ? "workplacesOne" : "workplacesMany", { n }) : undefined}
        onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/services"))}
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + PAGE_END }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        {!orgs && !failed && (
          <BankCard>
            <Skeleton width="60%" height={16} />
            <Skeleton width="85%" height={12} />
          </BankCard>
        )}
        {failed && (
          <BankCard>
            <BankText size="strong">{t("couldntLoadWorkplaces")}</BankText>
            <BankButton label={t("tryAgain")} onPress={load} />
          </BankCard>
        )}
        {(orgs ?? []).map((o, i) => {
          const stands = verifiedLine(o);
          return (
            <BankCard key={o.id}>
              <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
                <OrgInitials name={o.name} slate={i % 2 === 1} />
                <View style={{ flex: 1 }}>
                  <BankText size="card" accessibilityRole="header">{o.name}</BankText>
                  <BankText size="small" color={stands.ok ? c.text : c.maroonInk}>{t(stands.key)}</BankText>
                </View>
              </View>
              {(o.branches ?? []).map((b) => {
                const line = branchLine(b);
                const pill = line.pill && t(line.pill.key, { n: line.pill.n ?? 0 });
                return (
                  <Pressable
                    key={b.id}
                    onPress={() => router.push({ pathname: "/organization/org/[orgId]", params: { orgId: o.id, branchId: b.id } })}
                    accessibilityRole="button"
                    accessibilityLabel={[b.name, t(line.textKey), pill].filter(Boolean).join(", ")}
                    style={({ pressed }) => [styles.branch, { flexDirection: row, borderTopColor: c.line, opacity: pressed ? 0.6 : 1 }]}
                  >
                    <View style={{ flex: 1 }}>
                      <BankText size="strong">{b.name}</BankText>
                      <BankText size="small">{t(line.textKey)}</BankText>
                    </View>
                    {line.pill ? <BankPill label={pill as string} tone={line.pill.tone} /> : <LineIcon name="next" size={18} color={c.muted} />}
                  </Pressable>
                );
              })}
            </BankCard>
          );
        })}
        {!!orgs && <BankText>{t(n ? "workplacesNote" : "workplacesNone")}</BankText>}
        <BankButton label={t("backToFindingBlood")} onPress={() => router.push({ pathname: "/directory/[type]", params: { type: "bloodbanks" } })} />
      </ScrollView>
    </View>
  );
}

export default function WorkplacesRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <WorkplacesScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 18 },
  branch: { alignItems: "center", gap: 12, borderTopWidth: 1, paddingTop: 12, minHeight: 61 },
});
