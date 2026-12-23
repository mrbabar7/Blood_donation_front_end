import React, { useCallback, useState } from "react";
import { View, Text, ScrollView } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { userApi, BlockedUser } from "../src/api/user";
import { apiError } from "../src/api/client";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";
import ScreenLoader from "../src/components/ScreenLoader";
import { AuthHeader } from "../src/components/AuthKit";
import { Avatar, BloodTag, Card, Divider, SmallButton } from "../src/components/DesignKit";
import { useDesign } from "../src/theme/redesign";
import { textStyle } from "../src/theme/typography";
import Icon from "../src/components/Icon";
import BlockedOrganizations from "../src/components/chat/BlockedOrganizations";

// Privacy & data > Blocked users. Lists everyone the signed-in user has
// blocked (GET /user/blocked) with an Unblock action (DELETE /user/block/:id).
export default function BlockedUsers() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<BlockedUser[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  const load = useCallback(() => {
    userApi
      .listBlocked()
      .then((res) => setItems(res.data.blocked ?? []))
      .catch((err: any) => alert(t("errorTitle"), apiError(err).message))
      .finally(() => setLoading(false));
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const unblock = async (u: BlockedUser) => {
    setBusyId(u.userId);
    try {
      await userApi.unblockUser(u.userId);
      setItems((list) => list.filter((x) => x.userId !== u.userId));
    } catch (err: any) {
      alert(t("errorTitle"), apiError(err).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <AuthHeader title={t("blockedUsersTitle")} onBack={() => router.back()} />
      {loading ? (
        <ScreenLoader />
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 17, paddingTop: 15, paddingBottom: 48 }}>
          {items.length === 0 ? (
            <Card style={{ alignItems: "center", paddingVertical: 28, paddingHorizontal: 20 }}>
              <Icon symbol="block" size="large" tone="secondary" />
              <Text style={{ ...textStyle("body"), color: d.text2, marginTop: 12, textAlign: "center" }}>{t("noBlockedUsers")}</Text>
            </Card>
          ) : (
            <Card style={{ overflow: "hidden" }}>
              {items.map((u, i) => (
                <View key={u.userId}>
                  {i > 0 && <Divider />}
                  <View style={{ flexDirection: rowDir, alignItems: "center", paddingVertical: 12, paddingHorizontal: 15 }}>
                    <Avatar letter={u.name} size={38} />
                    <View style={[{ flex: 1 }, isRTL ? { marginRight: 12 } : { marginLeft: 12 }]}>
                      <Text style={{ ...textStyle("body", "semibold"), color: d.ink, textAlign: align }} numberOfLines={1}>{u.name}</Text>
                      {!!u.city && <Text style={{ ...textStyle("bodySmall"), color: d.muted, textAlign: align }}>{u.city}</Text>}
                    </View>
                    {!!u.bloodType && <BloodTag group={u.bloodType} />}
                    <View style={{ width: 8 }} />
                    <SmallButton label={t("unblockWord")} variant="outline" ink height={38} disabled={busyId === u.userId} style={{ borderRadius: 14 }} onPress={() => unblock(u)} />
                  </View>
                </View>
              ))}
            </Card>
          )}
          <Text style={{ ...textStyle("bodySmall"), color: d.muted, marginTop: 14, textAlign: align }}>{t("blockedUsersNote")}</Text>
          <BlockedOrganizations />
        </ScrollView>
      )}
    </View>
  );
}
