// ============================================================================
// One safe doorway to @react-native-firebase/messaging.
//
// WHY THIS EXISTS (root-cause fix): the app used the OLD namespaced API
//     require("@react-native-firebase/messaging").default  ->  messaging().setBackgroundMessageHandler(...)
// but the installed library is v26. React Native Firebase deprecated that namespaced API in v22
// and moved to the modular API (getMessaging() + setBackgroundMessageHandler(messaging, fn)).
// On a version where the old entry point is gone, `.default` is undefined, the old code saw
// "messaging is not available" and SILENTLY skipped registering the push handlers - so no
// background / killed-state handler ever ran (exactly what the server logs showed: no "app woke").
//
// This wrapper prefers the modular API and falls back to the namespaced one, so it works on
// either, and it logs loudly instead of failing silently.
// ============================================================================

export type MessagingApi = {
  flavor: "modular" | "namespaced";
  setBackgroundMessageHandler: (handler: (msg: any) => Promise<any>) => void;
  onMessage: (handler: (msg: any) => any) => () => void;
  requestPermission: () => Promise<any>;
  registerDeviceForRemoteMessages: () => Promise<any>;
  getToken: () => Promise<string>;
  /** Tap on a notification Firebase displayed while the app was in the background. */
  onNotificationOpenedApp?: (handler: (msg: any) => any) => () => void;
  /** The Firebase-displayed notification that cold-started the app, if any. */
  getInitialNotification?: () => Promise<any>;
  AuthorizationStatus: { AUTHORIZED: any; PROVISIONAL: any };
};

let cached: MessagingApi | null | undefined;

export function getMessagingApi(): MessagingApi | null {
  if (cached !== undefined) return cached;
  cached = null;
  let mod: any = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    mod = require("@react-native-firebase/messaging");
  } catch (e: any) {
    console.warn("[firebaseMessaging] native module not available in this build:", e?.message ?? e);
    return cached;
  }

  try {
    if (typeof mod.getMessaging === "function") {
      // Modular API (v22+): free functions that take the messaging instance.
      const inst = mod.getMessaging();
      const call = (name: string, ...args: any[]) => {
        if (typeof mod[name] !== "function") throw new Error(`messaging.${name} missing (modular)`);
        return mod[name](inst, ...args);
      };
      cached = {
        flavor: "modular",
        setBackgroundMessageHandler: (h) => call("setBackgroundMessageHandler", h),
        onMessage: (h) => call("onMessage", h),
        requestPermission: () => call("requestPermission"),
        registerDeviceForRemoteMessages: () => call("registerDeviceForRemoteMessages"),
        getToken: () => call("getToken"),
        onNotificationOpenedApp: (h) => call("onNotificationOpenedApp", h),
        getInitialNotification: () => call("getInitialNotification"),
        AuthorizationStatus: mod.AuthorizationStatus ?? mod.default?.AuthorizationStatus ?? { AUTHORIZED: 1, PROVISIONAL: 2 },
      };
    } else if (typeof mod.default === "function") {
      // Namespaced API (older versions).
      const ns = mod.default;
      cached = {
        flavor: "namespaced",
        setBackgroundMessageHandler: (h) => ns().setBackgroundMessageHandler(h),
        onMessage: (h) => ns().onMessage(h),
        requestPermission: () => ns().requestPermission(),
        registerDeviceForRemoteMessages: () => ns().registerDeviceForRemoteMessages(),
        getToken: () => ns().getToken(),
        onNotificationOpenedApp: (h) => ns().onNotificationOpenedApp(h),
        getInitialNotification: () => ns().getInitialNotification(),
        AuthorizationStatus: ns.AuthorizationStatus ?? { AUTHORIZED: 1, PROVISIONAL: 2 },
      };
    } else {
      console.warn(
        "[firebaseMessaging] module loaded but exposes neither getMessaging() nor a default export. Keys:",
        Object.keys(mod || {}).slice(0, 12).join(","),
      );
    }
  } catch (e: any) {
    console.warn("[firebaseMessaging] could not initialise Firebase messaging:", e?.message ?? e);
    cached = null;
  }
  return cached;
}
