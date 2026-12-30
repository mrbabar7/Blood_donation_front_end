// What JavaScript has to register before any screen is shown.
//
// Pushes are not handled here: calls and chats go straight to native code (modules/incoming-calls),
// which does not wait for JavaScript. Everything else is an ordinary notification, whose tap is
// routed by src/utils/notificationRouting.ts.
import { AppRegistry, Platform } from "react-native";

let registered = false;
/** Call once at import time from app/_layout.tsx (and from index.js, before the screens load). */
export function registerPushHandlers() {
  if (registered) return;
  registered = true;
  // Started and ended by the native side for the length of a call: Android then keeps this app's timers going
  // in the background (see IncomingCallsModule.kt)
  if (Platform.OS === "android") AppRegistry.registerHeadlessTask("OngoingCall", () => () => new Promise(() => {}));
}
