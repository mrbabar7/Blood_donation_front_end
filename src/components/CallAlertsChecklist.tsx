import React, { useCallback, useEffect, useState } from "react";
import { PermissionsAndroid, Platform, Pressable, View } from "react-native";
import IncomingCalls, { type PhoneStatus, type SettingsPage } from "../../modules/incoming-calls";
import { alertRows, type AlertItem, type AlertRow } from "../calls/alerts";
import { autoStartSteps, batterySteps, useCallAlertsText } from "../i18n/callAlertsTranslations";
import { ensurePermission, getPermissionStatus, onAppForeground, openAppSettings } from "../services/permissionService";
import { useDesign } from "../theme/redesign";
import AppText from "./AppText";
import { SettingsCard, SettingsHeading, SettingsNote, SettingsTick, SettingsTile } from "./SettingsKit";

// Everything a phone needs so that a call can ring while the app is closed, with its real state where the
// phone tells it. Nothing is asked for until its button is pressed.

const ICON = {
  notifications: "notifications-outline", callChannel: "volume-high-outline", microphone: "mic-outline", fullScreen: "phone-portrait-outline",
  battery: "battery-half-outline", autoStart: "rocket-outline", popups: "lock-open-outline", bluetooth: "bluetooth-outline",
} as const;
const BLUETOOTH = "android.permission.BLUETOOTH_CONNECT" as any;
const API = Platform.OS === "android" ? Number(Platform.Version) : 0;

export default function CallAlertsChecklist() {
  const d = useDesign();
  const { c, lang, isRTL } = useCallAlertsText();
  const [state, setState] = useState<{ notifications: boolean; microphone: boolean; bluetooth: boolean | null; phone: PhoneStatus | null } | null>(null);

  const refresh = useCallback(async () => {
    const [notifications, microphone, bluetooth] = await Promise.all([
      getPermissionStatus("notifications"), getPermissionStatus("microphone"),
      API >= 31 ? PermissionsAndroid.check(BLUETOOTH).catch(() => false) : null,
    ]);
    setState({ notifications: notifications === "granted", microphone: microphone === "granted", bluetooth, phone: IncomingCalls.status() });
  }, []);
  useEffect(() => {
    void refresh();
    return onAppForeground(refresh); // back from the phone's settings
  }, [refresh]);

  const denied = { title: c.deniedTitle, message: c.deniedBody, openSettings: c.open, cancel: c.cancel };
  const press: Record<AlertItem, () => unknown> = {
    notifications: () => ensurePermission("notifications", denied),
    microphone: () => ensurePermission("microphone", denied),
    bluetooth: async () => {
      if ((await PermissionsAndroid.request(BLUETOOTH)) === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) openAppSettings();
    },
    callChannel: () => page("callChannel"), fullScreen: () => page("fullScreen"), battery: () => page("battery"), autoStart: () => page("autoStart"), popups: () => page("popups"),
  };
  const page = (which: SettingsPage) => { if (!IncomingCalls.openSettings(which)) openAppSettings(); };

  if (!state) return null;
  const { needed, optional } = alertRows({ ...state, androidApi: API });
  const missing = needed.filter((r) => r.state === "off").length;
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";
  const brand = state.phone?.brand;
  const why = ({ item, state: s }: AlertRow): string => {
    if (item === "autoStart") return `${(brand && autoStartSteps[brand]?.[lang]) ?? ""} ${c.unknown}`.trim();
    if (item === "popups") return `${c.popupsWhy} ${c.unknown}`;
    if (item === "battery") return (brand && batterySteps[brand]?.[lang]) || c.batteryWhy;
    if (s === "off" && item === "notifications") return c.notificationsOff;
    if (s === "off" && item === "microphone") return c.microphoneOff;
    return c[`${item}Why` as const];
  };

  const group = (rows: AlertRow[], main: boolean) => (
    <SettingsCard>
      {rows.map((r, i) => {
        const asks = r.item === "notifications" || r.item === "microphone" || r.item === "bluetooth";
        const label = asks ? c.allow : c.open;
        return (
          <View key={r.item} testID={`alerts-${r.item}-${r.state}`} style={{ padding: 14, borderBottomColor: d.divider, borderBottomWidth: i === rows.length - 1 ? 0 : 1 }}>
            <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
              <SettingsTile icon={ICON[r.item]} danger={main && r.state === "off"} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="button" style={{ color: d.ink, textAlign: align }}>{c[r.item]}</AppText>
                <AppText variant="label" weight="regular" style={{ color: d.muted, textAlign: align }}>{why(r)}</AppText>
              </View>
              {r.state === "on" ? <SettingsTick>{c.on}</SettingsTick> : null}
            </View>
            {r.state !== "on" ? (
              <Pressable
                testID={`alerts-open-${r.item}`}
                onPress={async () => { await press[r.item](); await refresh(); }}
                accessibilityRole="button"
                accessibilityLabel={`${label}, ${c[r.item]}`}
                style={({ pressed }) => ({ marginTop: 12, minHeight: 44, borderRadius: 30, alignItems: "center", justifyContent: "center", backgroundColor: main ? d.btn : d.tealTint, opacity: pressed ? 0.8 : 1 })}
              >
                <AppText variant="button" style={{ color: main ? d.btnInk : d.teal }}>{label}</AppText>
              </Pressable>
            ) : null}
          </View>
        );
      })}
    </SettingsCard>
  );

  return (
    <View>
      <SettingsNote icon={missing ? "alert-circle-outline" : "checkmark-circle-outline"} tone={missing ? "warn" : "info"} style={{ marginBottom: 12 }}>
        {missing ? c.missing.replace("{n}", String(missing)) : c.ready}
      </SettingsNote>
      <AppText variant="body" style={{ color: d.text2, textAlign: align, marginBottom: 14 }}>{c.intro}</AppText>
      <SettingsHeading>{c.needed}</SettingsHeading>
      {group(needed, true)}
      {optional.length ? (
        <>
          <View style={{ height: 14 }} />
          <SettingsHeading>{c.optional}</SettingsHeading>
          <AppText variant="label" weight="regular" style={{ color: d.text2, textAlign: align, marginBottom: 12 }}>{c.optionalIntro}</AppText>
          {group(optional, false)}
          <SettingsNote symbol="info" style={{ marginTop: 16 }}>{c.tip}</SettingsNote>
        </>
      ) : null}
    </View>
  );
}
