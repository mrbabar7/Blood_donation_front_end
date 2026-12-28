import React, { useCallback, useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { BottomInset } from "../src/components/StickyFooter";
import { useRouter } from "expo-router";
import { apiError } from "../src/api/client";
import { userApi, type NotificationPrefs } from "../src/api/user";
import { DetailHeader } from "../src/components/DesignKit";
import ScreenLoader from "../src/components/ScreenLoader";
import { SettingsCard, SettingsFailed, SettingsNote, SettingsSection, SettingsSwitch, settingsPage } from "../src/components/SettingsKit";
import { useAlert } from "../src/context/AlertContext";
import { useRole } from "../src/context/RoleContext";
import { useChatText, type ChatTextKey } from "../src/i18n/chatTranslations";
import type { TranslationKey } from "../src/i18n/translations";
import { useDesign } from "../src/theme/redesign";

type Key = TranslationKey | ChatTextKey;
type Row = [pref: keyof NotificationPrefs, title: Key, hint: Key];
const SECTIONS: { title: TranslationKey; rows: Row[] }[] = [
  { title: "notifMain", rows: [["pushEnabled", "pushNotifications", "pushNotificationsDesc"]] },
  {
    title: "notifSecRequests",
    rows: [
      ["newRequests", "notifNewRequests", "notifNewRequestsDesc"],
      ["statusChanges", "notifStatusChanges", "notifStatusChangesDesc"],
    ],
  },
  {
    title: "notifSecMessages",
    rows: [
      ["chatMessages", "notifChat", "notifChatDesc"],
      ["messagePreviews", "chatPrefPreviews", "chatPrefPreviewsDesc"],
      ["incomingCalls", "notifCalls", "notifCallsDesc"],
      ["onlineStatus", "chatPrefOnline", "chatPrefOnlineDesc"],
    ],
  },
  { title: "notifSecCommunity", rows: [["eligibilityReminders", "notifEligibility", "notifEligibilityDesc"]] },
];

// Every switch is stored on the account (PUT /user/preferences) and enforced by the backend
// when it sends a notification. Emergency alerts for an active donor are never held back.
export default function NotificationPreferences() {
  const d = useDesign();
  const { t } = useChatText();
  const { mode } = useRole();
  const alert = useAlert();
  const router = useRouter();
  // undefined: loading, null: could not be loaded, so no switch is shown in a made-up position
  const [prefs, setPrefs] = useState<NotificationPrefs | null | undefined>(undefined);

  const load = useCallback(() => {
    setPrefs(undefined);
    userApi.getPreferences().then((res) => setPrefs(res.data.notificationPrefs)).catch(() => setPrefs(null));
  }, []);
  useEffect(load, [load]);

  const put = (key: keyof NotificationPrefs, value: boolean) => setPrefs((p) => p && { ...p, [key]: value });
  const change = async (key: keyof NotificationPrefs, value: boolean) => {
    put(key, value);
    try {
      await userApi.updatePreferences({ notificationPrefs: { [key]: value } });
    } catch (err) {
      put(key, !value);
      alert(t("couldntSave"), apiError(err).message);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <DetailHeader title={t("notificationPreferencesTitle")} onBack={() => router.back()} />
      {prefs === undefined ? (
        <ScreenLoader />
      ) : (
        <ScrollView contentContainerStyle={settingsPage} showsVerticalScrollIndicator={false}>
          {mode === "donor" && <SettingsNote symbol="emergency" tone="warn">{t("notifEmergencyBanner")}</SettingsNote>}
          {prefs === null ? (
            <View style={{ marginTop: 16 }}>
              <SettingsCard>
                <SettingsFailed testID="prefs-failed" title={t("notifLoadFailed")} body={t("setLoadFailedBody")} onRetry={load} />
              </SettingsCard>
            </View>
          ) : (
            SECTIONS.map(({ title, rows }) => (
              <SettingsSection key={title} title={t(title)}>
                {rows.map(([key, label, hint], i) => (
                  <SettingsSwitch key={key} testID={`pref-${key}`} label={t(label)} hint={t(hint)} value={prefs[key] !== false} onChange={(v) => change(key, v)} last={i === rows.length - 1} />
                ))}
              </SettingsSection>
            ))
          )}
          <BottomInset />
        </ScrollView>
      )}
    </View>
  );
}
