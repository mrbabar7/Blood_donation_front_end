import React, { useCallback, useEffect, useState } from "react";
import { Linking, PermissionsAndroid, Platform, Pressable, View } from "react-native";
import { useLanguage } from "../context/LanguageContext";
import AppText from "./AppText";
import { SettingsCard, SettingsNote, SettingsTick, SettingsTile } from "./SettingsKit";
import { useDesign } from "../theme/redesign";
import { ensurePermission, getPermissionStatus, onAppForeground } from "../services/permissionService";

// ============================================================================
// The live checklist of everything the phone needs so an incoming call can ring while the app is
// in the background or closed. Shared by the first-run sheet (CallSetupSheet) and the Profile
// screen (app/call-alerts-setup.tsx).
//
// Honest limit (also told to the user): a phone's battery / auto-start switches cannot be read by
// any app, so those rows are "open settings" rows with no live status.
// ============================================================================

export const CALL_SETUP_KEY = "call_setup_prompted_v1";

let notifee: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const mod = require("@notifee/react-native");
  notifee = mod.default ?? mod;
} catch {
  notifee = null;
}

type Status = "ok" | "todo" | "info";
const ICONS = { notif: "notifications-outline", mic: "mic-outline", battery: "battery-half-outline", bt: "bluetooth-outline", auto: "rocket-outline", full: "phone-portrait-outline" } as const;

export const CALL_COPY = {
  en: {
    title: "Call alerts setup",
    ready: "{n} of {total} ready",
    intro: "Allow the items below so calls ring when the app is closed. You only do this once.",
    notif: "Notifications",
    notifDesc: "Needed to show an incoming-call alert.",
    mic: "Microphone",
    micDesc: "Needed to talk during a call.",
    battery: "Battery: don't restrict",
    batteryDesc: "Set this app to “Unrestricted” so the phone doesn't stop it from ringing.",
    auto: "Auto-start",
    autoDesc: "On Oppo, Infinix, Xiaomi, Vivo and similar phones, allow auto-start.",
    full: "Full-screen call alerts",
    fullDesc: "Android 14+: allow this app to show calls over the lock screen.",
    bt: "Nearby devices (Bluetooth)",
    btDesc: "Android 12+: lets calls use your Bluetooth headset or car.",
    tip: "On some phones, lock the app in the recent-apps list so the phone never closes it.",
    allow: "Allow",
    open: "Open settings",
    done: "On",
    cont: "Continue",
    later: "Not now",
    permTitle: "Permission needed",
    permMsg: "Please enable it in the app settings.",
  },
  ur: {
    title: "کال الرٹس سیٹ اپ",
    ready: "{total} میں سے {n} تیار",
    intro: "نیچے دی گئی چیزوں کی اجازت دیں تاکہ ایپ بند ہونے پر بھی کال کی گھنٹی بجے۔ یہ صرف ایک بار کرنا ہے۔",
    notif: "نوٹیفکیشنز",
    notifDesc: "آنے والی کال کا الرٹ دکھانے کے لیے ضروری ہے۔",
    mic: "مائیکروفون",
    micDesc: "کال کے دوران بات کرنے کے لیے ضروری ہے۔",
    battery: "بیٹری: پابندی نہ لگائیں",
    batteryDesc: "اس ایپ کو “Unrestricted” پر رکھیں تاکہ فون اسے رنگ ہونے سے نہ روکے۔",
    auto: "آٹو اسٹارٹ / بیک گراؤنڈ سرگرمی",
    autoDesc: "Oppo، Infinix، Xiaomi، Vivo اور اسی طرح کے فونز پر اس ایپ کے لیے آٹو اسٹارٹ کی اجازت دیں۔",
    full: "فل اسکرین کال الرٹس",
    fullDesc: "اینڈرائیڈ 14+: لاک اسکرین پر کال دکھانے کی اجازت دیں۔",
    bt: "قریبی آلات (بلوٹوتھ)",
    btDesc: "اینڈرائیڈ 12+: کال کو بلوٹوتھ ہیڈسیٹ یا گاڑی پر چلانے دیتا ہے۔",
    tip: "کچھ فونز پر ایپ کو حالیہ ایپس کی فہرست میں لاک کر دیں تاکہ فون اسے بند نہ کرے۔",
    allow: "اجازت دیں",
    open: "سیٹنگز کھولیں",
    done: "آن",
    cont: "جاری رکھیں",
    later: "ابھی نہیں",
    permTitle: "اجازت درکار ہے",
    permMsg: "براہ کرم ایپ کی سیٹنگز میں اسے آن کریں۔",
  },
} as const;

export function useCallCopy() {
  const { language, isRTL } = useLanguage();
  return { c: language === "ur" ? CALL_COPY.ur : CALL_COPY.en, isRTL };
}

export default function CallAlertsChecklist() {
  const d = useDesign();
  const { c, isRTL } = useCallCopy();
  const isAndroid = Platform.OS === "android";
  const androidVersion = isAndroid ? Number(Platform.Version) : 0;

  const [notifOk, setNotifOk] = useState(false);
  const [micOk, setMicOk] = useState(false);
  const [batteryRestricted, setBatteryRestricted] = useState<boolean | null>(null);
  const [powerActivity, setPowerActivity] = useState(false);
  const [btOk, setBtOk] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setNotifOk((await getPermissionStatus("notifications")) === "granted");
    } catch {}
    try {
      setMicOk((await getPermissionStatus("microphone")) === "granted");
    } catch {}
    if (isAndroid && Number(Platform.Version) >= 31) {
      try {
        setBtOk(await PermissionsAndroid.check("android.permission.BLUETOOTH_CONNECT" as any));
      } catch {}
    }
    if (isAndroid && notifee) {
      try {
        setBatteryRestricted(!!(await notifee.isBatteryOptimizationEnabled()));
      } catch {}
      try {
        const info = await notifee.getPowerManagerInfo();
        setPowerActivity(!!info?.activity);
      } catch {}
    }
  }, [isAndroid]);

  useEffect(() => {
    refresh();
    return onAppForeground(refresh); // returning from system settings re-checks everything
  }, [refresh]);

  const copy = { title: c.permTitle, message: c.permMsg, openSettings: c.open };
  const askNotifications = async () => {
    const ok = await ensurePermission("notifications", copy);
    if (!ok && notifee?.openNotificationSettings) notifee.openNotificationSettings().catch(() => Linking.openSettings());
    refresh();
  };
  const askMic = async () => {
    await ensurePermission("microphone", copy);
    refresh();
  };
  const openBattery = () =>
    (notifee?.openBatteryOptimizationSettings?.() ?? Promise.reject()).catch(() => Linking.openSettings());
  const openAutoStart = () =>
    (notifee?.openPowerManagerSettings?.() ?? Promise.reject()).catch(() => Linking.openSettings());
  const openFullScreen = () => Linking.openSettings();
  const askBluetooth = async () => {
    try {
      await PermissionsAndroid.request("android.permission.BLUETOOTH_CONNECT" as any);
    } catch {}
    refresh();
  };

  type Row = { key: keyof typeof ICONS; title: string; desc: string; status: Status; action: () => void; label: string };
  const rows: Row[] = [
    { key: "notif", title: c.notif, desc: c.notifDesc, status: notifOk ? "ok" : "todo", action: askNotifications, label: c.allow },
    { key: "mic", title: c.mic, desc: c.micDesc, status: micOk ? "ok" : "todo", action: askMic, label: c.allow },
  ];
  if (isAndroid) {
    rows.push({
      key: "battery",
      title: c.battery,
      desc: c.batteryDesc,
      status: batteryRestricted === null ? "info" : batteryRestricted ? "todo" : "ok",
      action: openBattery,
      label: c.open,
    });
    if (androidVersion >= 31) {
      rows.push({ key: "bt", title: c.bt, desc: c.btDesc, status: btOk ? "ok" : "todo", action: askBluetooth, label: c.allow });
    }
    if (powerActivity) {
      rows.push({ key: "auto", title: c.auto, desc: c.autoDesc, status: "info", action: openAutoStart, label: c.open });
    }
    if (androidVersion >= 34) {
      rows.push({ key: "full", title: c.full, desc: c.fullDesc, status: "info", action: openFullScreen, label: c.open });
    }
  }

  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";
  // Only what the app can check counts; for the "open settings" rows it can't know
  const checkable = rows.filter((r) => r.status !== "info");
  const ready = checkable.filter((r) => r.status === "ok").length;
  return (
    <View>
      <AppText testID="call-ready" variant="h3" accessibilityLiveRegion="polite" style={{ color: d.ink, textAlign: align }}>{c.ready.replace("{n}", String(ready)).replace("{total}", String(checkable.length))}</AppText>
      <View accessible={false} style={{ flexDirection: row, gap: 6, marginTop: 10 }}>
        {checkable.map((r, i) => <View key={r.key} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i < ready ? d.buttonBottom : d.track }} />)}
      </View>
      <AppText variant="body" style={{ color: d.text2, textAlign: align, marginTop: 12, marginBottom: 16 }}>{c.intro}</AppText>
      <SettingsCard>
        {rows.map((r, i) => (
          <View key={r.key} style={{ padding: 14, borderBottomColor: d.divider, borderBottomWidth: i === rows.length - 1 ? 0 : 1 }}>
            <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
              <SettingsTile icon={ICONS[r.key]} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="button" style={{ color: d.ink, textAlign: align }}>{r.title}</AppText>
                <AppText variant="label" weight="regular" style={{ color: d.muted, textAlign: align }}>{r.desc}</AppText>
              </View>
              {r.status === "ok" && <SettingsTick>{c.done}</SettingsTick>}
            </View>
            {r.status !== "ok" && (
              <Pressable testID={`call-${r.key}`} onPress={r.action} accessibilityRole="button" accessibilityLabel={`${r.label}, ${r.title}`} style={({ pressed }) => ({ marginTop: 12, minHeight: 44, borderRadius: 30, alignItems: "center", justifyContent: "center", backgroundColor: r.label === c.allow ? d.buttonBottom : d.tealTint, opacity: pressed ? 0.8 : 1 })}>
                <AppText variant="button" style={{ color: r.label === c.allow ? "#FFFFFF" : d.teal }}>{r.label}</AppText>
              </Pressable>
            )}
          </View>
        ))}
      </SettingsCard>
      {isAndroid && <SettingsNote symbol="info" style={{ marginTop: 16 }}>{c.tip}</SettingsNote>}
    </View>
  );
}
