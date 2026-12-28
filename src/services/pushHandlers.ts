// Single registration point for background push handling in JavaScript.
//
// FCM's background message handler and Notifee's background event handler can each have only ONE
// registration for the whole app. They serve chat pushes (chat_v2 / chat_read, see chatPush.ts).
// Calls are not handled here: their pushes go straight to native code (modules/incoming-calls), which
// does not wait for JavaScript. Blood-request notifications are ordinary notifications: tapping one is
// routed by src/utils/notificationRouting.ts to the exact request in the Requests tab.
//
// Both native modules are loaded defensively: without them the app still works.
import { AppRegistry, Platform } from "react-native";
import { handleChatDataMessage, handleChatNotifeeEvent } from "./chatPush";
import { getMessagingApi } from "./firebaseMessaging";

let notifee: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const mod = require("@notifee/react-native");
  notifee = mod.default ?? mod;
} catch {
  notifee = null;
}

let registered = false;
/** Call once at import time from app/_layout.tsx (and from index.js, so it also runs when the app is killed). */
export function registerPushHandlers() {
  if (registered) return;
  registered = true;
  // Started and ended by the native side for the length of a call: Android then keeps this app's timers going
  // in the background (see IncomingCallsModule.kt)
  if (Platform.OS === "android") AppRegistry.registerHeadlessTask("OngoingCall", () => () => new Promise(() => {}));
  try {
    const messaging = getMessagingApi();
    if (!messaging) {
      console.warn("[pushHandlers] Firebase messaging NOT available: background/killed-app push handler NOT registered");
    } else {
      messaging.setBackgroundMessageHandler(async (msg: any) => {
        await handleChatDataMessage(msg?.data, { background: true });
      });
      messaging.onMessage(async (msg: any) => {
        await handleChatDataMessage(msg?.data);
      });
    }
    notifee?.onBackgroundEvent(async ({ type, detail }: any) => {
      handleChatNotifeeEvent({ type, detail });
    });
  } catch (err) {
    console.warn("[pushHandlers] could not register handlers", err);
  }
}
