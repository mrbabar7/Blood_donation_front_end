// Texts of the "Call alerts" checklist, with the way to each switch on the phones that have their own.
// \u2066…\u2069 keeps a menu path left to right inside an Urdu sentence.
import { useLanguage } from "../context/LanguageContext";
import type { PhoneStatus } from "../../modules/incoming-calls";

type Brand = PhoneStatus["brand"];

export const callAlertsTexts = {
  en: {
    title: "Call alerts",
    ready: "Calls can ring on this phone",
    missing: "Needs attention: {n}",
    intro: "Calls ring inside the app without any of this. To ring while the app is closed, your phone needs the first group.",
    needed: "Needed for calls",
    optional: "Optional, if calls still don't ring",
    optionalIntro: "Some phones close apps to save battery. These settings make a missed call less likely, but no app can promise that every phone always rings.",
    notifications: "Notifications",
    notificationsWhy: "Shows an incoming call with Accept and Reject.",
    notificationsOff: "Off: calls ring only while the app is open.",
    callChannel: "Incoming calls sound",
    callChannelWhy: "The \"Incoming calls\" notification category is turned down or off on this phone. Turn on its sound and pop-up.",
    microphone: "Microphone",
    microphoneWhy: "So the other person hears you.",
    microphoneOff: "Off: you can't make or answer calls.",
    fullScreen: "Calls on the lock screen",
    fullScreenWhy: "Shows the caller over the whole locked screen. Without it you see a notification instead.",
    battery: "Battery: no limits",
    batteryWhy: "Find Blood Donation in the list and choose \"Don't optimize\" or \"Unrestricted\".",
    bluetooth: "Bluetooth headset",
    bluetoothWhy: "Only if you want to talk through a headset or a car.",
    autoStart: "Auto-start",
    popups: "Show on the lock screen",
    popupsWhy: "Under \"Other permissions\", allow \"Show on Lock screen\" and \"Display pop-up windows while running in the background\".",
    allow: "Allow",
    open: "Open settings",
    on: "On",
    unknown: "The phone doesn't tell the app whether this is on.",
    tip: "If someone presses \"Force stop\" for this app, Android blocks every call until it is opened again.",
    deniedTitle: "Allowed only in the settings",
    deniedBody: "The phone no longer asks for this. Turn it on in the app's settings.",
    cancel: "Not now",
  },
  ur: {
    title: "کال الرٹس",
    ready: "اس فون پر کال کی گھنٹی بج سکتی ہے",
    missing: "{n} چیزیں درست کریں",
    intro: "ایپ کھلی ہو تو کال ان کے بغیر بھی آتی ہے۔ ایپ بند ہونے پر گھنٹی بجنے کے لیے پہلا حصہ ضروری ہے۔",
    needed: "کال کے لیے ضروری",
    optional: "اختیاری، اگر پھر بھی گھنٹی نہ بجے",
    optionalIntro: "کچھ فون بیٹری بچانے کے لیے ایپس بند کر دیتے ہیں۔ ان سیٹنگز سے کال رہ جانے کا امکان کم ہوتا ہے، مگر کوئی ایپ ہر فون پر ہمیشہ گھنٹی بجنے کی ضمانت نہیں دے سکتی۔",
    notifications: "نوٹیفکیشنز",
    notificationsWhy: "آنے والی کال قبول اور مسترد کے بٹن کے ساتھ دکھاتا ہے۔",
    notificationsOff: "بند ہے: کال صرف ایپ کھلی ہونے پر آئے گی۔",
    callChannel: "آنے والی کالز کی آواز",
    callChannelWhy: "اس فون پر \"آنے والی کالز\" کے نوٹیفکیشن بند یا خاموش ہیں۔ ان کی آواز اور پاپ اپ آن کریں۔",
    microphone: "مائیکروفون",
    microphoneWhy: "تاکہ دوسرا شخص آپ کی آواز سن سکے۔",
    microphoneOff: "بند ہے: آپ کال نہیں کر سکتے اور نہ جواب دے سکتے ہیں۔",
    fullScreen: "لاک اسکرین پر کال",
    fullScreenWhy: "لاک فون پر کال پوری اسکرین پر دکھاتا ہے۔ اس کے بغیر صرف نوٹیفکیشن آئے گا۔",
    battery: "بیٹری: کوئی پابندی نہیں",
    batteryWhy: "فہرست میں Blood Donation تلاش کریں اور \"Don't optimize\" یا \"Unrestricted\" منتخب کریں۔",
    bluetooth: "بلوٹوتھ ہیڈسیٹ",
    bluetoothWhy: "صرف اگر آپ ہیڈسیٹ یا گاڑی سے بات کرنا چاہیں۔",
    autoStart: "آٹو اسٹارٹ",
    popups: "لاک اسکرین پر دکھائیں",
    popupsWhy: "\"Other permissions\" میں \"Show on Lock screen\" اور \"Display pop-up windows while running in the background\" کی اجازت دیں۔",
    allow: "اجازت دیں",
    open: "سیٹنگز کھولیں",
    on: "آن",
    unknown: "فون ایپ کو نہیں بتاتا کہ یہ آن ہے یا نہیں۔",
    tip: "اگر اس ایپ کو \"Force stop\" کیا جائے تو اسے دوبارہ کھولنے تک اینڈرائیڈ ہر کال روک دیتا ہے۔",
    deniedTitle: "اجازت صرف سیٹنگز سے ملے گی",
    deniedBody: "فون اب اس کے لیے نہیں پوچھتا۔ ایپ کی سیٹنگز میں اسے آن کریں۔",
    cancel: "ابھی نہیں",
  },
} as const;

/** Where the auto-start switch is, by the maker's own menu names. They can differ between versions. */
export const autoStartSteps: Partial<Record<Brand, { en: string; ur: string }>> = {
  xiaomi: { en: "Security app > Manage apps > Permissions > Background autostart. Turn on Blood Donation.", ur: "\u2066Security app > Manage apps > Permissions > Background autostart\u2069 میں Blood Donation آن کریں۔" },
  oppo: { en: "Settings > Apps > Auto launch. Turn on Blood Donation. In Settings > Battery, allow its background activity.", ur: "\u2066Settings > Apps > Auto launch\u2069 میں Blood Donation آن کریں۔ \u2066Settings > Battery\u2069 میں اس کی بیک گراؤنڈ سرگرمی کی اجازت دیں۔" },
  realme: { en: "Settings > Apps > Auto launch. Turn on Blood Donation. In Settings > Battery, allow its background activity.", ur: "\u2066Settings > Apps > Auto launch\u2069 میں Blood Donation آن کریں۔ \u2066Settings > Battery\u2069 میں اس کی بیک گراؤنڈ سرگرمی کی اجازت دیں۔" },
  vivo: { en: "Settings > Apps > Permission management > Autostart. Turn on Blood Donation. In Battery, allow high background power use.", ur: "\u2066Settings > Apps > Permission management > Autostart\u2069 میں Blood Donation آن کریں۔ Battery میں زیادہ بیک گراؤنڈ استعمال کی اجازت دیں۔" },
  infinix: { en: "Phone Master app > Toolbox > Auto-start management. Turn on Blood Donation.", ur: "\u2066Phone Master app > Toolbox > Auto-start management\u2069 میں Blood Donation آن کریں۔" },
  tecno: { en: "Phone Master app > Toolbox > Auto-start management. Turn on Blood Donation.", ur: "\u2066Phone Master app > Toolbox > Auto-start management\u2069 میں Blood Donation آن کریں۔" },
  huawei: { en: "Settings > Battery > App launch. Switch Blood Donation to manual and turn on all three.", ur: "\u2066Settings > Battery > App launch\u2069 میں Blood Donation کو Manual کریں اور تینوں سوئچ آن کریں۔" },
};
/** Samsung has no auto-start switch, but puts apps to sleep. */
export const batterySteps: Partial<Record<Brand, { en: string; ur: string }>> = {
  samsung: { en: "Choose \"Unrestricted\" for Blood Donation. In Battery > Background usage limits, make sure it is not under \"Sleeping apps\".", ur: "Blood Donation کے لیے \"Unrestricted\" منتخب کریں۔ \u2066Battery > Background usage limits\u2069 میں دیکھیں کہ یہ \"Sleeping apps\" میں نہ ہو۔" },
};

export function useCallAlertsText() {
  const { language, isRTL } = useLanguage();
  const lang = language === "ur" ? "ur" : "en";
  return { c: callAlertsTexts[lang], lang: lang as "en" | "ur", isRTL };
}
