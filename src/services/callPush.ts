// ============================================================================
// Incoming-call push handling for BACKGROUND / KILLED / LOCKED states.
//
// Contract with the backend (services/callPushService.js):
//   INCOMING_CALL  data-only, high-priority FCM. Raises a Notifee notification
//                  with Decline / Accept actions on the `incoming_calls`
//                  channel — but only after asking the server whether the call
//                  is still ringing (GET /calls/:id/state).
//   CALL_CANCELLED data-only. Removes the still-visible ringing notification.
//   MISSED_CALL    system notification; tap => Call History (see callTaps below).
//
// Registered ONCE: pushHandlers.registerPushHandlers() (called at module scope
// in app/_layout.tsx) delegates to handleCallDataMessage / handleCallNotifeeEvent,
// because FCM's background message handler and Notifee's background event
// handler can each only have ONE registration.
//
// Notification actions (Android / Notifee):
//   Decline  no app launch. POST /calls/:id/decline straight from the headless
//            task; notification removed; caller is told by the server
//            (Socket.IO + push). Never opens the call screen.
//   Accept   cannot answer WebRTC from a terminated process (no UI, no mic
//            session, maybe no auth yet). It records a pending action, swaps
//            the ring for a silent "Connecting…" notification and launches the
//            app; <CallNotificationHost/> then restores auth + navigation,
//            checks the mic permission, asks the SERVER to accept, and only
//            then opens the call screen.
//   Tap      launches the app; the host re-validates and shows the normal
//            in-app incoming-call UI if the call is still ringing.
//
// iOS: Notifee action buttons are Android-centric. iOS uses the VoIP/CallKit
// path (callKeepService) or the alert push whose tap goes through the same
// host re-validation. See docs/CALL_NOTIFICATIONS.md.
// ============================================================================
import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { callApi, CallStateInfo } from "../api/call";
import {
  ACTION_ACCEPT,
  ACTION_DECLINE,
  ACTION_OPEN,
  INCOMING_CALL_CHANNEL,
  PENDING_CALL_ACTION_KEY,
  PendingCallAction,
  IncomingCallSignal,
  decideCallTap,
  evaluateRing,
  notificationIdForCall,
  parseCallSignal,
  parsePending,
  ringLifetimeMs,
  serializePending,
  shouldRaiseNotification,
} from "./callNotificationLogic";

export const CALL_STATUS_CHANNEL = "call_status_v1";

let notifee: any = null;
let nf: any = {};
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const mod = require("@notifee/react-native");
  notifee = mod.default ?? mod;
  nf = {
    AndroidImportance: mod.AndroidImportance,
    AndroidCategory: mod.AndroidCategory,
    AndroidVisibility: mod.AndroidVisibility,
    EventType: mod.EventType,
  };
} catch {
  notifee = null;
}

export const getCallNotifee = () => notifee;

// ---- small helpers -----------------------------------------------------------

const errStatus = (e: any): number | undefined => e?.response?.status;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Duplicate pushes (FCM redelivery, retries) for the same call are ignored for
// the length of a ring window. The notification id is per call as well, so even
// a duplicate that gets through replaces the existing notification.
const recentRings = new Map<string, number>();
const seenRecently = (callId: string) => {
  const now = Date.now();
  for (const [k, t] of recentRings) if (now - t > 60_000) recentRings.delete(k);
  if (recentRings.has(callId)) return true;
  recentRings.set(callId, now);
  return false;
};

// ---- channels ------------------------------------------------------------------

export const ensureCallChannels = async () => ensureChannels();
const ensureChannels = async () => {
  if (!notifee || Platform.OS !== "android") return;
  await notifee.createChannel({
    id: INCOMING_CALL_CHANNEL,
    name: "Incoming calls / آنے والی کالیں",
    importance: nf.AndroidImportance?.HIGH ?? 4,
    // Your branded assets/sounds/ringtone.mp3, copied into the Android app by the expo-notifications
    // plugin ("sounds" in app.json). Combined with loopSound it rings like a phone call.
    sound: "ringtone",
    vibration: true,
    vibrationPattern: [0, 700, 400, 700], // buzz, pause, buzz - repeats while the call rings
    lights: true,
    visibility: nf.AndroidVisibility?.PUBLIC ?? 1,
    bypassDnd: true,
  });
  await notifee.createChannel({
    id: CALL_STATUS_CHANNEL,
    name: "Call status / کال کی صورتحال",
    importance: nf.AndroidImportance?.LOW ?? 2,
    vibration: false,
  });
};

// ---- notifications --------------------------------------------------------------

export async function cancelCallNotification(callId: string) {
  if (!notifee || !callId) return;
  try {
    await notifee.cancelNotification(notificationIdForCall(callId));
  } catch {
    /* already gone */
  }
}

/**
 * Removes the ringing notification(s) for a request when the call was answered / declined from
 * the in-app IncomingCallOverlay (which only knows the requestId, not the callId). Without this,
 * the looping Notifee ring could keep sounding after Accept.
 */
export async function cancelCallNotificationsForRequest(requestId: string) {
  if (!notifee || !requestId || Platform.OS !== "android") return;
  try {
    const shown: any[] = await notifee.getDisplayedNotifications();
    for (const n of shown || []) {
      const data = n?.notification?.data;
      if (
        data?.type === "INCOMING_CALL" &&
        String(data.requestId) === String(requestId)
      ) {
        await notifee.cancelNotification(n.id ?? n.notification?.id);
      }
    }
  } catch {
    /* nothing to cancel */
  }
}

async function showRingNotification(
  sig: IncomingCallSignal,
  lifetimeMs: number,
) {
  if (!notifee || Platform.OS !== "android") return;
  await ensureChannels();
  const who = sig.callerName || "Incoming call";
  await notifee.displayNotification({
    id: notificationIdForCall(sig.callId),
    title: sig.callerName ? `${who} is calling…` : "Incoming call",
    body: "Incoming voice call · آنے والی کال",
    data: {
      type: "INCOMING_CALL",
      callId: sig.callId,
      requestId: sig.requestId,
      callerId: sig.callerId,
      callerName: sig.callerName,
      expiresAt: sig.expiresAt ? new Date(sig.expiresAt).toISOString() : "",
    },
    android: {
      channelId: INCOMING_CALL_CHANNEL,
      category: nf.AndroidCategory?.CALL,
      importance: nf.AndroidImportance?.HIGH,
      visibility: nf.AndroidVisibility?.PUBLIC,
      smallIcon: "ic_launcher",
      ongoing: true,
      autoCancel: false,
      loopSound: true, // keep ringing for as long as the notification is up
      onlyAlertOnce: false,
      // The ring disappears on its own when the window ends, even offline.
      timeoutAfter: Math.max(1_000, lifetimeMs),
      pressAction: { id: ACTION_OPEN, launchActivity: "default" },
      // Shown over the lock screen only where Android allows it: needs
      // USE_FULL_SCREEN_INTENT (declared in app.json) and, on Android 14+,
      // that the app is categorised as a calling app / the user allowed it.
      // Otherwise Android silently downgrades this to a heads-up notification.
      fullScreenAction: { id: ACTION_OPEN, launchActivity: "default" },
      actions: [
        { title: "Decline", pressAction: { id: ACTION_DECLINE } },
        {
          title: "Accept",
          pressAction: { id: ACTION_ACCEPT, launchActivity: "default" },
        },
      ],
    },
  });
}

// Replaces the ringing notification right after Accept so nothing keeps ringing
// while the app boots; the host removes it once the call screen is up.
async function showConnectingNotification(sig: {
  callId: string;
  callerName: string;
}) {
  if (!notifee || Platform.OS !== "android") return;
  try {
    await ensureChannels();
    await notifee.displayNotification({
      id: notificationIdForCall(sig.callId),
      title: "Connecting…",
      body: sig.callerName || "Call",
      android: {
        channelId: CALL_STATUS_CHANNEL,
        category: nf.AndroidCategory?.CALL,
        smallIcon: "ic_launcher",
        ongoing: false,
        autoCancel: true,
        timeoutAfter: 30_000,
        pressAction: { id: ACTION_OPEN, launchActivity: "default" },
      },
    });
  } catch {
    /* cosmetic only */
  }
}

// ---- pending notification action (survives process death) ----------------------

export async function storePendingCallAction(p: PendingCallAction) {
  try {
    await AsyncStorage.setItem(PENDING_CALL_ACTION_KEY, serializePending(p));
  } catch {
    /* storage failure => the user can still tap the missed/open path */
  }
}

export async function peekPendingCallAction(): Promise<PendingCallAction | null> {
  try {
    return parsePending(await AsyncStorage.getItem(PENDING_CALL_ACTION_KEY));
  } catch {
    return null;
  }
}

export async function clearPendingCallAction() {
  try {
    await AsyncStorage.removeItem(PENDING_CALL_ACTION_KEY);
  } catch {
    /* ignore */
  }
}

const pendingFrom = (
  sig: IncomingCallSignal,
  action: PendingCallAction["action"],
): PendingCallAction => ({
  action,
  callId: sig.callId,
  requestId: sig.requestId,
  callerId: sig.callerId,
  callerName: sig.callerName,
  expiresAt: sig.expiresAt,
  createdAt: Date.now(),
});

// ---- server calls ---------------------------------------------------------------

export async function fetchCallState(
  callId: string,
): Promise<CallStateInfo | null> {
  try {
    const res = await callApi.getState(callId);
    return res.data?.call ?? null;
  } catch (e) {
    // 404 = the server says this call is not ours / doesn't exist => treat as dead.
    if (errStatus(e) === 404)
      return {
        callId,
        requestId: "",
        callerId: "",
        calleeId: "",
        callerName: "",
        status: "missed",
        ringing: false,
        expiresAt: null,
        remainingMs: 0,
      };
    return null; // unreachable/unauthenticated: caller falls back to the payload's expiry
  }
}

// Decline from the notification: retried on network/5xx, abandoned on any 4xx.
export async function declineViaApi(callId: string): Promise<boolean> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await callApi.decline(callId);
      return true;
    } catch (e) {
      const status = errStatus(e);
      if (status && status < 500 && status !== 408 && status !== 429)
        return true; // nothing more to try
      await sleep(700 * (attempt + 1));
    }
  }
  return false;
}

// ---- FCM data message ------------------------------------------------------------

// Foreground consumers (the host) subscribe to know "a call push arrived while
// the app is open" — the socket overlay rings; this only nudges a reconnect.
const incomingListeners = new Set<(sig: IncomingCallSignal) => void>();
export const subscribeForegroundIncoming = (
  cb: (sig: IncomingCallSignal) => void,
) => {
  incomingListeners.add(cb);
  return () => {
    incomingListeners.delete(cb);
  };
};

/**
 * Returns true when `data` was a call message (handled or deliberately ignored).
 * `background: true` is passed by FCM's background/quit handler. In that case the app is by
 * definition NOT in the foreground, so we never consult AppState (it can wrongly report
 * "active" inside the headless task and that used to swallow the ring).
 */
export async function handleCallDataMessage(
  data: Record<string, any> | undefined,
  opts: { background?: boolean } = {},
): Promise<boolean> {
  const sig = parseCallSignal(data);
  if (!sig) {
    if (data?.type)
      console.log(
        "[callPush] ignored message, bad/unknown payload:",
        data.type,
      );
    return false;
  }
  console.log(
    "[callPush] message",
    sig.kind,
    "background=",
    !!opts.background,
    "appState=",
    AppState.currentState,
  );

  if (sig.kind === "CALL_CANCELLED") {
    await cancelCallNotification(sig.callId);
    return true;
  }
  if (sig.kind !== "INCOMING_CALL") return true; // MISSED_CALL / CALL_DECLINED are system notifications

  if (!opts.background && !shouldRaiseNotification(AppState.currentState)) {
    // App is open: the live socket ring (overlay / CallKeep) is the UI.
    incomingListeners.forEach((cb) => cb(sig));
    // The in-app ring owns this call: confirm so the server does not add a notification.
    callApi.ringAck(sig.callId, 4000, "displayed").catch(() => {});
    return true;
  }
  if (seenRecently(sig.callId)) return true;

  // Cheap local check only: don't ring a call that is clearly already over.
  const now = Date.now();
  if (
    evaluateRing({ server: null, expiresAt: sig.expiresAt, now }).ok === false
  ) {
    console.log("[callPush] call already expired, not ringing");
    return true;
  }

  // RING FIRST. The old code waited for a network request (up to 15 s) before showing anything,
  // which in a freshly-started headless task could be slow, unauthenticated or time out, so the
  // ring never appeared. Now the ring shows immediately and the server check only cancels it.
  try {
    await showRingNotification(
      sig,
      ringLifetimeMs({ expiresAt: sig.expiresAt, now }),
    );
    console.log("[callPush] ring notification displayed", sig.callId);
    // Confirm to the server: no visible fallback notification is needed for this call. Android only
    // (iOS draws no Notifee ring), and awaited so the headless task is not torn down mid-request.
    if (Platform.OS === "android")
      await callApi.ringAck(sig.callId, 4000, "displayed").catch(() => {});
  } catch (err) {
    console.warn("[callPush] FAILED to display ring notification", err);
    callApi.ringAck(sig.callId, 4000, "error").catch(() => {});
    return true;
  }

  // Backend-authoritative check AFTER ringing (not awaited by the push handler's critical path).
  try {
    const server = await Promise.race([
      fetchCallState(sig.callId),
      new Promise<null>((r) => setTimeout(() => r(null), 6_000)),
    ]);
    const verdict = evaluateRing({
      server,
      expiresAt: sig.expiresAt,
      now: Date.now(),
    });
    if (!verdict.ok) {
      console.log(
        "[callPush] server says call is not ringing:",
        verdict.reason,
      );
      await cancelCallNotification(sig.callId);
    }
  } catch {
    /* keep ringing; the notification times out by itself */
  }
  return true;
}

// ---- Notifee events (action buttons / taps) -------------------------------------

/** Returns true when the event belonged to a call notification. */
export async function handleCallNotifeeEvent(event: {
  type: number;
  detail: any;
}): Promise<boolean> {
  const { type, detail } = event;
  const sig = parseCallSignal(detail?.notification?.data);
  if (!sig || sig.kind !== "INCOMING_CALL") return false;

  const ET = nf.EventType ?? { ACTION_PRESS: 2, PRESS: 1 };
  const isAction = type === ET.ACTION_PRESS;
  const isPress = type === ET.PRESS;
  if (!isAction && !isPress) return true;

  const actionId: string = isPress
    ? ACTION_OPEN
    : String(detail?.pressAction?.id ?? "");

  if (actionId === ACTION_DECLINE) {
    await cancelCallNotification(sig.callId);
    await declineViaApi(sig.callId);
    return true;
  }
  if (actionId === ACTION_ACCEPT) {
    await storePendingCallAction(pendingFrom(sig, "accept"));
    await showConnectingNotification(sig);
    return true; // the action has launchActivity: the app comes forward and the host takes over
  }
  if (actionId === ACTION_OPEN) {
    await storePendingCallAction(pendingFrom(sig, "open"));
    return true;
  }
  return true;
}

// ---- notification taps that need the app (queued until auth/navigator ready) ----

export type CallTap = ReturnType<typeof decideCallTap>;
let tapQueue: CallTap[] = [];
const tapListeners = new Set<() => void>();
const tapSeen = new Map<string, number>();

/**
 * Producer for taps on call-related notifications that arrive through
 * expo-notifications (MISSED_CALL system notifications, iOS alert pushes).
 * Returns true when `raw` is a call notification (so the caller stops handling it).
 */
export function enqueueCallTap(raw: any): boolean {
  const decision = decideCallTap(raw);
  if (decision.type === "ignore") return !!parseCallSignal(raw); // CANCELLED/DECLINED: swallow, nothing to open
  const key =
    decision.type === "missed"
      ? `m:${decision.route.params.callId || decision.route.params.callerId}`
      : `i:${decision.signal.callId}`;
  const now = Date.now();
  const last = tapSeen.get(key);
  if (last !== undefined && now - last < 8_000) return true; // listener + cold-start both fire
  tapSeen.set(key, now);
  tapQueue.push(decision);
  tapListeners.forEach((l) => l());
  return true;
}
export const takeNextCallTap = (): CallTap | undefined => tapQueue.shift();
export const subscribeCallTaps = (l: () => void) => {
  tapListeners.add(l);
  return () => {
    tapListeners.delete(l);
  };
};
export const hasPendingCallTaps = () => tapQueue.length > 0;
