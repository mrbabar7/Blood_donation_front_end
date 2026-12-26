// Single registration point for background push handling.
//
// FCM's background message handler and Notifee's background event handler can each have
// only ONE registration for the whole app, so everything that needs them goes through here.
// That is incoming-call pushes (INCOMING_CALL / CALL_CANCELLED, see callPush.ts) and chat
// pushes (chat_v2 / chat_read, see chatPush.ts).
// Blood-request notifications are ordinary notifications: tapping one is routed by
// src/utils/notificationRouting.ts to the exact request in the Requests tab.
//
// Both native modules are loaded defensively: without them the app still works (the call
// simply arrives as a normal notification).
import { handleCallDataMessage, handleCallNotifeeEvent, ensureCallChannels } from "./callPush";
import { handleChatDataMessage, handleChatNotifeeEvent } from "./chatPush";
import { callApi } from "../api/call";
// Imported for its side effect: registers the Notifee foreground-service runner at app start.
import "./callForegroundService";

let notifee: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const mod = require("@notifee/react-native");
  notifee = mod.default ?? mod;
} catch {
  notifee = null;
}

import { getMessagingApi } from "./firebaseMessaging";

let registered = false;
/** Call once at import time from app/_layout.tsx (and from index.js, so it also runs when the app is killed). */
export function registerPushHandlers() {
  if (registered) return;
  registered = true;
  // Create the call notification channels (ringtone + vibration) at app start, so they already
  // exist when the first push arrives - including the visible fallback notification.
  ensureCallChannels().catch(() => {});
  try {
    const messaging = getMessagingApi();
    if (!messaging) {
      console.warn("[pushHandlers] Firebase messaging NOT available: background/killed-app push handler NOT registered");
    } else {
      console.log("[pushHandlers] registering FCM handlers (" + messaging.flavor + " API)");
      messaging.setBackgroundMessageHandler(async (msg: any) => {
        console.log("[pushHandlers] background message received", msg?.data?.type);
        // Diagnostics: the very first thing - tell the server the handler actually ran.
        if (msg?.data?.type === "INCOMING_CALL" && msg?.data?.callId) {
          callApi.ringAck(String(msg.data.callId), 4000, "woke").catch(() => {});
        }
        // background: true => app is not in the foreground, always raise the ring notification.
        if (await handleChatDataMessage(msg?.data, { background: true })) return;
        await handleCallDataMessage(msg?.data, { background: true });
      });
      messaging.onMessage(async (msg: any) => {
        if (await handleChatDataMessage(msg?.data)) return;
        await handleCallDataMessage(msg?.data);
      });
    }
    if (notifee) {
      notifee.onBackgroundEvent(async ({ type, detail }: any) => {
        // Call notifications (Accept / Decline / tap) are handled in callPush.ts.
        if (handleChatNotifeeEvent({ type, detail })) return;
        await handleCallNotifeeEvent({ type, detail });
      });
    }
  } catch (err) {
    console.warn("[pushHandlers] could not register handlers", err);
  }
}
