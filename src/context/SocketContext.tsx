// import React, { createContext, useContext, useEffect, useRef, useState } from "react";
// import { io, Socket } from "socket.io-client";
// import { AppState, AppStateStatus, Platform } from "react-native";
// import { useRouter } from "expo-router";
// import * as Notifications from "expo-notifications";
// import Constants from "expo-constants";
// import { API_URL } from "../config";
// import { useAuth } from "./AuthContext";
// import { authApi } from "../api/auth";
// import { useLanguage } from "./LanguageContext";
// import { APP_NAME } from "../constants/brand";
// import { bumpDataVersion, onServerEvent } from "../api/requestSharing";
// import { isKnownRoute } from "../utils/notificationLinks";
// import { enqueueNotificationTap } from "../utils/notificationRouting";
// import { enqueueCallTap } from "../services/callPush";
// import { getMessagingApi } from "../services/firebaseMessaging";
// import {
//   setupCallKeep,
//   registerVoipPush,
//   displayIncomingCallNative,
//   reportCallEndedNative,
//   addCallKeepActionListeners,
//   isCallKeepAvailable,
// } from "../services/callKeepService";

// type IncomingCall = { requestId: string; fromName?: string; fromUserId: string } | null;

// // The one call this device is currently in (or is about to be in), from
// // either side. `mounted` is false between "user accepted / native UI answered
// // / push tapped" and "the /call/[requestId] screen has actually rendered" —
// // that is the window GlobalCallHost.tsx (mounted once in app/_layout.tsx) is
// // responsible for closing by navigating to the call screen, no matter which
// // tab or stack screen the user happens to be on.
// export type ActiveCall = {
//   requestId: string;
//   peerId: string;
//   peerName?: string;
//   isCaller: boolean;
//   mounted: boolean;
// };
// type CallInfo = { peerId?: string; peerName?: string; isCaller?: boolean };

// const SocketCtx = createContext<{
//   socket: Socket | null;
//   markCallActive: (requestId: string, info?: CallInfo) => void;
//   markCallEnded: (requestId?: string) => void;
//   activeCall: ActiveCall | null;
//   callFocusTick: number;
//   abandonCall: () => void;
//   // REQUIREMENT 1.1 (foreground incoming-call ringtone/overlay): the current
//   // ringing call, if any — null the rest of the time. See
//   // src/components/IncomingCallOverlay.tsx, which is what actually renders
//   // this and plays the ringtone; this context just owns the state + the
//   // accept/decline actions so any screen could theoretically trigger them.
//   incomingCall: IncomingCall;
//   acceptIncomingCall: () => void;
//   declineIncomingCall: () => void;
//   // Notification-driven entry points (see components/CallNotificationHost.tsx).
//   // Both only record intent in the SAME state the foreground flow uses; the
//   // existing overlay / GlobalCallHost / call screen do the rest.
//   //   openCallFromNotification: the server accepted this call for us (Accept
//   //     tapped on a notification) -> open the call screen as the callee.
//   //   ingestIncomingCall: the server confirmed a call is STILL ringing (a ring
//   //     notification was tapped) -> show the normal incoming-call UI.
//   openCallFromNotification: (info: { requestId: string; peerId: string; peerName?: string }) => void;
//   ingestIncomingCall: (info: { requestId: string; fromUserId: string; fromName?: string }) => void;
// }>({
//   socket: null,
//   markCallActive: () => {},
//   markCallEnded: () => {},
//   activeCall: null,
//   callFocusTick: 0,
//   abandonCall: () => {},
//   incomingCall: null,
//   acceptIncomingCall: () => {},
//   declineIncomingCall: () => {},
//   openCallFromNotification: () => {},
//   ingestIncomingCall: () => {},
// });

// // The socket instance lives in its OWN context. It changes only on login /
// // logout / account switch, whereas SocketCtx above changes on every ringing /
// // call-state tick. Components that merely listen for events (tab counts, chat
// // list, dashboards, notifications...) read this one through useSocket(), so a
// // call no longer re-renders them.
// const SocketInstanceCtx = createContext<Socket | null>(null);

// // Lazily required, like callKeepService.ts's native modules — importing this
// // module must never crash an environment where the native Firebase Messaging
// // module isn't linked yet (Expo Go, or a JS-only preview build before the
// // @react-native-firebase packages have actually been compiled in via a
// // custom dev-client / EAS build).
// // (Now goes through src/services/firebaseMessaging.ts, which supports both the modular and the
// // old namespaced Firebase API.)

// // Registers this device for push (backend's socketService.sendPushNotification
// // calls Firebase Admin's messaging.send() with whatever token we save here, so
// // whatever we save MUST be a real FCM registration token, not just any push
// // token).
// //
// // Android: expo-notifications' getDevicePushTokenAsync() already returns a
// // genuine FCM token here (via google-services.json baked into the native
// // build), so admin.messaging().send() has always worked for Android — this
// // path is unchanged.
// //
// // iOS: expo-notifications' getDevicePushTokenAsync() returns the *raw native
// // APNs device token*, not an FCM token — expo-notifications never talks to
// // Firebase on iOS at all. Firebase Admin's messaging.send() only accepts real
// // FCM registration tokens, so every iOS token that was being saved through
// // the old single code path here was silently the wrong kind of token: it
// // looked like it worked (permission granted, a token came back, save-push-token
// // returned 200), but admin.messaging().send() would reject it — so no
// // chat/blood-request/admin-announcement push ever actually reached an iOS
// // device. @react-native-firebase/messaging is what performs the real
// // APNs-token → FCM-token exchange on-device, which is why it's used here
// // instead. This requires: (1) the "expo-notifications" and
// // "@react-native-firebase/app" entries added to app.json's plugins array —
// // the Firebase one adds the Push Notifications capability, and the
// // expo-notifications one adds the "aps-environment" entitlement iOS needs to
// // register with APNs at all; (2) a real GoogleService-Info.plist for this
// // app dropped in at the project root (referenced from app.json's
// // ios.googleServicesFile — get it from Firebase Console → Project Settings →
// // your iOS app); and (3) an APNs Auth Key (.p8) uploaded to that same
// // Firebase project (Project Settings → Cloud Messaging → Apple app
// // configuration) — the same key the VoIP push path already depends on, see
// // socketService.js's sendVoipPushNotification. None of this can be verified
// // from here; it needs a real custom dev-client/EAS build on a physical iOS
// // device (push doesn't work on the iOS Simulator at all, with or without
// // this fix).
// // The push-token registration below does several native calls plus two API
// // requests. It used to run on EVERY socket (re)connect — on a phone with a
// // patchy connection that is constantly. Tokens don't change that often, so
// // skip it when this user was registered recently.
// const PUSH_REGISTER_MIN_GAP_MS = 15 * 60 * 1000;
// let lastPushRegistration: { userId: string; at: number } | null = null;

// // How long the app may sit in the background before the live socket is closed
// // to let the radio sleep. Push notifications (FCM / VoIP) cover everything
// // that arrives after that, exactly as they already do when the OS has killed
// // the app. A call in progress (or ringing) always keeps the socket open.
// const BACKGROUND_DISCONNECT_MS = 2 * 60 * 1000;

// const registerPushToken = async (channelName: string) => {
//   try {
//     if (Platform.OS === "android") {
//       const { status: existing } = await Notifications.getPermissionsAsync();
//       let finalStatus = existing;
//       if (existing !== "granted") {
//         const { status } = await Notifications.requestPermissionsAsync();
//         finalStatus = status;
//       }
//       if (finalStatus !== "granted") {
//         console.warn("[push] notification permission NOT granted - incoming calls cannot ring when the app is closed");
//         return;
//       }

//       await Notifications.setNotificationChannelAsync("high_importance_v1", {
//         name: channelName,
//         importance: Notifications.AndroidImportance.MAX,
//         vibrationPattern: [0, 250, 250, 250],
//       });

//       const { data: deviceToken } = await Notifications.getDevicePushTokenAsync();
//       if (deviceToken) {
//         await authApi
//           .savePushToken(deviceToken)
//           .then(() => console.log("[push] FCM token saved on server"))
//           .catch((e: any) => console.warn("[push] FAILED to save FCM token", e?.response?.status ?? e?.message));
//       } else {
//         console.warn("[push] no FCM device token returned");
//       }
//       return;
//     }

//     if (Platform.OS === "ios") {
//       const fm = getMessagingApi();
//       if (!fm) return; // native module not linked in this build

//       const authStatus = await fm.requestPermission();
//       const enabled =
//         authStatus === fm.AuthorizationStatus.AUTHORIZED ||
//         authStatus === fm.AuthorizationStatus.PROVISIONAL;
//       if (!enabled) return;

//       // Required on iOS before getToken() will resolve — registers this
//       // device with APNs so Firebase has a native token to exchange.
//       await fm.registerDeviceForRemoteMessages();
//       const fcmToken = await fm.getToken();
//       if (fcmToken) {
//         await authApi.savePushToken(fcmToken).catch(() => {});
//       }
//     }
//   } catch (e: any) {
//     console.warn("[push] registerPushToken failed", e?.message ?? e);
//     // Expo Go, simulator without push capability, or missing Firebase config —
//     // fails silently so it never blocks app usage.
//   }
// };

// // Additionally registers an Expo push token (ExponentPushToken[...]) so the
// // backend can send chat notifications through expo-server-sdk. This is purely
// // additive: the FCM registration above is untouched and remains the fallback,
// // and every failure here (Expo Go, no EAS credentials yet, permission not
// // granted) is swallowed so it can never affect the rest of the app. The
// // backend only uses this token for chat pushes and only to one transport per
// // message (see backend/services/chatPushService.js).
// const registerExpoPushToken = async () => {
//   try {
//     const projectId =
//       (Constants.expoConfig?.extra as any)?.eas?.projectId ??
//       (Constants as any).easConfig?.projectId;
//     if (!projectId) return;
//     // registerPushToken() above owns the permission prompt; don't ask twice.
//     const { status } = await Notifications.getPermissionsAsync();
//     if (status !== "granted") return;
//     const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
//     if (data) await authApi.saveExpoPushToken(data).catch(() => {});
//   } catch {
//     // Not available in this build/environment — FCM path still covers it.
//   }
// };

// export const SocketProvider = ({ children }: { children: React.ReactNode }) => {
//   const { user, token } = useAuth();
//   const { t } = useLanguage();
//   const router = useRouter();
//   const socketRef = useRef<Socket | null>(null);
//   const [socketInstance, setSocketInstance] = useState<Socket | null>(null);
//   // REQUIREMENT 1.1: the call currently ringing in the foreground JS overlay
//   // (IncomingCallOverlay.tsx). Only ever set on the CallKeep-unavailable
//   // path below — when CallKeep IS available, the native
//   // CallKit/ConnectionService screen already rings and shows Accept/Decline,
//   // so there's nothing for this JS overlay to add.
//   const [incomingCall, setIncomingCall] = useState<IncomingCall>(null);
//   const incomingCallRef = useRef<IncomingCall>(null);
//   incomingCallRef.current = incomingCall;
//   // Tracks requestIds the caller has already hung up on before the callee
//   // answered. Without this, tapping "Accept" a beat after the caller cancels
//   // would still push into the call screen, which would then wait forever for
//   // an offer/answer that's never coming (the caller has already torn its
//   // peer connection down and left).
//   const cancelledCallsRef = useRef<Set<string>>(new Set());
//   // requestIds currently ringing on this device. A repeated call:invite for the
//   // same request (server replay after a reconnect, duplicate delivery) must not
//   // ring a second time. Cleared when the call ends / is answered / is declined.
//   const ringingRequestsRef = useRef<Map<string, number>>(new Map());
//   const RING_DEDUPE_MS = 50_000;
//   const markRinging = (requestId: string) => {
//     const now = Date.now();
//     const at = ringingRequestsRef.current.get(requestId);
//     if (at !== undefined && now - at < RING_DEDUPE_MS) return false;
//     ringingRequestsRef.current.set(requestId, now);
//     return true;
//   };
//   const clearRinging = (requestId?: string) => {
//     if (requestId) ringingRequestsRef.current.delete(requestId);
//   };
//   // Which call (if any) is currently active on this device — set by the call
//   // screen itself (app/call/[requestId].tsx via useCallPresence below) once
//   // it's actually up, cleared when it leaves. Used to answer "am I already on
//   // a call?" the instant a new call:invite comes in, so a second incoming
//   // call can be auto-declined as busy instead of ringing uselessly.
//   const activeCallIdRef = useRef<string | null>(null);
//   // Full record of the current call (see ActiveCall above) — the state is
//   // what GlobalCallHost.tsx reacts to; the ref mirrors it so handlers
//   // registered once (socket listeners, CallKeep callbacks) always read the
//   // latest value instead of a stale closure.
//   const [activeCall, setActiveCallState] = useState<ActiveCall | null>(null);
//   const activeCallRef = useRef<ActiveCall | null>(null);
//   // Bumped on events that should make the host re-check "is the call screen
//   // actually in front?" right now (e.g. the callee just picked up).
//   const [callFocusTick, setCallFocusTick] = useState(0);
//   const setActiveCall = (next: ActiveCall | null) => {
//     activeCallRef.current = next;
//     activeCallIdRef.current = next ? next.requestId : null;
//     setActiveCallState(next);
//   };
//   // Called by the call screen itself once it is mounted (both sides).
//   const markCallActive = (requestId: string, info?: CallInfo) => {
//     const prev = activeCallRef.current;
//     const base = prev && prev.requestId === requestId ? prev : null;
//     const next: ActiveCall = {
//       requestId,
//       peerId: info?.peerId ?? base?.peerId ?? "",
//       peerName: info?.peerName ?? base?.peerName,
//       isCaller: info?.isCaller ?? base?.isCaller ?? false,
//       mounted: true,
//     };
//     if (
//       base &&
//       base.mounted &&
//       base.peerId === next.peerId &&
//       base.peerName === next.peerName &&
//       base.isCaller === next.isCaller
//     ) {
//       return; // nothing changed — avoid a pointless re-render
//     }
//     setActiveCall(next);
//   };
//   // requestId is optional; when given, a late/stale cleanup from a previous
//   // call's screen can't wipe out a newer call's record.
//   const markCallEnded = (requestId?: string) => {
//     const cur = activeCallRef.current;
//     if (requestId && cur && cur.requestId !== requestId) return;
//     clearRinging(requestId ?? cur?.requestId);
//     setActiveCall(null);
//   };
//   // Single entry point for "this device should now be in a call screen" —
//   // used by Accept on the overlay, the native CallKit/ConnectionService
//   // answer, and a tapped call push. It only records the intent; the actual
//   // navigation is done centrally by GlobalCallHost.tsx at the root layout.
//   const openCall = (info: { requestId: string; peerId: string; peerName?: string; isCaller?: boolean }) => {
//     setActiveCall({
//       requestId: info.requestId,
//       peerId: info.peerId,
//       peerName: info.peerName,
//       isCaller: !!info.isCaller,
//       mounted: false,
//     });
//   };
//   // Last resort, used by GlobalCallHost only when a call it was asked to
//   // show never managed to appear: tell the other side and release the
//   // "busy" state so this device isn't stuck unable to take another call.
//   const abandonCall = () => {
//     const cur = activeCallRef.current;
//     if (!cur) return;
//     if (cur.peerId) socketRef.current?.emit("call:end", { toUserId: cur.peerId, requestId: cur.requestId });
//     reportCallEndedNative(cur.requestId);
//     setActiveCall(null);
//   };
//   // Who to route to for a call CallKeep/VoIP push told us about — the native
//   // side only ever hands back a call's UUID (see callKeepService.ts), never
//   // the other participant's user id, so this fills that gap.
//   const callerIdByRequestRef = useRef<Map<string, string>>(new Map());
//   // Mirrors callerIdByRequestRef but for the caller's display name — CallKit/
//   // ConnectionService's onAnswer only ever hands back a requestId (see
//   // callKeepService.ts), never the name, so it has to be looked up from here
//   // instead of a route param at that point. Populated everywhere
//   // callerIdByRequestRef is (the VoIP push handler and the call:invite
//   // socket handler below), since fromName is available at both those sites.
//   const callerNameByRequestRef = useRef<Map<string, string>>(new Map());
//   const callKeepActionsRef = useRef<{ remove: () => void; track: (requestId: string) => void } | null>(null);

//   // Native incoming-call UI setup — once per app session, independent of the
//   // socket connection lifecycle below (this should be ready even before
//   // login finishes, so a VoIP push arriving early isn't missed). See
//   // src/services/callKeepService.ts for exactly what this can/can't do.
//   useEffect(() => {
//     setupCallKeep(APP_NAME);

//     const actions = addCallKeepActionListeners({
//       onAnswer: (requestId) => {
//         // Same guard as the Alert-based Accept path below and the push-tap
//         // path in navigateFromPush: don't walk into a dead call if the caller
//         // already hung up while this was ringing natively.
//         clearRinging(requestId);
//         if (cancelledCallsRef.current.has(requestId)) {
//           cancelledCallsRef.current.delete(requestId);
//           reportCallEndedNative(requestId);
//           return;
//         }
//         const fromUserId = callerIdByRequestRef.current.get(requestId);
//         if (fromUserId) {
//           const fromName = callerNameByRequestRef.current.get(requestId);
//           // Centralized: GlobalCallHost (root layout) performs the actual
//           // navigation, waiting for the navigator to be ready if needed
//           // (e.g. the app was cold-started by answering from the lock screen).
//           openCall({ requestId, peerId: fromUserId, peerName: fromName });
//         }
//       },
//       onEnd: (requestId) => {
//         clearRinging(requestId);
//         const fromUserId = callerIdByRequestRef.current.get(requestId);
//         if (fromUserId) {
//           socketRef.current?.emit("call:end", { toUserId: fromUserId, requestId });
//         }
//       },
//     });
//     callKeepActionsRef.current = actions;

//     // iOS only (see registerVoipPush) — Android's equivalent is the regular
//     // high-priority FCM push already handled by registerPushToken below.
//     const unregisterVoip = registerVoipPush(
//       (voipToken) => {
//         authApi.saveVoipToken(voipToken).catch(() => {});
//       },
//       (payload) => {
//         const requestId = payload?.requestId;
//         const fromUserId = payload?.fromUserId;
//         const fromName = payload?.fromName;
//         if (!requestId || !fromUserId) return;
//         if (activeCallIdRef.current) {
//           socketRef.current?.emit("call:busy", { toUserId: fromUserId, requestId });
//           return;
//         }
//         callerIdByRequestRef.current.set(requestId, fromUserId);
//         if (fromName) callerNameByRequestRef.current.set(requestId, fromName);
//         callKeepActionsRef.current?.track(requestId);
//         displayIncomingCallNative(requestId, fromName || t("yourMatch"));
//       }
//     );

//     return () => {
//       actions.remove();
//       unregisterVoip();
//     };
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, []);

//   useEffect(() => {
//     if (!token || !user) {
//       socketRef.current?.disconnect();
//       socketRef.current = null;
//       // Consumers must stop holding the closed socket (previously they kept it
//       // until some unrelated re-render).
//       setSocketInstance(null);
//       return;
//     }

//     // Same reconnect behaviour as before, but when the network is down the
//     // retry delay now grows up to 30s (it used to keep hammering every ~5s,
//     // which keeps the radio awake the whole time someone has no signal).
//     const socket = io(API_URL, {
//       transports: ["websocket"],
//       reconnectionDelay: 1000,
//       reconnectionDelayMax: 30000,
//     });
//     socketRef.current = socket;

//     // A request-related event means any list fetched earlier may be stale: stop
//     // sharing those responses (see api/requestSharing.ts). socket.io runs
//     // catch-all listeners BEFORE the per-event ones, so every screen handler
//     // that reacts to the event and refetches already sees the bumped version.
//     socket.onAny?.((event: string) => onServerEvent(event));
//     // Events may have been missed while offline: reconnecting also invalidates.
//     socket.on("connect", bumpDataVersion);

//     socket.on("connect", () => {
//       socket.emit("join_room", user.userId);
//       socket.emit("register_user", user.userId);
//       const last = lastPushRegistration;
//       if (last && last.userId === String(user.userId) && Date.now() - last.at < PUSH_REGISTER_MIN_GAP_MS) {
//         return;
//       }
//       lastPushRegistration = { userId: String(user.userId), at: Date.now() };
//       registerPushToken(t("pushChannelNameTemplate").replace("{app}", APP_NAME)).then(() => registerExpoPushToken());
//     });

//     // Battery: an always-open socket keeps pinging the server (waking the
//     // radio) even while the app is in the background. Close it after a grace
//     // period in the background and reopen it the moment the app is foregrounded
//     // again. Never while a call is live or ringing.
//     let bgTimer: ReturnType<typeof setTimeout> | null = null;
//     const clearBgTimer = () => {
//       if (bgTimer) {
//         clearTimeout(bgTimer);
//         bgTimer = null;
//       }
//     };
//     const onAppState = (state: AppStateStatus) => {
//       if (state === "active") {
//         clearBgTimer();
//         if (!socket.connected && !socket.active) socket.connect();
//         return;
//       }
//       clearBgTimer();
//       const scheduleClose = () => {
//         bgTimer = setTimeout(() => {
//           bgTimer = null;
//           if (activeCallRef.current || incomingCallRef.current) {
//             scheduleClose(); // call still going — check again later
//             return;
//           }
//           socket.disconnect();
//         }, BACKGROUND_DISCONNECT_MS);
//       };
//       scheduleClose();
//     };
//     const appStateSub = AppState.addEventListener("change", onAppState);

//     // A call:invite arriving means the other participant tapped "call" in chat.
//     // fromUserId is who we (the callee) must send our answer/ICE candidates back to.
//     socket.on("call:invite", (payload: { requestId: string; fromName?: string; fromUserId: string; replay?: boolean }) => {
//       const { requestId, fromName, fromUserId } = payload;

//       // Same call we are already in / already ringing for: nothing to do — and
//       // NOT busy. Covers a server replay after a reconnect (payload.replay) and
//       // a duplicate delivery. A genuine NEW attempt for the same request (a
//       // re-dial) is never suppressed: the map is cleared whenever a call ends,
//       // is answered or declined, and only replays consult it.
//       if (activeCallIdRef.current === requestId) return;
//       if (incomingCallRef.current?.requestId === requestId) return;
//       if (payload.replay) {
//         if (!markRinging(requestId)) return;
//       } else {
//         ringingRequestsRef.current.set(requestId, Date.now());
//       }

//       // Already on a call on this device — let the caller know right away
//       // instead of ringing for the full no-answer window. Matters more here
//       // than a typical chat app: this is blood-donation/emergency calling,
//       // and the caller may need to move on to another donor immediately.
//       if (activeCallIdRef.current) {
//         clearRinging(requestId);
//         socket.emit("call:busy", { toUserId: fromUserId, requestId });
//         return;
//       }

//       callerIdByRequestRef.current.set(requestId, fromUserId);
//       if (fromName) callerNameByRequestRef.current.set(requestId, fromName);

//       // Prefer the real native incoming-call screen (CallKit/ConnectionService)
//       // when it's actually available (a custom dev-client/EAS build with
//       // react-native-callkeep linked) — the same UI a VoIP push would trigger,
//       // for a consistent experience whether the app was already open or not.
//       // Falls back to the in-app Alert below in Expo Go / before that build,
//       // exactly as it worked before this was added.
//       if (isCallKeepAvailable()) {
//         callKeepActionsRef.current?.track(requestId);
//         displayIncomingCallNative(requestId, fromName || t("yourMatch"));
//         return;
//       }

//       // REQUIREMENT 1.1: CallKeep isn't available in this build (Expo Go, or
//       // no custom dev-client yet) — previously this fell back to a silent
//       // Alert.alert() popup with no ringtone, easy to miss entirely. Instead,
//       // surface the full-screen ringing overlay (IncomingCallOverlay.tsx,
//       // mounted once in app/_layout.tsx) which plays a looping ringtone the
//       // moment this state is set and stops it the instant it's cleared —
//       // whether that's Accept, Decline, or the 45s ring-timeout below.
//       setIncomingCall({ requestId, fromName, fromUserId });
//     });

//     // Global (not just the call screen's own listener): remember a call ended
//     // in case it ends while the Accept/Decline alert above is still showing,
//     // before the call screen has even mounted to hear this itself. Also
//     // dismisses any native CallKit/ConnectionService screen currently
//     // ringing for it — that native UI doesn't go away on its own just
//     // because the other side hung up; it has to be told explicitly.
//     socket.on("call:end", (payload: { requestId: string }) => {
//       if (!payload?.requestId) return;
//       cancelledCallsRef.current.add(payload.requestId);
//       clearRinging(payload.requestId);
//       setTimeout(() => cancelledCallsRef.current.delete(payload.requestId), 30000);
//       reportCallEndedNative(payload.requestId);
//       // The caller hung up (or the call timed out) while our own ringing
//       // overlay was still showing — dismiss it (and stop the ringtone, via
//       // IncomingCallOverlay's effect on incomingCall going null) instead of
//       // leaving it ringing for a call that no longer exists.
//       setIncomingCall((c) => (c?.requestId === payload.requestId ? null : c));
//       // Accepted locally but the call screen hasn't opened yet, and the other
//       // side already hung up — drop the pending call instead of navigating
//       // into a call that no longer exists.
//       const pending = activeCallRef.current;
//       if (pending && !pending.mounted && pending.requestId === payload.requestId) {
//         setActiveCall(null);
//       }
//     });

//     // The backend decided this call is over without either side hanging up:
//     // the 45 s ring window elapsed (call:missed) or an action arrived too late
//     // — expired / cancelled / already answered (call:invalid). Dismiss any
//     // ringing UI for it; never open a call screen for it.
//     const onCallGone = (payload: { requestId?: string }) => {
//       const requestId = payload?.requestId;
//       if (!requestId) return;
//       clearRinging(requestId);
//       reportCallEndedNative(requestId);
//       setIncomingCall((c) => (c?.requestId === requestId ? null : c));
//       const pending = activeCallRef.current;
//       if (pending && !pending.mounted && pending.requestId === requestId) {
//         setActiveCall(null);
//       }
//     };
//     socket.on("call:missed", onCallGone);
//     socket.on("call:invalid", onCallGone);

//     // Relayed by the backend (services/socketService.js) to the CALLER when
//     // the callee picks up. Handled globally so the caller's call screen is
//     // guaranteed to be in front at that moment even if something else
//     // (a screen opened from a notification, a tab switch...) got on top of it
//     // while it was ringing — GlobalCallHost re-checks on every tick.
//     socket.on("call:accept", (payload: { requestId: string }) => {
//       const cur = activeCallRef.current;
//       if (cur && payload?.requestId === cur.requestId) {
//         setCallFocusTick((n) => n + 1);
//       }
//     });

//     setSocketInstance(socket);

//     return () => {
//       clearBgTimer();
//       appStateSub.remove();
//       socket.disconnect();
//     };
//   }, [token, user?.userId]);

//   // Backend builds { link, url, params } into every push payload specifically
//   // for this (see notificationController.js: "Build clean payload for Expo
//   // Router dynamic deep linking") but nothing ever read it — tapping a push
//   // notification from the OS tray just opened the app to whatever screen it
//   // last had open. This wires that payload up, covering both a tap while the
//   // app is running/backgrounded and a cold start from a tap.
//   useEffect(() => {
//     const navigateFromPush = (data: any, source: "push" | "cold-start" = "push") => {
//       // Request notifications (type + role + requestId ...) go through the
//       // central, role-aware NotificationRouter, which waits for auth / mode /
//       // navigation readiness and de-duplicates. Everything else (chat, calls,
//       // plain-link notifications) keeps the handling below.
//       // Call notifications (MISSED_CALL -> Call History, never the call screen;
//       // INCOMING_CALL taps -> re-validated with the server first) are queued for
//       // <CallNotificationHost/>, which waits for auth + navigator readiness.
//       if (enqueueCallTap(data)) return;
//       if (enqueueNotificationTap(data, source)) return;
//       // Chat push ({ type: "chat", chatRoomId, senderId }): open the thread
//       // directly. In this app a chat room is the accepted request, so
//       // chatRoomId is the request id and the screen is app/chat/[requestId].tsx.
//       if (data?.type === "chat" && data?.chatRoomId) {
//         router.push({
//           pathname: "/chat/[requestId]",
//           params: { requestId: String(data.chatRoomId) },
//         } as any);
//         return;
//       }
//       const link = data?.link || data?.url;
//       if (!link || typeof link !== "string") return;
//       if (!isKnownRoute(link)) {
//         console.warn(`[push] Notification points to an unknown route: ${link}`);
//         return;
//       }
//       // FCM's data payload only allows string values (see socketService.js's
//       // sendPushNotification), so an object "params" arrives here already
//       // JSON.stringify'd — treating that raw string as the params object
//       // (as this used to) meant router.push got a string of character
//       // indices instead of real params, silently breaking every deep link
//       // that carried any params, calls included.
//       let params = data?.params;
//       if (typeof params === "string") {
//         try { params = JSON.parse(params); } catch { params = undefined; }
//       }
//       // A call notification tapped after the caller already hung up (very
//       // plausible — pushes are often opened well after the fact) shouldn't
//       // walk into a dead call screen waiting for an offer that's never coming.
//       if (link.startsWith("/call/") && params?.requestId) {
//         if (cancelledCallsRef.current.has(params.requestId)) {
//           cancelledCallsRef.current.delete(params.requestId);
//           return;
//         }
//         // Already on a different call on this device — stacking a second
//         // call screen on top would grab the mic/camera twice at once.
//         // Answer as busy instead, same as a second live incoming call.
//         if (activeCallIdRef.current && activeCallIdRef.current !== params.requestId) {
//           if (params.toUserId) {
//             socketRef.current?.emit("call:busy", { toUserId: params.toUserId, requestId: params.requestId });
//           }
//           return;
//         }
//       }
//       // Same central path as Accept / native answer: the root-level host
//       // navigates, so a call opened from a notification tap also lands on the
//       // call screen from any tab or sub-screen.
//       if (link.startsWith("/call/") && params?.requestId && params?.toUserId) {
//         openCall({
//           requestId: params.requestId,
//           peerId: params.toUserId,
//           peerName: params.toUserName || undefined,
//         });
//         return;
//       }
//       if (params && Object.keys(params).length > 0) {
//         router.push({ pathname: link as any, params });
//       } else {
//         router.push(link as any);
//       }
//     };

//     const sub = Notifications.addNotificationResponseReceivedListener((response) => {
//       navigateFromPush(response.notification.request.content.data, "push");
//     });

//     Notifications.getLastNotificationResponseAsync().then((response) => {
//       if (response) {
//         navigateFromPush(response.notification.request.content.data, "cold-start");
//         // The OS keeps returning the last tapped notification on later cold
//         // starts until cleared; it is queued now, so clear it.
//         try {
//           (Notifications as any).clearLastNotificationResponseAsync?.();
//         } catch {}
//       }
//     });

//     return () => sub.remove();
//   }, []);

//   // Ring timeout, foreground overlay side (REQUIREMENT 1.1: "stop the
//   // ringtone immediately when the call is accepted, rejected, or times
//   // out"). Mirrors the caller's own 45s no-answer timeout in
//   // app/call/[requestId].tsx. No socket emit here on purpose — the caller's
//   // side independently gives up at the same ~45s mark and emits call:end
//   // (which the backend uses to mark this call "missed" in history, see
//   // services/socketService.js), so this only needs to clear our own local
//   // ringing UI/ringtone rather than duplicate that signal.
//   useEffect(() => {
//     if (!incomingCall) return;
//     const requestId = incomingCall.requestId;
//     const timer = setTimeout(() => {
//       setIncomingCall((c) => (c?.requestId === requestId ? null : c));
//     }, 45000);
//     return () => clearTimeout(timer);
//   }, [incomingCall]);

//   // Tapped "Accept" on the full-screen overlay.
//   const acceptIncomingCall = () => {
//     const call = incomingCall;
//     if (!call) return;
//     setIncomingCall(null);
//     clearRinging(call.requestId);
//     // The caller may have already hung up while the overlay was on screen —
//     // same guard as the CallKeep native-answer path above.
//     if (cancelledCallsRef.current.has(call.requestId)) {
//       cancelledCallsRef.current.delete(call.requestId);
//       return;
//     }
//     // Tells the backend (and, through it, the caller + call history) this
//     // was actually answered — see services/socketService.js's call:accept
//     // handler and REQUIREMENT 3.2.
//     socketRef.current?.emit("call:accept", { toUserId: call.fromUserId, requestId: call.requestId });
//     // isCaller is omitted (callee side) — the call screen waits for an offer
//     // instead of sending one. See app/call/[requestId].tsx.
//     //
//     // Navigation is no longer done inline here: it used to fire in the same
//     // tick the overlay was being torn down, from a context that sits outside
//     // the navigator, and the pushed call screen could end up hidden while the
//     // call itself stayed live. openCall() only records the call; the
//     // root-level GlobalCallHost mounts/navigates to /call/[requestId] from any
//     // screen and keeps it in front for the life of the call.
//     openCall({ requestId: call.requestId, peerId: call.fromUserId, peerName: call.fromName });
//   };

//   // Tapped "Decline" on the full-screen overlay.
//   const declineIncomingCall = () => {
//     const call = incomingCall;
//     if (!call) return;
//     setIncomingCall(null);
//     clearRinging(call.requestId);
//     // A dedicated event (REQUIREMENT 3.2) — distinct from the ring-timeout
//     // case above, so call history can tell "actively declined" apart from
//     // "never answered". The backend relays this to the caller as the same
//     // call:end it's always listened for (see socketService.js's call:reject
//     // handler), so the caller's screen stops ringing immediately either way.
//     socketRef.current?.emit("call:reject", { toUserId: call.fromUserId, requestId: call.requestId });
//   };

//   // Notification entry points (see the context type above). They reuse the
//   // foreground flow's own state, so ringing, Accept/Decline, GlobalCallHost
//   // navigation and the WebRTC call screen are exactly the ones already tested.
//   const openCallFromNotification = (info: { requestId: string; peerId: string; peerName?: string }) => {
//     if (activeCallIdRef.current === info.requestId) return;
//     clearRinging(info.requestId);
//     reportCallEndedNative(info.requestId); // drop any native ring UI for it
//     openCall({ requestId: info.requestId, peerId: info.peerId, peerName: info.peerName });
//   };
//   const ingestIncomingCall = (info: { requestId: string; fromUserId: string; fromName?: string }) => {
//     const { requestId, fromUserId, fromName } = info;
//     if (activeCallIdRef.current === requestId) return;
//     if (!markRinging(requestId)) return;
//     if (activeCallIdRef.current) {
//       clearRinging(requestId);
//       socketRef.current?.emit("call:busy", { toUserId: fromUserId, requestId });
//       return;
//     }
//     callerIdByRequestRef.current.set(requestId, fromUserId);
//     if (fromName) callerNameByRequestRef.current.set(requestId, fromName);
//     if (isCallKeepAvailable()) {
//       callKeepActionsRef.current?.track(requestId);
//       displayIncomingCallNative(requestId, fromName || t("yourMatch"));
//       return;
//     }
//     setIncomingCall({ requestId, fromName, fromUserId });
//   };

//   return (
//     <SocketCtx.Provider
//       value={{
//         socket: socketInstance,
//         markCallActive,
//         markCallEnded,
//         activeCall,
//         callFocusTick,
//         abandonCall,
//         incomingCall,
//         acceptIncomingCall,
//         declineIncomingCall,
//         openCallFromNotification,
//         ingestIncomingCall,
//       }}
//     >
//       <SocketInstanceCtx.Provider value={socketInstance}>{children}</SocketInstanceCtx.Provider>
//     </SocketCtx.Provider>
//   );
// };

// export const useSocket = () => useContext(SocketInstanceCtx);
// // Lets the call screen tell this provider "a call is live" / "no call is live
// // anymore" so a second incoming call:invite can be answered with call:busy
// // immediately, without SocketContext needing to know anything else about the
// // call screen's internals.
// export const useCallPresence = () => {
//   const { markCallActive, markCallEnded } = useContext(SocketCtx);
//   return { markCallActive, markCallEnded };
// };
// // REQUIREMENT 1.1: backs IncomingCallOverlay.tsx — the ringing call (if any)
// // plus the Accept/Decline actions for it.
// export const useIncomingCall = () => {
//   const { incomingCall, acceptIncomingCall, declineIncomingCall } = useContext(SocketCtx);
//   return { incomingCall, acceptIncomingCall, declineIncomingCall };
// };
// // Backs GlobalCallHost.tsx (root layout): the call this device should be
// // showing, plus a tick that fires when the host should re-check right away.
// export const useCallHost = () => {
//   const { activeCall, callFocusTick, abandonCall } = useContext(SocketCtx);
//   return { activeCall, callFocusTick, abandonCall };
// };
// // Backs components/CallNotificationHost.tsx: turns server-validated
// // notification outcomes into the existing foreground call state.
// export const useCallNotificationBridge = () => {
//   const { openCallFromNotification, ingestIncomingCall, activeCall, incomingCall } = useContext(SocketCtx);
//   return { openCallFromNotification, ingestIncomingCall, activeCall, incomingCall };
// };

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
import { bumpDataVersion, onServerEvent } from "../api/requestSharing";
import { isKnownRoute } from "../utils/notificationLinks";
import { enqueueNotificationTap, enqueueChatTap } from "../utils/notificationRouting";
import {
  enqueueCallTap,
  cancelCallNotificationsForRequest,
} from "../services/callPush";
import { getMessagingApi } from "../services/firebaseMessaging";
import {
  setupCallKeep,
  registerVoipPush,
  displayIncomingCallNative,
  reportCallEndedNative,
  addCallKeepActionListeners,
  isCallKeepAvailable,
} from "../services/callKeepService";

type IncomingCall = {
  requestId: string;
  fromName?: string;
  fromUserId: string;
} | null;

// The one call this device is currently in (or is about to be in), from
// either side. `mounted` is false between "user accepted / native UI answered
// / push tapped" and "the /call/[requestId] screen has actually rendered" —
// that is the window GlobalCallHost.tsx (mounted once in app/_layout.tsx) is
// responsible for closing by navigating to the call screen, no matter which
// tab or stack screen the user happens to be on.
export type ActiveCall = {
  requestId: string;
  peerId: string;
  peerName?: string;
  isCaller: boolean;
  mounted: boolean;
};
type CallInfo = { peerId?: string; peerName?: string; isCaller?: boolean };

const SocketCtx = createContext<{
  socket: Socket | null;
  markCallActive: (requestId: string, info?: CallInfo) => void;
  markCallEnded: (requestId?: string) => void;
  activeCall: ActiveCall | null;
  callFocusTick: number;
  abandonCall: () => void;
  // REQUIREMENT 1.1 (foreground incoming-call ringtone/overlay): the current
  // ringing call, if any — null the rest of the time. See
  // src/components/IncomingCallOverlay.tsx, which is what actually renders
  // this and plays the ringtone; this context just owns the state + the
  // accept/decline actions so any screen could theoretically trigger them.
  incomingCall: IncomingCall;
  acceptIncomingCall: () => void;
  declineIncomingCall: () => void;
  // Notification-driven entry points (see components/CallNotificationHost.tsx).
  // Both only record intent in the SAME state the foreground flow uses; the
  // existing overlay / GlobalCallHost / call screen do the rest.
  //   openCallFromNotification: the server accepted this call for us (Accept
  //     tapped on a notification) -> open the call screen as the callee.
  //   ingestIncomingCall: the server confirmed a call is STILL ringing (a ring
  //     notification was tapped) -> show the normal incoming-call UI.
  openCallFromNotification: (info: {
    requestId: string;
    peerId: string;
    peerName?: string;
  }) => void;
  ingestIncomingCall: (info: {
    requestId: string;
    fromUserId: string;
    fromName?: string;
  }) => void;
}>({
  socket: null,
  markCallActive: () => {},
  markCallEnded: () => {},
  activeCall: null,
  callFocusTick: 0,
  abandonCall: () => {},
  incomingCall: null,
  acceptIncomingCall: () => {},
  declineIncomingCall: () => {},
  openCallFromNotification: () => {},
  ingestIncomingCall: () => {},
});

// The socket instance lives in its OWN context. It changes only on login /
// logout / account switch, whereas SocketCtx above changes on every ringing /
// call-state tick. Components that merely listen for events (tab counts, chat
// list, dashboards, notifications...) read this one through useSocket(), so a
// call no longer re-renders them.
const SocketInstanceCtx = createContext<Socket | null>(null);

// Lazily required, like callKeepService.ts's native modules — importing this
// module must never crash an environment where the native Firebase Messaging
// module isn't linked yet (Expo Go, or a JS-only preview build before the
// @react-native-firebase packages have actually been compiled in via a
// custom dev-client / EAS build).
// (Now goes through src/services/firebaseMessaging.ts, which supports both the modular and the
// old namespaced Firebase API.)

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
// socketService.js's sendVoipPushNotification. None of this can be verified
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
// the app. A call in progress (or ringing) always keeps the socket open.
const BACKGROUND_DISCONNECT_MS = 2 * 60 * 1000;

const registerPushToken = async (channelName: string) => {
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
      return;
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
        await authApi
          .savePushToken(deviceToken)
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
      return;
    }

    if (Platform.OS === "ios") {
      const fm = getMessagingApi();
      if (!fm) return; // native module not linked in this build

      // Expo's first-run permission flow has already requested notifications.
      // Register APNs only after that permission is present; do not prompt here.
      await fm.registerDeviceForRemoteMessages();
      const fcmToken = await fm.getToken();
      if (fcmToken) {
        await authApi.savePushToken(fcmToken).catch(() => {});
      }
    }
  } catch (e: any) {
    console.warn("[push] registerPushToken failed", e?.message ?? e);
    // Expo Go, simulator without push capability, or missing Firebase config —
    // fails silently so it never blocks app usage.
  }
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
  const { user, token } = useAuth();
  const { t } = useLanguage();
  const router = useRouter();
  const socketRef = useRef<Socket | null>(null);
  const [socketInstance, setSocketInstance] = useState<Socket | null>(null);
  // REQUIREMENT 1.1: the call currently ringing in the foreground JS overlay
  // (IncomingCallOverlay.tsx). Only ever set on the CallKeep-unavailable
  // path below — when CallKeep IS available, the native
  // CallKit/ConnectionService screen already rings and shows Accept/Decline,
  // so there's nothing for this JS overlay to add.
  const [incomingCall, setIncomingCall] = useState<IncomingCall>(null);
  const incomingCallRef = useRef<IncomingCall>(null);
  incomingCallRef.current = incomingCall;
  // Tracks requestIds the caller has already hung up on before the callee
  // answered. Without this, tapping "Accept" a beat after the caller cancels
  // would still push into the call screen, which would then wait forever for
  // an offer/answer that's never coming (the caller has already torn its
  // peer connection down and left).
  const cancelledCallsRef = useRef<Set<string>>(new Set());
  // requestIds currently ringing on this device. A repeated call:invite for the
  // same request (server replay after a reconnect, duplicate delivery) must not
  // ring a second time. Cleared when the call ends / is answered / is declined.
  const ringingRequestsRef = useRef<Map<string, number>>(new Map());
  const RING_DEDUPE_MS = 50_000;
  const markRinging = (requestId: string) => {
    const now = Date.now();
    const at = ringingRequestsRef.current.get(requestId);
    if (at !== undefined && now - at < RING_DEDUPE_MS) return false;
    ringingRequestsRef.current.set(requestId, now);
    return true;
  };
  const clearRinging = (requestId?: string) => {
    if (requestId) ringingRequestsRef.current.delete(requestId);
  };
  // Which call (if any) is currently active on this device — set by the call
  // screen itself (app/call/[requestId].tsx via useCallPresence below) once
  // it's actually up, cleared when it leaves. Used to answer "am I already on
  // a call?" the instant a new call:invite comes in, so a second incoming
  // call can be auto-declined as busy instead of ringing uselessly.
  const activeCallIdRef = useRef<string | null>(null);
  // Full record of the current call (see ActiveCall above) — the state is
  // what GlobalCallHost.tsx reacts to; the ref mirrors it so handlers
  // registered once (socket listeners, CallKeep callbacks) always read the
  // latest value instead of a stale closure.
  const [activeCall, setActiveCallState] = useState<ActiveCall | null>(null);
  const activeCallRef = useRef<ActiveCall | null>(null);
  // Bumped on events that should make the host re-check "is the call screen
  // actually in front?" right now (e.g. the callee just picked up).
  const [callFocusTick, setCallFocusTick] = useState(0);
  const setActiveCall = (next: ActiveCall | null) => {
    activeCallRef.current = next;
    activeCallIdRef.current = next ? next.requestId : null;
    setActiveCallState(next);
  };
  // Called by the call screen itself once it is mounted (both sides).
  const markCallActive = (requestId: string, info?: CallInfo) => {
    const prev = activeCallRef.current;
    const base = prev && prev.requestId === requestId ? prev : null;
    const next: ActiveCall = {
      requestId,
      peerId: info?.peerId ?? base?.peerId ?? "",
      peerName: info?.peerName ?? base?.peerName,
      isCaller: info?.isCaller ?? base?.isCaller ?? false,
      mounted: true,
    };
    if (
      base &&
      base.mounted &&
      base.peerId === next.peerId &&
      base.peerName === next.peerName &&
      base.isCaller === next.isCaller
    ) {
      return; // nothing changed — avoid a pointless re-render
    }
    setActiveCall(next);
  };
  // requestId is optional; when given, a late/stale cleanup from a previous
  // call's screen can't wipe out a newer call's record.
  const markCallEnded = (requestId?: string) => {
    const cur = activeCallRef.current;
    if (requestId && cur && cur.requestId !== requestId) return;
    clearRinging(requestId ?? cur?.requestId);
    setActiveCall(null);
  };
  // Single entry point for "this device should now be in a call screen" —
  // used by Accept on the overlay, the native CallKit/ConnectionService
  // answer, and a tapped call push. It only records the intent; the actual
  // navigation is done centrally by GlobalCallHost.tsx at the root layout.
  const openCall = (info: {
    requestId: string;
    peerId: string;
    peerName?: string;
    isCaller?: boolean;
  }) => {
    setActiveCall({
      requestId: info.requestId,
      peerId: info.peerId,
      peerName: info.peerName,
      isCaller: !!info.isCaller,
      mounted: false,
    });
  };
  // Last resort, used by GlobalCallHost only when a call it was asked to
  // show never managed to appear: tell the other side and release the
  // "busy" state so this device isn't stuck unable to take another call.
  const abandonCall = () => {
    const cur = activeCallRef.current;
    if (!cur) return;
    if (cur.peerId)
      socketRef.current?.emit("call:end", {
        toUserId: cur.peerId,
        requestId: cur.requestId,
      });
    reportCallEndedNative(cur.requestId);
    setActiveCall(null);
  };
  // Who to route to for a call CallKeep/VoIP push told us about — the native
  // side only ever hands back a call's UUID (see callKeepService.ts), never
  // the other participant's user id, so this fills that gap.
  const callerIdByRequestRef = useRef<Map<string, string>>(new Map());
  // Mirrors callerIdByRequestRef but for the caller's display name — CallKit/
  // ConnectionService's onAnswer only ever hands back a requestId (see
  // callKeepService.ts), never the name, so it has to be looked up from here
  // instead of a route param at that point. Populated everywhere
  // callerIdByRequestRef is (the VoIP push handler and the call:invite
  // socket handler below), since fromName is available at both those sites.
  const callerNameByRequestRef = useRef<Map<string, string>>(new Map());
  const callKeepActionsRef = useRef<{
    remove: () => void;
    track: (requestId: string) => void;
  } | null>(null);

  // Native incoming-call UI setup — once per app session, independent of the
  // socket connection lifecycle below (this should be ready even before
  // login finishes, so a VoIP push arriving early isn't missed). See
  // src/services/callKeepService.ts for exactly what this can/can't do.
  useEffect(() => {
    setupCallKeep(APP_NAME);

    const actions = addCallKeepActionListeners({
      onAnswer: (requestId) => {
        // Same guard as the Alert-based Accept path below and the push-tap
        // path in navigateFromPush: don't walk into a dead call if the caller
        // already hung up while this was ringing natively.
        clearRinging(requestId);
        if (cancelledCallsRef.current.has(requestId)) {
          cancelledCallsRef.current.delete(requestId);
          reportCallEndedNative(requestId);
          return;
        }
        const fromUserId = callerIdByRequestRef.current.get(requestId);
        if (fromUserId) {
          const fromName = callerNameByRequestRef.current.get(requestId);
          // Centralized: GlobalCallHost (root layout) performs the actual
          // navigation, waiting for the navigator to be ready if needed
          // (e.g. the app was cold-started by answering from the lock screen).
          openCall({ requestId, peerId: fromUserId, peerName: fromName });
        }
      },
      onEnd: (requestId) => {
        clearRinging(requestId);
        const fromUserId = callerIdByRequestRef.current.get(requestId);
        if (fromUserId) {
          socketRef.current?.emit("call:end", {
            toUserId: fromUserId,
            requestId,
          });
        }
      },
    });
    callKeepActionsRef.current = actions;

    // iOS only (see registerVoipPush) — Android's equivalent is the regular
    // high-priority FCM push already handled by registerPushToken below.
    const unregisterVoip = registerVoipPush(
      (voipToken) => {
        authApi.saveVoipToken(voipToken).catch(() => {});
      },
      (payload) => {
        const requestId = payload?.requestId;
        const fromUserId = payload?.fromUserId;
        const fromName = payload?.fromName;
        if (!requestId || !fromUserId) return;
        if (activeCallIdRef.current) {
          socketRef.current?.emit("call:busy", {
            toUserId: fromUserId,
            requestId,
          });
          return;
        }
        callerIdByRequestRef.current.set(requestId, fromUserId);
        if (fromName) callerNameByRequestRef.current.set(requestId, fromName);
        callKeepActionsRef.current?.track(requestId);
        displayIncomingCallNative(requestId, fromName || t("yourMatch"));
      },
    );

    return () => {
      actions.remove();
      unregisterVoip();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!token || !user) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      // Consumers must stop holding the closed socket (previously they kept it
      // until some unrelated re-render).
      setSocketInstance(null);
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
    socket.on("session_revoked", () => {
      sessionRevoked = true;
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

    socket.on("connect", () => {
      socket.emit("join_room", user.userId);
      socket.emit("register_user", user.userId);
      const last = lastPushRegistration;
      if (
        last &&
        last.userId === String(user.userId) &&
        Date.now() - last.at < PUSH_REGISTER_MIN_GAP_MS
      ) {
        return;
      }
      lastPushRegistration = { userId: String(user.userId), at: Date.now() };
      registerPushToken(
        t("pushChannelNameTemplate").replace("{app}", APP_NAME),
      ).then(() => registerExpoPushToken());
    });

    // Battery: an always-open socket keeps pinging the server (waking the
    // radio) even while the app is in the background. Close it after a grace
    // period in the background and reopen it the moment the app is foregrounded
    // again. Never while a call is live or ringing.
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
        if (!socket.connected && !socket.active) socket.connect();
        return;
      }
      clearBgTimer();
      const scheduleClose = () => {
        bgTimer = setTimeout(() => {
          bgTimer = null;
          if (activeCallRef.current || incomingCallRef.current) {
            scheduleClose(); // call still going — check again later
            return;
          }
          socket.disconnect();
        }, BACKGROUND_DISCONNECT_MS);
      };
      scheduleClose();
    };
    const appStateSub = AppState.addEventListener("change", onAppState);

    // A call:invite arriving means the other participant tapped "call" in chat.
    // fromUserId is who we (the callee) must send our answer/ICE candidates back to.
    socket.on(
      "call:invite",
      (payload: {
        requestId: string;
        fromName?: string;
        fromUserId: string;
        replay?: boolean;
      }) => {
        const { requestId, fromName, fromUserId } = payload;

        // Same call we are already in / already ringing for: nothing to do — and
        // NOT busy. Covers a server replay after a reconnect (payload.replay) and
        // a duplicate delivery. A genuine NEW attempt for the same request (a
        // re-dial) is never suppressed: the map is cleared whenever a call ends,
        // is answered or declined, and only replays consult it.
        if (activeCallIdRef.current === requestId) return;
        if (incomingCallRef.current?.requestId === requestId) return;
        if (payload.replay) {
          if (!markRinging(requestId)) return;
        } else {
          ringingRequestsRef.current.set(requestId, Date.now());
        }

        // Already on a call on this device — let the caller know right away
        // instead of ringing for the full no-answer window. Matters more here
        // than a typical chat app: this is blood-donation/emergency calling,
        // and the caller may need to move on to another donor immediately.
        if (activeCallIdRef.current) {
          clearRinging(requestId);
          socket.emit("call:busy", { toUserId: fromUserId, requestId });
          return;
        }

        callerIdByRequestRef.current.set(requestId, fromUserId);
        if (fromName) callerNameByRequestRef.current.set(requestId, fromName);

        // Prefer the real native incoming-call screen (CallKit/ConnectionService)
        // when it's actually available (a custom dev-client/EAS build with
        // react-native-callkeep linked) — the same UI a VoIP push would trigger,
        // for a consistent experience whether the app was already open or not.
        // Falls back to the in-app Alert below in Expo Go / before that build,
        // exactly as it worked before this was added.
        if (isCallKeepAvailable()) {
          callKeepActionsRef.current?.track(requestId);
          displayIncomingCallNative(requestId, fromName || t("yourMatch"));
          return;
        }

        // REQUIREMENT 1.1: CallKeep isn't available in this build (Expo Go, or
        // no custom dev-client yet) — previously this fell back to a silent
        // Alert.alert() popup with no ringtone, easy to miss entirely. Instead,
        // surface the full-screen ringing overlay (IncomingCallOverlay.tsx,
        // mounted once in app/_layout.tsx) which plays a looping ringtone the
        // moment this state is set and stops it the instant it's cleared —
        // whether that's Accept, Decline, or the 45s ring-timeout below.
        setIncomingCall({ requestId, fromName, fromUserId });
      },
    );

    // Global (not just the call screen's own listener): remember a call ended
    // in case it ends while the Accept/Decline alert above is still showing,
    // before the call screen has even mounted to hear this itself. Also
    // dismisses any native CallKit/ConnectionService screen currently
    // ringing for it — that native UI doesn't go away on its own just
    // because the other side hung up; it has to be told explicitly.
    socket.on("call:end", (payload: { requestId: string }) => {
      if (!payload?.requestId) return;
      cancelledCallsRef.current.add(payload.requestId);
      clearRinging(payload.requestId);
      setTimeout(
        () => cancelledCallsRef.current.delete(payload.requestId),
        30000,
      );
      reportCallEndedNative(payload.requestId);
      // The caller hung up (or the call timed out) while our own ringing
      // overlay was still showing — dismiss it (and stop the ringtone, via
      // IncomingCallOverlay's effect on incomingCall going null) instead of
      // leaving it ringing for a call that no longer exists.
      setIncomingCall((c) => (c?.requestId === payload.requestId ? null : c));
      // Accepted locally but the call screen hasn't opened yet, and the other
      // side already hung up — drop the pending call instead of navigating
      // into a call that no longer exists.
      const pending = activeCallRef.current;
      if (
        pending &&
        !pending.mounted &&
        pending.requestId === payload.requestId
      ) {
        setActiveCall(null);
      }
    });

    // The backend decided this call is over without either side hanging up:
    // the 45 s ring window elapsed (call:missed) or an action arrived too late
    // — expired / cancelled / already answered (call:invalid). Dismiss any
    // ringing UI for it; never open a call screen for it.
    const onCallGone = (payload: { requestId?: string }) => {
      const requestId = payload?.requestId;
      if (!requestId) return;
      clearRinging(requestId);
      reportCallEndedNative(requestId);
      setIncomingCall((c) => (c?.requestId === requestId ? null : c));
      const pending = activeCallRef.current;
      if (pending && !pending.mounted && pending.requestId === requestId) {
        setActiveCall(null);
      }
    };
    socket.on("call:missed", onCallGone);
    socket.on("call:invalid", onCallGone);

    // Relayed by the backend (services/socketService.js) to the CALLER when
    // the callee picks up. Handled globally so the caller's call screen is
    // guaranteed to be in front at that moment even if something else
    // (a screen opened from a notification, a tab switch...) got on top of it
    // while it was ringing — GlobalCallHost re-checks on every tick.
    socket.on("call:accept", (payload: { requestId: string }) => {
      const cur = activeCallRef.current;
      if (cur && payload?.requestId === cur.requestId) {
        setCallFocusTick((n) => n + 1);
      }
    });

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
      // Request notifications (type + role + requestId ...) go through the
      // central, role-aware NotificationRouter, which waits for auth / mode /
      // navigation readiness and de-duplicates. Everything else (chat, calls,
      // plain-link notifications) keeps the handling below.
      // Call notifications (MISSED_CALL -> Call History, never the call screen;
      // INCOMING_CALL taps -> re-validated with the server first) are queued for
      // <CallNotificationHost/>, which waits for auth + navigator readiness.
      if (enqueueCallTap(data)) return;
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
      // that carried any params, calls included.
      let params = data?.params;
      if (typeof params === "string") {
        try {
          params = JSON.parse(params);
        } catch {
          params = undefined;
        }
      }
      // A call notification tapped after the caller already hung up (very
      // plausible — pushes are often opened well after the fact) shouldn't
      // walk into a dead call screen waiting for an offer that's never coming.
      if (link.startsWith("/call/") && params?.requestId) {
        if (cancelledCallsRef.current.has(params.requestId)) {
          cancelledCallsRef.current.delete(params.requestId);
          return;
        }
        // Already on a different call on this device — stacking a second
        // call screen on top would grab the mic/camera twice at once.
        // Answer as busy instead, same as a second live incoming call.
        if (
          activeCallIdRef.current &&
          activeCallIdRef.current !== params.requestId
        ) {
          if (params.toUserId) {
            socketRef.current?.emit("call:busy", {
              toUserId: params.toUserId,
              requestId: params.requestId,
            });
          }
          return;
        }
      }
      // Same central path as Accept / native answer: the root-level host
      // navigates, so a call opened from a notification tap also lands on the
      // call screen from any tab or sub-screen.
      if (link.startsWith("/call/") && params?.requestId && params?.toUserId) {
        openCall({
          requestId: params.requestId,
          peerId: params.toUserId,
          peerName: params.toUserName || undefined,
        });
        return;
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

  // Ring timeout, foreground overlay side (REQUIREMENT 1.1: "stop the
  // ringtone immediately when the call is accepted, rejected, or times
  // out"). Mirrors the caller's own 45s no-answer timeout in
  // app/call/[requestId].tsx. No socket emit here on purpose — the caller's
  // side independently gives up at the same ~45s mark and emits call:end
  // (which the backend uses to mark this call "missed" in history, see
  // services/socketService.js), so this only needs to clear our own local
  // ringing UI/ringtone rather than duplicate that signal.
  useEffect(() => {
    if (!incomingCall) return;
    const requestId = incomingCall.requestId;
    const timer = setTimeout(() => {
      setIncomingCall((c) => (c?.requestId === requestId ? null : c));
    }, 45000);
    return () => clearTimeout(timer);
  }, [incomingCall]);

  // Tapped "Accept" on the full-screen overlay.
  const acceptIncomingCall = () => {
    const call = incomingCall;
    if (!call) return;
    setIncomingCall(null);
    clearRinging(call.requestId);
    // Stop the Notifee ring notification too (Android), if one is showing.
    cancelCallNotificationsForRequest(call.requestId).catch(() => {});
    // The caller may have already hung up while the overlay was on screen —
    // same guard as the CallKeep native-answer path above.
    if (cancelledCallsRef.current.has(call.requestId)) {
      cancelledCallsRef.current.delete(call.requestId);
      return;
    }
    // Tells the backend (and, through it, the caller + call history) this
    // was actually answered — see services/socketService.js's call:accept
    // handler and REQUIREMENT 3.2.
    socketRef.current?.emit("call:accept", {
      toUserId: call.fromUserId,
      requestId: call.requestId,
    });
    // isCaller is omitted (callee side) — the call screen waits for an offer
    // instead of sending one. See app/call/[requestId].tsx.
    //
    // Navigation is no longer done inline here: it used to fire in the same
    // tick the overlay was being torn down, from a context that sits outside
    // the navigator, and the pushed call screen could end up hidden while the
    // call itself stayed live. openCall() only records the call; the
    // root-level GlobalCallHost mounts/navigates to /call/[requestId] from any
    // screen and keeps it in front for the life of the call.
    openCall({
      requestId: call.requestId,
      peerId: call.fromUserId,
      peerName: call.fromName,
    });
  };

  // Tapped "Decline" on the full-screen overlay.
  const declineIncomingCall = () => {
    const call = incomingCall;
    if (!call) return;
    setIncomingCall(null);
    clearRinging(call.requestId);
    cancelCallNotificationsForRequest(call.requestId).catch(() => {});
    // A dedicated event (REQUIREMENT 3.2) — distinct from the ring-timeout
    // case above, so call history can tell "actively declined" apart from
    // "never answered". The backend relays this to the caller as the same
    // call:end it's always listened for (see socketService.js's call:reject
    // handler), so the caller's screen stops ringing immediately either way.
    socketRef.current?.emit("call:reject", {
      toUserId: call.fromUserId,
      requestId: call.requestId,
    });
  };

  // Notification entry points (see the context type above). They reuse the
  // foreground flow's own state, so ringing, Accept/Decline, GlobalCallHost
  // navigation and the WebRTC call screen are exactly the ones already tested.
  const openCallFromNotification = (info: {
    requestId: string;
    peerId: string;
    peerName?: string;
  }) => {
    if (activeCallIdRef.current === info.requestId) return;
    clearRinging(info.requestId);
    reportCallEndedNative(info.requestId); // drop any native ring UI for it
    openCall({
      requestId: info.requestId,
      peerId: info.peerId,
      peerName: info.peerName,
    });
  };
  const ingestIncomingCall = (info: {
    requestId: string;
    fromUserId: string;
    fromName?: string;
  }) => {
    const { requestId, fromUserId, fromName } = info;
    if (activeCallIdRef.current === requestId) return;
    if (!markRinging(requestId)) return;
    if (activeCallIdRef.current) {
      clearRinging(requestId);
      socketRef.current?.emit("call:busy", { toUserId: fromUserId, requestId });
      return;
    }
    callerIdByRequestRef.current.set(requestId, fromUserId);
    if (fromName) callerNameByRequestRef.current.set(requestId, fromName);
    if (isCallKeepAvailable()) {
      callKeepActionsRef.current?.track(requestId);
      displayIncomingCallNative(requestId, fromName || t("yourMatch"));
      return;
    }
    setIncomingCall({ requestId, fromName, fromUserId });
  };

  return (
    <SocketCtx.Provider
      value={{
        socket: socketInstance,
        markCallActive,
        markCallEnded,
        activeCall,
        callFocusTick,
        abandonCall,
        incomingCall,
        acceptIncomingCall,
        declineIncomingCall,
        openCallFromNotification,
        ingestIncomingCall,
      }}
    >
      <SocketInstanceCtx.Provider value={socketInstance}>
        {children}
      </SocketInstanceCtx.Provider>
    </SocketCtx.Provider>
  );
};

export const useSocket = () => useContext(SocketInstanceCtx);
// Lets the call screen tell this provider "a call is live" / "no call is live
// anymore" so a second incoming call:invite can be answered with call:busy
// immediately, without SocketContext needing to know anything else about the
// call screen's internals.
export const useCallPresence = () => {
  const { markCallActive, markCallEnded } = useContext(SocketCtx);
  return { markCallActive, markCallEnded };
};
// REQUIREMENT 1.1: backs IncomingCallOverlay.tsx — the ringing call (if any)
// plus the Accept/Decline actions for it.
export const useIncomingCall = () => {
  const { incomingCall, acceptIncomingCall, declineIncomingCall } =
    useContext(SocketCtx);
  return { incomingCall, acceptIncomingCall, declineIncomingCall };
};
// Backs GlobalCallHost.tsx (root layout): the call this device should be
// showing, plus a tick that fires when the host should re-check right away.
export const useCallHost = () => {
  const { activeCall, callFocusTick, abandonCall } = useContext(SocketCtx);
  return { activeCall, callFocusTick, abandonCall };
};
// Backs components/CallNotificationHost.tsx: turns server-validated
// notification outcomes into the existing foreground call state.
export const useCallNotificationBridge = () => {
  const {
    openCallFromNotification,
    ingestIncomingCall,
    activeCall,
    incomingCall,
  } = useContext(SocketCtx);
  return {
    openCallFromNotification,
    ingestIncomingCall,
    activeCall,
    incomingCall,
  };
};
