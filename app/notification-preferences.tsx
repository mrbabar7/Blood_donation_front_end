import React, { useEffect, useState } from "react";
import { View, Text, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { donorApi } from "../src/api/donor";
import { userApi, NotificationPrefs } from "../src/api/user";
import { apiError } from "../src/api/client";
import { useChatText, type ChatTextKey } from "../src/i18n/chatTranslations";
import { useRole } from "../src/context/RoleContext";
import { useAlert } from "../src/context/AlertContext";
import ScreenLoader from "../src/components/ScreenLoader";
import { AuthHeader } from "../src/components/AuthKit";
import {
  Card,
  Divider,
  SectionLabel,
  Toggle,
} from "../src/components/DesignKit";
import { useDesign } from "../src/theme/redesign";
import { TranslationKey } from "../src/i18n/translations";
import { textStyle } from "../src/theme/typography";
import Icon from "../src/components/Icon";

type PrefKey = keyof NotificationPrefs;
const DEFAULTS: NotificationPrefs = {
  newRequests: true,
  statusChanges: true,
  chatMessages: true,
  messagePreviews: true,
  onlineStatus: true,
  incomingCalls: true,
  eligibilityReminders: true,
};
type Row = { key: PrefKey; title: TranslationKey | ChatTextKey; desc: TranslationKey | ChatTextKey };
const SECTIONS: { title: TranslationKey; rows: Row[] }[] = [
  {
    title: "notifSecRequests",
    rows: [
      {
        key: "newRequests",
        title: "notifNewRequests",
        desc: "notifNewRequestsDesc",
      },
      {
        key: "statusChanges",
        title: "notifStatusChanges",
        desc: "notifStatusChangesDesc",
      },
    ],
  },
  {
    title: "notifSecMessages",
    rows: [
      { key: "chatMessages", title: "notifChat", desc: "notifChatDesc" },
      { key: "messagePreviews", title: "chatPrefPreviews", desc: "chatPrefPreviewsDesc" },
      { key: "incomingCalls", title: "notifCalls", desc: "notifCallsDesc" },
      { key: "onlineStatus", title: "chatPrefOnline", desc: "chatPrefOnlineDesc" },
    ],
  },
  {
    title: "notifSecCommunity",
    rows: [
      {
        key: "eligibilityReminders",
        title: "notifEligibility",
        desc: "notifEligibilityDesc",
      },
    ],
  },
];

// Layout measured from the redesign PDF, screen 27 "Notification preferences".
// Every switch is stored on the account (PUT /user/preferences) and enforced by
// the backend when it sends a notification; the master push switch is the
// donor profile's pushNotificationsEnabled. Emergency alerts for an active
// donor are never held back by these settings.
export default function NotificationPreferences() {
  const d = useDesign();
  const { t, isRTL } = useChatText();
  const { role } = useRole();
  const alert = useAlert();
  const router = useRouter();
  const [pushEnabled, setPushEnabled] = useState(true);
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  useEffect(() => {
    Promise.all([
      donorApi
        .checkStatus()
        .then((res) => {
          if (res.data.registered)
            setPushEnabled(res.data.donor.pushNotificationsEnabled ?? true);
        })
        .catch(() => {}),
      userApi
        .getPreferences()
        .then((res) => {
          setPrefs({ ...DEFAULTS, ...res.data.notificationPrefs });
        })
        .catch(() => {}),
    ]).finally(() => setLoading(false));
  }, []);

  const togglePush = async (value: boolean) => {
    setPushEnabled(value);
    setSaving(true);
    try {
      await donorApi.updateProfile({ pushNotificationsEnabled: value });
    } catch (err: any) {
      setPushEnabled(!value);
      alert(t("couldntSave"), apiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const togglePref = async (key: PrefKey, value: boolean) => {
    const previous = prefs;
    setPrefs({ ...prefs, [key]: value });
    try {
      await userApi.updatePreferences({ notificationPrefs: { [key]: value } });
    } catch (err: any) {
      setPrefs(previous);
      alert(t("couldntSave"), apiError(err).message);
    }
  };

  const header = (
    <AuthHeader
      title={t("notificationPreferencesTitle")}
      onBack={() => router.back()}
    />
  );
  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        {header}
        <ScreenLoader />
      </View>
    );
  }

  const renderRow = (
    title: string,
    desc: string,
    value: boolean,
    onChange: (v: boolean) => void,
    last: boolean,
    disabled?: boolean,
  ) => (
    <View key={title}>
      <View style={[styles.row, { flexDirection: rowDir }]}>
        <View style={{ flex: 1, [isRTL ? "marginLeft" : "marginRight"]: 12 }}>
          <Text style={[styles.rowTitle, { color: d.ink, textAlign: align }]}>
            {title}
          </Text>
          <Text style={[styles.rowDesc, { color: d.muted, textAlign: align }]}>
            {desc}
          </Text>
        </View>
        <Toggle value={value} onChange={onChange} disabled={disabled} />
      </View>
      {!last && <Divider />}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      {header}
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 17,
          paddingTop: 14,
          paddingBottom: 100,
        }}
      >
        {role === "donor" && (
          <View
            style={[
              styles.banner,
              {
                flexDirection: rowDir,
                backgroundColor: d.redTint,
                borderColor: d.dark ? d.red + "66" : "#F1CFCB",
              },
            ]}
          >
            <Icon symbol="emergency" size="small" color={d.red} />
            <Text
              style={[
                styles.bannerText,
                { color: d.dark ? d.red : "#8E2A21", textAlign: align },
                isRTL ? { marginRight: 10 } : { marginLeft: 10 },
              ]}
            >
              {t("notifEmergencyBanner")}
            </Text>
          </View>
        )}

        {/* Master push switch — the real, server-stored setting */}
        <SectionLabel style={{ marginTop: 16 }}>
          {t("pushNotifications")}
        </SectionLabel>
        <Card style={{ marginTop: 5 }}>
          {renderRow(
            t("pushNotifications"),
            t("pushNotificationsDesc"),
            pushEnabled,
            togglePush,
            true,
            saving,
          )}
        </Card>

        {SECTIONS.map((sec) => (
          <View key={sec.title}>
            <SectionLabel style={{ marginTop: 16 }}>
              {t(sec.title)}
            </SectionLabel>
            <Card style={{ marginTop: 5 }}>
              {sec.rows.map((r, i) =>
                renderRow(
                  t(r.title),
                  t(r.desc),
                  prefs[r.key],
                  (v) => togglePref(r.key, v),
                  i === sec.rows.length - 1,
                ),
              )}
            </Card>
          </View>
        ))}

      </ScrollView>
    </View>
  );
}

const styles = {
  row: {
    alignItems: "center" as const,
    minHeight: 65,
    paddingVertical: 13,
    paddingHorizontal: 15,
  },
  rowTitle: { ...textStyle("body", "semibold") },
  rowDesc: { ...textStyle("bodySmall"), marginTop: 2 },
  banner: {
    borderWidth: 1,
    borderRadius: 11,
    paddingVertical: 13,
    paddingHorizontal: 14,
    alignItems: "flex-start" as const,
  },
  bannerText: { flex: 1, ...textStyle("label", "regular") },
};
