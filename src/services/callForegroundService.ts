// ============================================================================
// Keeps a LIVE call alive when the user leaves the app (opens WhatsApp, a video, the home screen...).
//
// ROOT CAUSE of "the call is lost when I use another app": on Android a call lives in an ordinary
// background process. The moment the user switches apps, the phone is free to freeze it (Oppo, Infinix,
// Xiaomi... do this aggressively), cut its microphone (Android 11+ blocks background mic capture) and
// stop its network, so the WebRTC link drops and the app gives up with "connection lost".
//
// The fix every calling app uses: run a FOREGROUND SERVICE with the "microphone" type for as long as
// the call is live. Android then treats the app as actively in a call: it shows the green mic
// indicator, keeps the process and network alive, and keeps the mic open in the background.
// The user sees an ongoing "Call in progress" notification that returns them to the call when tapped.
//
// Lifecycle is tied 1:1 to the call audio session (see audioRouteService.ts), so it starts when a
// call screen starts and stops on EVERY way a call can end. Everything here is a safe no-op on iOS
// (iOS keeps calls alive with the "audio"/"voip" background modes) and in builds without Notifee.
// ============================================================================
import { Platform } from "react-native";

let notifee: any = null;
let nf: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const mod = require("@notifee/react-native");
  notifee = mod.default ?? mod;
  nf = mod;
} catch {
  notifee = null;
}

export const ACTIVE_CALL_CHANNEL = "active_call_v1";
const ACTIVE_CALL_NOTIFICATION_ID = "active_call";

// Notifee needs a long-running task for a foreground service. It must be registered once, as early
// as possible (this module is imported from pushHandlers, which index.js loads first). The promise
// intentionally never resolves: the service lives until stopForegroundService() is called.
let runnerRegistered = false;
const registerRunner = () => {
  if (runnerRegistered || !notifee || Platform.OS !== "android") return;
  runnerRegistered = true;
  try {
    notifee.registerForegroundService(() => new Promise<void>(() => {}));
  } catch (err) {
    console.warn("[callFgs] could not register foreground service runner", err);
  }
};
registerRunner();

let running = false;

/** Starts the "Call in progress" foreground service. Idempotent; never throws. */
export const startCallForegroundService = async (peerName?: string) => {
  if (!notifee || Platform.OS !== "android" || running) return;
  running = true;
  try {
    registerRunner();
    await notifee.createChannel({
      id: ACTIVE_CALL_CHANNEL,
      name: "Ongoing call / جاری کال",
      importance: nf?.AndroidImportance?.LOW ?? 2, // silent: it is a status, not a ring
      vibration: false,
    });
    await notifee.displayNotification({
      id: ACTIVE_CALL_NOTIFICATION_ID,
      title: "Call in progress / کال جاری ہے",
      body: peerName ? `Voice call with ${peerName}` : "Tap to return to your call",
      data: { type: "ACTIVE_CALL" },
      android: {
        channelId: ACTIVE_CALL_CHANNEL,
        asForegroundService: true,
        // Android 14+ requires the declared type; microphone is what a voice call needs.
        foregroundServiceTypes: nf?.AndroidForegroundServiceType
          ? [nf.AndroidForegroundServiceType.FOREGROUND_SERVICE_TYPE_MICROPHONE]
          : undefined,
        ongoing: true,
        onlyAlertOnce: true,
        category: nf?.AndroidCategory?.CALL,
        smallIcon: "ic_launcher",
        pressAction: { id: "default", launchActivity: "default" },
      },
    });
    console.log("[callFgs] foreground service started");
  } catch (err) {
    // Never let this break the call itself: without the service the call still works, it is just
    // not protected against the phone freezing the app in the background.
    running = false;
    console.warn("[callFgs] could not start foreground service:", err);
  }
};

/** Stops the foreground service and removes its notification. Idempotent; never throws. */
export const stopCallForegroundService = async () => {
  if (!notifee || Platform.OS !== "android" || !running) return;
  running = false;
  try {
    await notifee.stopForegroundService();
  } catch {}
  try {
    await notifee.cancelNotification(ACTIVE_CALL_NOTIFICATION_ID);
  } catch {}
  console.log("[callFgs] foreground service stopped");
};
