import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, Modal, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { donorApi } from "../src/api/donor";
import { userApi, NotificationPrefs, QuietHours } from "../src/api/user";
import { apiError } from "../src/api/client";
import { useLanguage } from "../src/context/LanguageContext";
import { useRole } from "../src/context/RoleContext";
import { useAlert } from "../src/context/AlertContext";
import ScreenLoader from "../src/components/ScreenLoader";
import { AuthHeader } from "../src/components/AuthKit";
import {
  Card,
  Divider,
  SectionLabel,
  SmallButton,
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
  incomingCalls: true,
  eligibilityReminders: true,
};
const DEFAULT_QUIET: QuietHours = { enabled: true, startHour: 23, endHour: 6 };

// 24h hour -> "11 PM" / "6 AM"
const hourLabel = (h: number) =>
  `${((h + 11) % 12) + 1} ${h < 12 ? "AM" : "PM"}`;

type Row = { key: PrefKey; title: TranslationKey; desc: TranslationKey };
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
      { key: "incomingCalls", title: "notifCalls", desc: "notifCallsDesc" },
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
  const { t, isRTL } = useLanguage();
  const { role } = useRole();
  const alert = useAlert();
  const router = useRouter();
  const [pushEnabled, setPushEnabled] = useState(true);
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULTS);
  const [quiet, setQuiet] = useState<QuietHours>(DEFAULT_QUIET);
  const [quietOpen, setQuietOpen] = useState(false);
  const [draft, setDraft] = useState<QuietHours>(DEFAULT_QUIET);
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
          setQuiet({ ...DEFAULT_QUIET, ...res.data.quietHours });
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

  const openQuiet = () => {
    setDraft(quiet);
    setQuietOpen(true);
  };

  const saveQuiet = async () => {
    try {
      const res = await userApi.updatePreferences({ quietHours: draft });
      setQuiet({ ...DEFAULT_QUIET, ...res.data.quietHours });
      setQuietOpen(false);
    } catch (err: any) {
      alert(t("couldntSave"), apiError(err).message);
    }
  };

  const stepHour = (key: "startHour" | "endHour", delta: number) =>
    setDraft((q) => ({ ...q, [key]: (q[key] + delta + 24) % 24 }));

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

        <SectionLabel style={{ marginTop: 16 }}>
          {t("notifSecQuiet")}
        </SectionLabel>
        <Card style={{ marginTop: 5 }}>
          <View style={[styles.row, { flexDirection: rowDir }]}>
            <View style={{ flex: 1 }}>
              <Text
                style={[styles.rowTitle, { color: d.ink, textAlign: align }]}
              >
                {quiet.enabled
                  ? `${hourLabel(quiet.startHour)} – ${hourLabel(quiet.endHour)}`
                  : t("quietOff")}
              </Text>
              <Text
                style={[styles.rowDesc, { color: d.muted, textAlign: align }]}
              >
                {t("notifQuietDesc")}
              </Text>
            </View>
            <Text
              onPress={openQuiet}
              suppressHighlighting
              style={{ ...textStyle("label", "semibold"), color: d.teal }}
            >
              {t("editWord")}
            </Text>
          </View>
        </Card>
      </ScrollView>

      {/* Quiet-hours editor */}
      <Modal
        visible={quietOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setQuietOpen(false)}
      >
        <Pressable
          style={{
            flex: 1,
            backgroundColor: d.scrim,
            justifyContent: "center",
            padding: 24,
          }}
          onPress={() => setQuietOpen(false)}
        >
          <Pressable
            onPress={() => {}}
            style={{
              backgroundColor: d.surface,
              borderRadius: 16,
              padding: 18,
              borderWidth: 1,
              borderColor: d.border,
            }}
          >
            <Text
              style={{
                ...textStyle("bodyLarge", "semibold"),
                color: d.ink,
                textAlign: align,
              }}
            >
              {t("quietTitle")}
            </Text>
            <View
              style={{
                flexDirection: rowDir,
                alignItems: "center",
                marginTop: 14,
              }}
            >
              <View
                style={{ flex: 1, [isRTL ? "marginLeft" : "marginRight"]: 12 }}
              >
                <Text
                  style={{
                    ...textStyle("body", "semibold"),
                    color: d.ink,
                    textAlign: align,
                  }}
                >
                  {t("quietEnable")}
                </Text>
                <Text
                  style={{
                    ...textStyle("bodySmall"),
                    color: d.muted,
                    textAlign: align,
                  }}
                >
                  {t("quietEnableDesc")}
                </Text>
              </View>
              <Toggle
                value={draft.enabled}
                onChange={(v) => setDraft((q) => ({ ...q, enabled: v }))}
              />
            </View>
            {draft.enabled && (
              <View style={{ marginTop: 16 }}>
                {(["startHour", "endHour"] as const).map((k) => (
                  <View
                    key={k}
                    style={{
                      flexDirection: rowDir,
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginBottom: 10,
                    }}
                  >
                    <Text
                      style={{
                        ...textStyle("body", "medium"),
                        color: d.ink,
                      }}
                    >
                      {k === "startHour" ? t("quietFrom") : t("quietTo")}
                    </Text>
                    <View
                      style={{ flexDirection: "row", alignItems: "center" }}
                    >
                      <Pressable
                        onPress={() => stepHour(k, -1)}
                        accessibilityRole="button"
                        style={{
                          width: 40,
                          height: 39,
                          borderRadius: 8,
                          backgroundColor: d.segment,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Icon
                          symbol="remove"
                          size="small"
                          tone="secondary"
                        />
                      </Pressable>
                      <Text
                        style={{
                          width: 72,
                          textAlign: "center",
                          ...textStyle("button", "semibold", "mono"),
                          color: d.ink,
                        }}
                      >
                        {hourLabel(draft[k])}
                      </Text>
                      <Pressable
                        onPress={() => stepHour(k, 1)}
                        accessibilityRole="button"
                        style={{
                          width: 40,
                          height: 39,
                          borderRadius: 8,
                          backgroundColor: d.segment,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Icon symbol="add" size="small" tone="secondary" />
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            )}
            <View style={{ flexDirection: rowDir, marginTop: 10 }}>
              <SmallButton
                label={t("cancel")}
                variant="outline"
                ink
                flex
                height={45}
                style={{ borderRadius: 14 }}
                onPress={() => setQuietOpen(false)}
              />
              <View style={{ width: 8 }} />
              <SmallButton
                label={t("saveWord")}
                variant="primary"
                flex
                height={45}
                style={{ borderRadius: 14 }}
                onPress={saveQuiet}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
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
