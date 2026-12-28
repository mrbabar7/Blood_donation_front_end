import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { io, Socket } from "socket.io-client";
import { AppState, AppStateStatus, Platform } from "react-native";
import { useRouter } from "expo-router";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { API_URL_SOCKETS } from "../config";
import { useAuth } from "./AuthContext";
import { authApi } from "../api/auth";
import { refreshSessionNow, CLIENT_REALTIME_VERSION } from "../api/client";
import { getAccessToken } from "../services/sessionStorage";
import { useLanguage } from "./LanguageContext";
import { APP_NAME } from "../constants/brand";
import { endedElsewhere } from "../utils/sessionEnd";
import { bumpDataVersion, onServerEvent } from "../api/requestSharing";
import { isKnownRoute } from "../utils/notificationLinks";
import { chatPushVersion } from "../services/chatPush";
import { enqueueNotificationTap, enqueueChatTap } from "../utils/notificationRouting";
import { getMessagingApi } from "../services/firebaseMessaging";
import { registerForCalls } from "../calls/device";
import { calls } from "../calls";
import IncomingCalls from "../../modules/incoming-calls";

// The live connection. It changes only on login, logout and account switch.
const SocketInstanceCtx = createContext<Socket | null>(null);

// Registers this device for push (backend's socketService.sendPushNotification
// calls Firebase Admin's messaging.send() with whatever token we save here, so
// whatever we save MUST be a real FCM registration token, not just any push
// token).
//
// Android: expo-notifications' getDevicePushTokenAsync() already returns a
// genuine FCM token here (via google-services.json baked into the native
// build), so admin.messaging().send() has always worked for Android — this
// path is unchanged.
//
// iOS: expo-notifications' getDevicePushTokenAsync() returns the *raw native
// APNs device token*, not an FCM token — expo-notifications never talks to
// Firebase on iOS at all. Firebase Admin's messaging.send() only accepts real
// FCM registration tokens, so every iOS token that was being saved through
// the old single code path here was silently the wrong kind of token: it
// looked like it worked (permission granted, a token came back, save-push-token
// returned 200), but admin.messaging().send() would reject it — so no
// chat/blood-request/admin-announcement push ever actually reached an iOS
// device. @react-native-firebase/messaging is what performs the real
// APNs-token → FCM-token exchange on-device, which is why it's used here
// instead. This requires: (1) the "expo-notifications" and
// "@react-native-firebase/app" entries added to app.json's plugins array —
// the Firebase one adds the Push Notifications capability, and the
// expo-notifications one adds the "aps-environment" entitlement iOS needs to
// register with APNs at all; (2) a real GoogleService-Info.plist for this
// app dropped in at the project root (referenced from app.json's
// ios.googleServicesFile — get it from Firebase Console → Project Settings →
// your iOS app); and (3) an APNs Auth Key (.p8) uploaded to that same
// Firebase project (Project Settings → Cloud Messaging → Apple app
// configuration) — the same key the VoIP push path already depends on, see
// services/apnsVoipService.js on the backend. None of this can be verified
// from here; it needs a real custom dev-client/EAS build on a physical iOS
// device (push doesn't work on the iOS Simulator at all, with or without
// this fix).
// The push-token registration below does several native calls plus two API
// requests. It used to run on EVERY socket (re)connect — on a phone with a
// patchy connection that is constantly. Tokens don't change that often, so
// skip it when this user was registered recently.
const PUSH_REGISTER_MIN_GAP_MS = 15 * 60 * 1000;
let lastPushRegistration: { userId: string; at: number } | null = null;

// How long the app may sit in the background before the live socket is closed
// to let the radio sleep. Push notifications (FCM / VoIP) cover everything
// that arrives after that, exactly as they already do when the OS has killed
// the app. A call in progress always keeps the socket open.
const BACKGROUND_DISCONNECT_MS = 2 * 60 * 1000;

/** False while notifications are off: tried again when the person is back from the settings. */
const registerPushToken = async (channelName: string): Promise<boolean> => {
  try {
    // Permission prompts are owned by the first-run permission flow and the
    // contextual CallAlertsChecklist. Socket startup must only READ permission
    // state; otherwise logging in after tapping "Not now" could unexpectedly
    // trigger a second system prompt.
    const permission = await Notifications.getPermissionsAsync();
    const notificationsEnabled =
      permission.granted || permission.status === "granted";

    if (!notificationsEnabled) {
      console.warn(
        "[push] notification permission NOT granted - incoming calls cannot ring when the app is closed",
      );
      return false;
    }

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("high_importance_v1", {
        name: channelName,
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
      });

      const { data: deviceToken } =
        await Notifications.getDevicePushTokenAsync();
      if (deviceToken) {
        registerForCalls(deviceToken);
        await authApi
          .savePushToken(deviceToken, chatPushVersion())
          .then(() => console.log("[push] FCM token saved on server"))
          .catch((e: any) =>
            console.warn(
              "[push] FAILED to save FCM token",
              e?.response?.status ?? e?.message,
            ),
          );
      } else {
        console.warn("[push] no FCM device token returned");
      }
      return true;
    }

    if (Platform.OS === "ios") {
      const fm = getMessagingApi();
      if (!fm) return true; // native module not linked in this build

      // Expo's first-run permission flow has already requested notifications.
      // Register APNs only after that permission is present; do not prompt here.
      await fm.registerDeviceForRemoteMessages();
      const fcmToken = await fm.getToken();
      if (fcmToken) {
        registerForCalls(fcmToken);
        await authApi.savePushToken(fcmToken).catch(() => {});
      }
    }
  } catch (e: any) {
    console.warn("[push] registerPushToken failed", e?.message ?? e);
    // Expo Go, simulator without push capability, or missing Firebase config —
    // fails silently so it never blocks app usage.
  }
  return true;
};

// Additionally registers an Expo push token (ExponentPushToken[...]) so the
// backend can send chat notifications through expo-server-sdk. This is purely
// additive: the FCM registration above is untouched and remains the fallback,
// and every failure here (Expo Go, no EAS credentials yet, permission not
// granted) is swallowed so it can never affect the rest of the app. The
// backend only uses this token for chat pushes and only to one transport per
// message (see backend/services/chatPushService.js).
const registerExpoPushToken = async () => {
  try {
    const projectId =
      (Constants.expoConfig?.extra as any)?.eas?.projectId ??
      (Constants as any).easConfig?.projectId;
    if (!projectId) return;
    // Permission prompts are handled by the first-run/contextual permission UI; this is read-only.
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") return;
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    if (data) await authApi.saveExpoPushToken(data).catch(() => {});
  } catch {
    // Not available in this build/environment — FCM path still covers it.
  }
};

export const SocketProvider = ({ children }: { children: React.ReactNode }) => {
  const { user, token, booting, unconfirmed } = useAuth();
  const { t } = useLanguage();
  const router = useRouter();
  const socketRef = useRef<Socket | null>(null);
  const [socketInstance, setSocketInstance] = useState<Socket | null>(null);
  // Signed out for certain, not only offline: this phone must not ring for that account any more
  const signedOut = !booting && !unconfirmed && !token;
  useEffect(() => {
    if (signedOut) IncomingCalls.signOut();
  }, [signedOut]);

  useEffect(() => {
    if (!token || !user) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      // Consumers must stop holding the closed socket (previously they kept it
      // until some unrelated re-render).
      setSocketInstance(null);
      calls.attach(null);
      lastPushRegistration = null; // signing out removed this phone's token on the server
      return;
    }

    // Same reconnect behaviour as before, but when the network is down the
    // retry delay now grows up to 30s (it used to keep hammering every ~5s,
    // which keeps the radio awake the whole time someone has no signal).
    // The server refuses any live connection that does not authenticate in
    // the handshake, and derives who we are from the token alone. `auth` is a
    // function so every (re)connect sends the CURRENT access token (the REST
    // client may have refreshed it since the socket was created).
    const socket = io(API_URL_SOCKETS, {
      transports: ["websocket"],
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30000,
      auth: (cb: (data: object) => void) => {
        getAccessToken()
          .catch(() => null)
          .then((accessToken) =>
            cb({
              token: accessToken || "",
              appVersion: Constants.expoConfig?.version || "",
              client: CLIENT_REALTIME_VERSION,
            }),
          );
      },
    });
    socketRef.current = socket;

    // A refused handshake (or the server ending the socket when the access
    // token expires) is NOT retried by socket.io on its own. Refresh the
    // session once, then reconnect; back off while the server is unreachable.
    // A revoked session is left alone: the REST client signs the user out.
    let authRetryTimer: ReturnType<typeof setTimeout> | null = null;
    let authRetryDelay = 2000;
    let sessionRevoked = false;
    const clearAuthRetry = () => {
      if (authRetryTimer) {
        clearTimeout(authRetryTimer);
        authRetryTimer = null;
      }
    };
    const reconnectWithFreshToken = (refresh: boolean) => {
      if (sessionRevoked || authRetryTimer) return;
      authRetryTimer = setTimeout(async () => {
        authRetryTimer = null;
        let outcome: string = "ok";
        if (refresh) outcome = await refreshSessionNow().catch(() => "transient");
        if (outcome === "dead") return; // signed out by the API layer
        if (!socket.connected && AppState.currentState === "active") socket.connect();
        authRetryDelay = Math.min(authRetryDelay * 2, 30000);
      }, authRetryDelay);
    };
    socket.on("connect_error", (err: any) => {
      if (socket.active) return; // transport problem: socket.io keeps retrying itself
      const code = err?.data?.code;
      if (code === "SESSION_REVOKED" || code === "SESSION_EXPIRED" || code === "ACCOUNT_SUSPENDED") {
        // Let the REST layer confirm and sign out (it refreshes once first).
        void refreshSessionNow().then((o) => {
          if (o === "ok") reconnectWithFreshToken(false);
        });
        return;
      }
      reconnectWithFreshToken(code === "TOKEN_EXPIRED" || code === "TOKEN_INVALID");
    });
    socket.on("session_revoked", (e?: { reason?: string }) => {
      sessionRevoked = true;
      // Signed out from somewhere else (the account was deleted on another phone, a new
      // password, the team): ask the server now, so this phone signs out at once and not
      // at the next tap. This phone's own sign-out and deletion finish on their own screens.
      if (endedElsewhere(e?.reason)) void authApi.verifySession().catch(() => {});
    });
    socket.on("disconnect", (reason: string) => {
      // "io server disconnect": the server ended the socket (token expiry).
      if (reason === "io server disconnect" && !sessionRevoked) reconnectWithFreshToken(true);
    });
    socket.on("connect", () => {
      authRetryDelay = 2000;
      clearAuthRetry();
    });

    // A request-related event means any list fetched earlier may be stale: stop
    // sharing those responses (see api/requestSharing.ts). socket.io runs
    // catch-all listeners BEFORE the per-event ones, so every screen handler
    // that reacts to the event and refetches already sees the bumped version.
    socket.onAny?.((event: string) => onServerEvent(event));
    // Events may have been missed while offline: reconnecting also invalidates.
    socket.on("connect", bumpDataVersion);

    const registerPhone = () => {
      const last = lastPushRegistration;
      if (last && last.userId === String(user.userId) && Date.now() - last.at < PUSH_REGISTER_MIN_GAP_MS) return;
      lastPushRegistration = { userId: String(user.userId), at: Date.now() };
      registerPushToken(t("pushChannelNameTemplate").replace("{app}", APP_NAME)).then((allowed) => {
        if (allowed) return registerExpoPushToken();
        lastPushRegistration = null;
      });
    };
    socket.on("connect", registerPhone);

    // Battery: an always-open socket keeps pinging the server (waking the
    // radio) even while the app is in the background. Close it after a grace
    // period in the background and reopen it the moment the app is foregrounded
    // again. Never during a call.
    let bgTimer: ReturnType<typeof setTimeout> | null = null;
    const clearBgTimer = () => {
      if (bgTimer) {
        clearTimeout(bgTimer);
        bgTimer = null;
      }
    };
    const onAppState = (state: AppStateStatus) => {
      if (state === "active") {
        clearBgTimer();
        if (socket.connected) registerPhone();
        else if (!socket.active) socket.connect();
        return;
      }
      clearBgTimer();
      const scheduleClose = () => {
        bgTimer = setTimeout(() => {
          bgTimer = null;
          if (calls.isLive()) {
            scheduleClose(); // call still going — check again later
            return;
          }
          socket.disconnect();
        }, BACKGROUND_DISCONNECT_MS);
      };
      scheduleClose();
    };
    const appStateSub = AppState.addEventListener("change", onAppState);

    calls.attach(socket as any);
    setSocketInstance(socket);

    return () => {
      clearBgTimer();
      appStateSub.remove();
      clearAuthRetry();
      socket.disconnect();
    };
  }, [token, user?.userId]);

  // Backend builds { link, url, params } into every push payload specifically
  // for this (see notificationController.js: "Build clean payload for Expo
  // Router dynamic deep linking") but nothing ever read it — tapping a push
  // notification from the OS tray just opened the app to whatever screen it
  // last had open. This wires that payload up, covering both a tap while the
  // app is running/backgrounded and a cold start from a tap.
  useEffect(() => {
    const recentLinkTaps = new Map<string, number>();
    const navigateFromPush = (
      data: any,
      source: "push" | "cold-start" = "push",
    ) => {
      // Request cards, chats and plain links go through the central
      // NotificationRouter, which waits for auth / mode / navigation readiness,
      // de-duplicates and opens the item in the mode it belongs to.
      if (enqueueNotificationTap(data, source)) return;
      // Chat push ({ type: "chat", chatRoomId, senderId }): queued for the
      // central <NotificationRouter/>, which waits for sign-in, the navigator
      // and the launch splash, and re-checks access before opening the
      // conversation. Never navigate directly from here.
      if (enqueueChatTap(data, source)) return;
      const link = data?.link || data?.url;
      if (!link || typeof link !== "string") return;
      // The same tap can arrive through expo-notifications AND Firebase.
      const tapKey = `${link}|${typeof data?.params === "string" ? data.params : JSON.stringify(data?.params ?? "")}`;
      const seenAt = recentLinkTaps.get(tapKey);
      if (seenAt !== undefined && Date.now() - seenAt < 8000) return;
      recentLinkTaps.set(tapKey, Date.now());
      if (!isKnownRoute(link)) {
        console.warn(`[push] Notification points to an unknown route: ${link}`);
        return;
      }
      // FCM's data payload only allows string values (see socketService.js's
      // sendPushNotification), so an object "params" arrives here already
      // JSON.stringify'd — treating that raw string as the params object
      // (as this used to) meant router.push got a string of character
      // indices instead of real params, silently breaking every deep link
      // that carried any params.
      let params = data?.params;
      if (typeof params === "string") {
        try {
          params = JSON.parse(params);
        } catch {
          params = undefined;
        }
      }
      if (params && Object.keys(params).length > 0) {
        router.push({ pathname: link as any, params });
      } else {
        router.push(link as any);
      }
    };

    const sub = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        navigateFromPush(response.notification.request.content.data, "push");
      },
    );

    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) {
        navigateFromPush(
          response.notification.request.content.data,
          "cold-start",
        );
        // The OS keeps returning the last tapped notification on later cold
        // starts until cleared; it is queued now, so clear it.
        try {
          (Notifications as any).clearLastNotificationResponseAsync?.();
        } catch {}
      }
    });

    // Notifications DISPLAYED by Firebase (not expo-notifications) never reach
    // the expo listener above: route their taps through the same function.
    const messaging = getMessagingApi();
    let unsubFcm: (() => void) | undefined;
    try {
      unsubFcm = messaging?.onNotificationOpenedApp?.((msg: any) => {
        if (msg?.data) navigateFromPush(msg.data, "push");
      });
      messaging
        ?.getInitialNotification?.()
        .then((msg: any) => {
          if (msg?.data) navigateFromPush(msg.data, "cold-start");
        })
        .catch(() => {});
    } catch (err) {
      console.warn("[push] could not register Firebase tap handlers", err);
    }

    return () => {
      sub.remove();
      try {
        unsubFcm?.();
      } catch {}
    };
  }, []);

  return (
    <SocketInstanceCtx.Provider value={socketInstance}>
      {children}
    </SocketInstanceCtx.Provider>
  );
};

export const useSocket = () => useContext(SocketInstanceCtx);
