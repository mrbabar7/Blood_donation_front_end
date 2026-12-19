import React, { useCallback, useEffect, useState } from "react";
import { Linking, PermissionsAndroid, Platform, Text, View } from "react-native";
import { textStyle } from "../theme/typography";
import { useLanguage } from "../context/LanguageContext";
import { Card, SmallButton } from "./DesignKit";
import GradientTile from "./GradientTile";
import Icon from "./Icon";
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

export const CALL_COPY = {
  en: {
    title: "Call alerts setup",
    intro:
      "To hear incoming calls when the app is in the background or closed, please allow the items below. It takes about a minute and you only do it once.",
    notif: "Notifications",
    notifDesc: "Needed to show an incoming-call alert.",
    mic: "Microphone",
    micDesc: "Needed to talk during a call.",
    battery: "Battery: don't restrict",
    batteryDesc: "Set this app to “Unrestricted” so the phone doesn't stop it from ringing.",
    auto: "Auto-start / background activity",
    autoDesc: "On Oppo, Infinix, Xiaomi, Vivo and similar phones, allow auto-start for this app.",
    full: "Full-screen call alerts",
    fullDesc: "Android 14+: allow this app to show calls over the lock screen.",
    bt: "Nearby devices (Bluetooth)",
    btDesc: "Android 12+: lets calls use your Bluetooth headset or car.",
    tip: "Tip: on some phones, lock the app in the recent-apps list so the phone never closes it.",
    allow: "Allow",
    open: "Open settings",
    done: "On",
    finish: "Done",
    cont: "Continue",
    later: "Not now",
    permTitle: "Permission needed",
    permMsg: "Please enable it in the app settings.",
  },
  ur: {
    title: "کال الرٹس سیٹ اپ",
    intro:
      "ایپ بیک گراؤنڈ یا بند ہونے پر آنے والی کالز سننے کے لیے نیچے دی گئی چیزوں کی اجازت دیں۔ اس میں تقریباً ایک منٹ لگتا ہے اور یہ صرف ایک بار کرنا ہے۔",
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
    tip: "مشورہ: کچھ فونز پر ایپ کو حالیہ ایپس کی فہرست میں لاک کر دیں تاکہ فون اسے بند نہ کرے۔",
    allow: "اجازت دیں",
    open: "سیٹنگز کھولیں",
    done: "آن",
    finish: "مکمل",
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

  type Row = { key: string; title: string; desc: string; status: Status; action: () => void; label: string };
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
  return (
    <View>
      {rows.map((r) => (
        <Card key={r.key} style={{ padding: 14, marginBottom: 12 }}>
          <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center" }}>
            <View style={{ [isRTL ? "marginLeft" : "marginRight"]: 12 }}>
              <GradientTile kind={r.key === "mic" ? "indigo" : r.key === "battery" ? "amber" : r.key === "bt" ? "indigo" : "teal"} size={40}>
                <Icon
                  name={r.key === "notif" ? "notifications-outline" : r.key === "mic" ? "mic-outline" : r.key === "battery" ? "battery-half-outline" : r.key === "bt" ? "bluetooth-outline" : r.key === "auto" ? "rocket-outline" : "phone-portrait-outline"}
                  size="medium"
                  color="#FFFFFF"
                />
              </GradientTile>
            </View>
            <View style={{ flex: 1, [isRTL ? "marginLeft" : "marginRight"]: 12 }}>
              <Text style={{ color: d.ink, ...textStyle("h4"), textAlign: align }}>{r.title}</Text>
              <Text style={{ color: d.muted, ...textStyle("label", "regular"), marginTop: 3, textAlign: align }}>{r.desc}</Text>
            </View>
            {r.status === "ok" ? (
              <View style={{ flexDirection: "row", alignItems: "center" }}><Icon name="checkmark-circle" size="medium" color={d.green} /><Text style={{ color: d.green, ...textStyle("label", "bold"), marginHorizontal: 4 }}>{c.done}</Text></View>
            ) : (
              <SmallButton label={r.label} onPress={r.action} variant={r.status === "todo" ? "primary" : "outline"} />
            )}
          </View>
        </Card>
      ))}
      {isAndroid && <Text style={{ color: d.muted, ...textStyle("label", "regular"), textAlign: align, marginTop: 4 }}>{c.tip}</Text>}
    </View>
  );
}
