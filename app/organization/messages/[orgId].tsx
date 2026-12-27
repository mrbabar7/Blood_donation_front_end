import React, { useCallback, useEffect, useState } from "react";
import { View, Text, FlatList, RefreshControl, StyleSheet, ActivityIndicator } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import RequireAuth from "../../../src/components/RequireAuth";
import { Card, DetailHeader, SmallButton } from "../../../src/components/DesignKit";
import Skeleton from "../../../src/components/Skeleton";
import StaffConversationRow from "../../../src/components/chat/StaffConversationRow";
import { useDesign } from "../../../src/theme/redesign";
import { textStyle } from "../../../src/theme/typography";
import { useSocket } from "../../../src/context/SocketContext";
import { useOrgText, OrgTextKey } from "../../../src/i18n/organizationTranslations";
import BankBar from "../../../src/organizations/BankBar";
import BankConversationRow from "../../../src/organizations/BankConversationRow";
import { BankButton, BankCard, BankHeader, BankText, useBankLook, PAGE_END } from "../../../src/organizations/BankKit";
import { BankChip } from "../../../src/organizations/BankParts";
import { useMyOrg } from "../../../src/organizations/useMyOrg";
import { conversationsApi, InboxRow } from "../../../src/api/conversations";

// Conversations with people about this organization's blood requests, trips or hospital
// requests. The server lists only the branches this staff member covers (a driver sees
// only their own trips), so the list always matches what they are allowed to open.
function StaffMessagesScreen() {
  const d = useDesign();
  const { t: tk, isRTL } = useOrgText();
  const t = (k: string) => tk(k as OrgTextKey);
  const router = useRouter();
  const socket = useSocket();
  const params = useLocalSearchParams<{ orgId: string; branchId?: string }>();
  const orgId = String(params.orgId);
  const bank = useMyOrg(orgId)?.type === "bloodbank";
  const { c } = useBankLook();
  const [rows, setRows] = useState<InboxRow[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await conversationsApi.orgInbox(orgId, { branchId: params.branchId ? String(params.branchId) : null, unread: unreadOnly });
      setRows(r.items);
      setHasMore(r.hasMore);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [orgId, params.branchId, unreadOnly]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useEffect(() => {
    if (!socket) return;
    const onMessage = () => load();
    socket.on("conv:message", onMessage);
    socket.on("conv:read_self", onMessage);
    return () => {
      socket.off("conv:message", onMessage);
      socket.off("conv:read_self", onMessage);
    };
  }, [socket, load]);

  const more = async () => {
    if (!hasMore || loadingMore || !rows?.length) return;
    setLoadingMore(true);
    try {
      const r = await conversationsApi.orgInbox(orgId, { branchId: params.branchId ? String(params.branchId) : null, unread: unreadOnly, before: rows[rows.length - 1].lastMessageAt });
      setRows((prev) => [...(prev || []), ...r.items.filter((x) => !(prev || []).some((p) => p.id === x.id))]);
      setHasMore(r.hasMore);
    } catch {
      /* try again on the next scroll */
    } finally {
      setLoadingMore(false);
    }
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/services" as any));
  const open = (item: InboxRow) => router.push({ pathname: "/conversation/[id]", params: { id: item.id, as: "org" } } as any);
  const refresh = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    />
  );

  if (bank)
    return (
      <View style={{ flex: 1, backgroundColor: c.page }}>
        <BankHeader title={t("convStaffInboxTitle")} subtitle={t("convStaffInboxSub")} onBack={goBack} />
        <FlatList
          data={rows ?? []}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingTop: 18, paddingBottom: PAGE_END }}
          ListHeaderComponent={
            <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8, paddingBottom: 4 }}>
              <BankChip label={t("convFilterAll")} on={!unreadOnly} onPress={() => setUnreadOnly(false)} />
              <BankChip label={t("convFilterUnread")} on={unreadOnly} onPress={() => setUnreadOnly(true)} />
            </View>
          }
          renderItem={({ item }) => <BankConversationRow row={item} onPress={() => open(item)} />}
          onEndReached={more}
          onEndReachedThreshold={0.4}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={c.maroonInk} /> : null}
          ListEmptyComponent={
            <BankCard>
              {rows ? (
                <BankText>{t(unreadOnly ? "convStaffNoUnread" : "convStaffEmpty")}</BankText>
              ) : failed ? (
                <>
                  <BankText color={c.ink}>{t("convCouldntLoad")}</BankText>
                  <BankButton label={t("tryAgain")} onPress={load} />
                </>
              ) : (
                <Skeleton width="70%" height={16} />
              )}
            </BankCard>
          }
          refreshControl={refresh}
        />
        <BankBar orgId={orgId} active="messages" branchId={params.branchId ? String(params.branchId) : null} />
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("convStaffInboxTitle")} subtitle={t("convStaffInboxSub")} onBack={goBack} />
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8, paddingHorizontal: 16, paddingTop: 12 }}>
        <SmallButton label={t("convFilterAll")} variant={unreadOnly ? "outline" : "dark"} height={34} onPress={() => setUnreadOnly(false)} />
        <SmallButton label={t("convFilterUnread")} variant={unreadOnly ? "dark" : "outline"} height={34} onPress={() => setUnreadOnly(true)} />
      </View>
      {failed && !rows ? (
        <Card style={{ margin: 16, padding: 18 }}>
          <Text style={[styles.body, { color: d.ink, textAlign: isRTL ? "right" : "left" }]}>{t("convCouldntLoad")}</Text>
          <SmallButton label={t("tryAgain")} onPress={load} style={{ marginTop: 12 }} />
        </Card>
      ) : !rows ? (
        <Card style={{ margin: 16, padding: 18 }}>
          <Skeleton width="70%" height={16} />
          <View style={{ height: 10 }} />
          <Skeleton width="50%" height={14} />
        </Card>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ padding: 16, flexGrow: 1 }}
          renderItem={({ item }) => (
            <View style={{ backgroundColor: d.surface, borderRadius: 14, overflow: "hidden", marginBottom: 8 }}>
              <StaffConversationRow row={item} onPress={() => open(item)} />
            </View>
          )}
          onEndReached={more}
          onEndReachedThreshold={0.4}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={d.muted} style={{ marginVertical: 12 }} /> : null}
          ListEmptyComponent={
            <Card style={{ padding: 18 }}>
              <Text style={[styles.body, { color: d.text2, textAlign: isRTL ? "right" : "left" }]}>{t(unreadOnly ? "convStaffNoUnread" : "convStaffEmpty")}</Text>
            </Card>
          }
          refreshControl={refresh}
        />
      )}
    </View>
  );
}

export default function StaffMessagesRoute() {
  return (
    <RequireAuth redirectTo="/login">
      <StaffMessagesScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({ body: { ...textStyle("body") } });
