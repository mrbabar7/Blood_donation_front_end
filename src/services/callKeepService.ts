// ============================================================================
// Native incoming-call UI (CallKit on iOS / ConnectionService on Android via
// react-native-callkeep), plus iOS PushKit VoIP token + payload handling via
// react-native-voip-push-notification.
//
// WHY THIS EXISTS: the app/call/[requestId].tsx screen + its Alert.alert popup
// (SocketContext.tsx) only works while the app's JS is already running. A
// regular push notification (see socketService.js's sendPushNotification) can
// bring a backgrounded app back to life, but cannot reliably wake an iOS app
// that's already been fully killed — and even when it can, an OS banner
// tapped by hand is not the same experience as a phone actually ringing with
// a native Accept/Decline screen. This file is what makes the latter possible.
//
// HOW FAR THIS GETS YOU, PLAINLY:
// - iOS: PushKit is Apple's OS-level guarantee that a VoIP push wakes the app
//   even from fully killed — that part of the promise is solid, it's the
//   entire reason PushKit exists. What's NOT verifiable from here is the
//   server-side delivery path (see socketService.js's sendVoipPushNotification
//   for the exact caveat about your Firebase project's APNs credential type)
//   and the CallKit UI itself, which can only be checked on a real device with
//   your own Apple Developer VoIP push setup.
// - Android: react-native-callkeep's ConnectionService gives a full native
//   incoming-call screen when this code runs — while the app is foregrounded,
//   or backgrounded with its process still alive (the common case). Reviving
//   a fully-killed Android app into a cold-started native ringing screen needs
//   a background FCM message handler wired at the native layer (typically via
//   @react-native-firebase/messaging's setBackgroundMessageHandler, a
//   different push library from the expo-notifications this app already
//   uses) — that is a separate, larger piece of work this file does NOT
//   attempt, so don't assume Android is covered for the fully-killed case.
//
// This entire module is a no-op (never throws) if the native modules aren't
// linked — i.e. in Expo Go, or before your first custom dev-client / EAS
// build with these packages actually compiled in. See package.json for the
// two dependencies this needs: react-native-callkeep and
// react-native-voip-push-notification. Verify their current versions on npm
// before installing — the ones pinned there were current at the time this was
// written but this file was never run against an actual install.
// ============================================================================

import { Platform } from "react-native";

// Both native modules are required lazily inside try/catch, not at the top of
// the file, so importing this module never crashes an environment where they
// aren't linked (Expo Go, or a JS-only preview build).
let RNCallKeep: any = null;
let VoipPushNotification: any = null;
// ANDROID FIX ("call notification shows, then ends at once; no Accept/Decline
// screen"): CallKeep is used on iOS ONLY. On Android it ran self-managed
// without the required VoiceConnectionService declared in AndroidManifest, so
// displayIncomingCall() showed no screen at all (a self-managed app must draw
// its own) and Android immediately ended the connection. That "endCall" event
// sent call:end to the caller, the server marked the call rejected and pushed
// CALL_CANCELLED, which removed the Notifee ring notification. Worse, because
// CallKeep "existed", SocketContext skipped the in-app IncomingCallOverlay.
// With RNCallKeep left null on Android, every function below is a no-op there:
// the foreground uses IncomingCallOverlay (Accept / Decline) and the
// background / killed case uses the Notifee ring from callPush.ts.
try {
  if (Platform.OS === "ios") {
    RNCallKeep = require("react-native-callkeep").default;
  }
} catch {
  // Not linked — every function below degrades to a safe no-op.
}
try {
  if (Platform.OS === "ios") {
    VoipPushNotification =
      require("react-native-voip-push-notification").default;
  }
} catch {
  // Not linked, or non-iOS — VoIP push token registration simply won't fire.
}

let isSetUp = false;

// react-native-callkeep needs a UUID string per call. This app already has a
// unique-enough identifier for every call (the chat/request's requestId), so
// rather than maintain a separate id<->uuid map, this derives a stable,
// deterministic UUID-*shaped* string from it — CallKeep only needs it to be a
// consistent, unique string per call for its own bookkeeping, not a real
// RFC4122 random UUID.
const requestIdToUuid = (requestId: string): string => {
  let hash = 0;
  for (let i = 0; i < requestId.length; i++) {
    hash = (hash * 31 + requestId.charCodeAt(i)) >>> 0;
  }
  const hex = hash.toString(16).padStart(8, "0");
  return `${hex}-${hex.slice(0, 4)}-4${hex.slice(1, 4)}-8${hex.slice(1, 4)}-${hex}${hex.slice(0, 4)}`;
};

export const setupCallKeep = async (appName: string): Promise<boolean> => {
  if (!RNCallKeep || isSetUp) return isSetUp;
  try {
    await RNCallKeep.setup({
      ios: {
        appName,
        // REQUIREMENT 1.3: voice-calling only — video support fully removed
        // from this app (see app/call/[requestId].tsx), so CallKit shouldn't
        // advertise a video capability it will never use.
        supportsVideo: false,
        maximumCallGroups: "1",
        maximumCallsPerCallGroup: "1",
      },
      android: {
        alertTitle: "Phone account permission",
        alertDescription: `${appName} needs access to display calls.`,
        cancelButton: "Cancel",
        okButton: "OK",
        // selfManaged: this app manages its own audio (WebRTC), not the
        // telecom framework's — the standard mode for VoIP apps using
        // react-native-webrtc rather than the device's native call/SIM stack.
        selfManaged: true,
        additionalPermissions: [],
      },
    });
    RNCallKeep.setAvailable(true);
    isSetUp = true;
  } catch (err) {
    console.warn("[callKeep] setup failed (expected in Expo Go):", err);
  }
  return isSetUp;
};

// iOS only. Registers for a PushKit VoIP token and forwards it via onToken so
// the caller (SocketContext.tsx) can save it through authApi.saveVoipToken.
// onNotification fires when a VoIP push actually arrives — the caller uses it
// to pull requestId/fromName/fromUserId out of the payload and call
// displayIncomingCallNative below.
export const registerVoipPush = (
  onToken: (token: string) => void,
  onNotification: (payload: any) => void,
) => {
  if (!VoipPushNotification) return () => {};

  VoipPushNotification.addEventListener("register", (token: string) => {
    if (token) onToken(token);
  });
  VoipPushNotification.addEventListener("notification", (notification: any) => {
    onNotification(notification);
  });
  // Cold start: the app may be launched *by* the VoIP push itself, in which
  // case the events above fired before this listener existed. This replays
  // them once JS is actually ready to handle them.
  VoipPushNotification.addEventListener(
    "didLoadWithEvents",
    (events: any[]) => {
      if (!events?.length) return;
      for (const { name, data } of events) {
        if (name === "RNVoipPushRemoteNotificationsRegisteredEvent" && data) {
          onToken(data);
        } else if (
          name === "RNVoipPushRemoteNotificationReceivedEvent" &&
          data
        ) {
          onNotification(data);
        }
      }
    },
  );

  VoipPushNotification.registerVoipToken();

  return () => {
    VoipPushNotification.removeEventListener("register");
    VoipPushNotification.removeEventListener("notification");
    VoipPushNotification.removeEventListener("didLoadWithEvents");
  };
};

// Shows the native incoming-call screen (CallKit/ConnectionService). Safe to
// call from either an actual VoIP push or a live "call:invite" socket event
// while foregrounded — same native call UI either way. Voice-only
// (REQUIREMENT 1.3) — there is no `hasVideo` param anymore since this app
// never offers a video call.
export const displayIncomingCallNative = (
  requestId: string,
  callerName: string,
) => {
  if (!RNCallKeep) return;
  try {
    RNCallKeep.displayIncomingCall(
      requestIdToUuid(requestId),
      callerName,
      callerName,
      "generic",
      false,
    );
  } catch (err) {
    console.warn("[callKeep] displayIncomingCall failed:", err);
  }
};

// Tells CallKit the call has actually connected — without this, iOS's native
// call UI can stay visually stuck on "connecting" even once audio is already
// flowing, because nothing told CallKit the state actually changed. Call this
// once, right when the peer connection first connects (see app/call/[requestId].tsx).
export const reportCallConnectedNative = (requestId: string) => {
  if (!RNCallKeep) return;
  try {
    RNCallKeep.setCurrentCallActive(requestIdToUuid(requestId));
  } catch {
    // iOS-only concept; safe no-op on Android or if it was never displayed natively.
  }
};

// Tells CallKit/ConnectionService the call is over — must be called whenever
// the call ends for ANY reason (hung up, declined, no answer, busy,
// disconnected) or the native call screen/notification will be left showing
// a call that no longer exists.
export const reportCallEndedNative = (requestId: string) => {
  if (!RNCallKeep) return;
  try {
    RNCallKeep.endCall(requestIdToUuid(requestId));
  } catch {
    // Nothing to clean up if it was never displayed natively in the first place.
  }
};

// Bridges native Accept/Decline actions (tapped on the CallKit/ConnectionService
// UI itself, not inside this app's own JS Alert) back into the app's normal
// call flow. `track(requestId)` must be called once per call right after
// displayIncomingCallNative so the UUID CallKeep hands back on answer/end can
// be translated back to the requestId the rest of the app uses.
export const addCallKeepActionListeners = (handlers: {
  onAnswer: (requestId: string) => void;
  onEnd: (requestId: string) => void;
}): { remove: () => void; track: (requestId: string) => void } => {
  const uuidToRequestId = new Map<string, string>();
  const track = (requestId: string) =>
    uuidToRequestId.set(requestIdToUuid(requestId), requestId);

  if (!RNCallKeep) {
    return { remove: () => {}, track };
  }

  const onAnswerCall = ({ callUUID }: { callUUID: string }) => {
    const requestId = uuidToRequestId.get(callUUID);
    if (requestId) handlers.onAnswer(requestId);
  };
  const onEndCall = ({ callUUID }: { callUUID: string }) => {
    const requestId = uuidToRequestId.get(callUUID);
    if (requestId) handlers.onEnd(requestId);
  };

  RNCallKeep.addEventListener("answerCall", onAnswerCall);
  RNCallKeep.addEventListener("endCall", onEndCall);

  return {
    remove: () => {
      RNCallKeep.removeEventListener("answerCall", onAnswerCall);
      RNCallKeep.removeEventListener("endCall", onEndCall);
    },
    track,
  };
};

export const isCallKeepAvailable = () => !!RNCallKeep;
