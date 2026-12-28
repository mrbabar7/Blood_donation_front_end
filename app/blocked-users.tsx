import React, { useCallback, useState } from "react";
import { ScrollView, View } from "react-native";
import { BottomInset } from "../src/components/StickyFooter";
import { useFocusEffect, useRouter } from "expo-router";
import { apiError } from "../src/api/client";
import { userApi, type BlockedUser } from "../src/api/user";
import AppText from "../src/components/AppText";
import BlockedRow from "../src/components/BlockedRow";
import BlockedOrganizations from "../src/components/chat/BlockedOrganizations";
import { DetailHeader } from "../src/components/DesignKit";
import Icon from "../src/components/Icon";
import ScreenLoader from "../src/components/ScreenLoader";
import { SettingsCard, SettingsFailed, settingsPage } from "../src/components/SettingsKit";
import { useAlert } from "../src/context/AlertContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useToast } from "../src/context/ToastContext";
import { useDesign } from "../src/theme/redesign";
import { useShownName } from "../src/hooks/useShownName";

// Privacy & data > Blocked users: everyone the person has blocked (GET /user/blocked), with
// Unblock (DELETE /user/block/:id), and the organizations they blocked.
export default function BlockedUsers() {
  const d = useDesign();
  const shown = useShownName();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const toast = useToast();
  const router = useRouter();
  // undefined: loading, null: could not be loaded, which is not the same as nobody
  const [people, setPeople] = useState<BlockedUser[] | null | undefined>(undefined);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    userApi.listBlocked().then((res) => setPeople(res.data.blocked ?? [])).catch(() => setPeople((old) => old ?? null));
  }, []);
  useFocusEffect(load);
  const retry = () => {
    setPeople(undefined);
    load();
  };

  const unblock = async (person: BlockedUser) => {
    setBusyId(person.userId);
    try {
      await userApi.unblockUser(person.userId);
      setPeople((list) => list?.filter((x) => x.userId !== person.userId));
      toast(t("unblockedToast").replace("{name}", shown(person.name)));
    } catch (err) {
      alert(t("errorTitle"), apiError(err).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <DetailHeader title={t("blockedUsersTitle")} onBack={() => router.back()} />
      {people === undefined ? (
        <ScreenLoader />
      ) : (
        <ScrollView contentContainerStyle={settingsPage} showsVerticalScrollIndicator={false}>
          <AppText variant="body" style={{ color: d.text2, textAlign: isRTL ? "right" : "left", marginBottom: 14 }}>{t("blockedUsersNote")}</AppText>
          <SettingsCard>
            {people === null ? (
              <SettingsFailed testID="blocked-failed" title={t("blockedLoadFailed")} body={t("setLoadFailedBody")} onRetry={retry} />
            ) : people.length === 0 ? (
              <View style={{ alignItems: "center", gap: 12, paddingVertical: 28, paddingHorizontal: 20 }}>
                <Icon symbol="block" size={28} color={d.muted} />
                <AppText variant="body" style={{ color: d.text2, textAlign: "center" }}>{t("noBlockedUsers")}</AppText>
              </View>
            ) : (
              people.map((person, i) => (
                <BlockedRow
                  key={person.userId}
                  name={shown(person.name)}
                  detail={[person.bloodType && `\u2066${person.bloodType}\u2069`, person.city].filter(Boolean).join(" · ")}
                  busy={busyId === person.userId}
                  disabled={!!busyId}
                  last={i === people.length - 1}
                  onUnblock={() => unblock(person)}
                />
              ))
            )}
          </SettingsCard>
          <BlockedOrganizations />
          <BottomInset />
        </ScrollView>
      )}
    </View>
  );
}
