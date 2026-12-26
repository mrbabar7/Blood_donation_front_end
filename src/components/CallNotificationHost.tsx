import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useRouter, useRootNavigationState } from "expo-router";
import { useAuth } from "../context/AuthContext";
import { useAlert } from "../context/AlertContext";
import { useLanguage } from "../context/LanguageContext";
import { useSocket, useCallNotificationBridge } from "../context/SocketContext";
import { callApi } from "../api/call";
import { ensurePermission } from "../services/permissionService";
import {
  cancelCallNotification,
  clearPendingCallAction,
  declineViaApi,
  fetchCallState,
  getCallNotifee,
  handleCallNotifeeEvent,
  hasPendingCallTaps,
  peekPendingCallAction,
  subscribeCallTaps,
  subscribeForegroundIncoming,
  takeNextCallTap,
} from "../services/callPush";
import { handleChatNotifeeEvent, handleChatNotificationTap } from "../services/chatPush";
import {
  ACTION_ACCEPT,
  ACTION_DECLINE,
  evaluateRing,
  isLocallyExpired,
  isPendingStale,
  lateActionMessageKey,
  missedCallRoute,
  parseCallSignal,
  type PendingCallAction,
} from "../services/callNotificationLogic";

// ============================================================================
// Bridges call NOTIFICATIONS to the existing foreground call experience.
// Mounted once in app/_layout.tsx, inside SocketProvider (next to
// GlobalCallHost). It never renders anything and never replaces the incoming-call
// UI, ringtone, Accept/Decline or WebRTC screen — it only decides WHEN those may
// start, after the backend has confirmed the call is still ringing.
//
// Waits for: restored session (user), mounted navigator, connected socket.
//
//   Accept pressed on a notification  -> mic permission -> POST /calls/:id/accept
//        (server validates ringing + unexpired) -> open the call screen as callee.
//        Expired / cancelled / answered meanwhile -> message, NO call screen.
//   Ring notification tapped          -> GET /calls/:id/state; still ringing ->
//        the normal in-app incoming-call UI; otherwise nothing live is shown.
//   MISSED_CALL notification tapped   -> Call History (missed context + Call
//        back). Never the call screen.
// ============================================================================

const SOCKET_WAIT_MS = 8_000;

const waitForSocket = (socket: any, ms: number) =>
  new Promise<boolean>((resolve) => {
    if (socket?.connected) return resolve(true);
    if (!socket) return resolve(false);
    const timer = setTimeout(() => {
      socket.off("connect", onConnect);
      resolve(false);
    }, ms);
    const onConnect = () => {
      clearTimeout(timer);
      resolve(true);
    };
    socket.once("connect", onConnect);
    if (!socket.active) socket.connect();
  });

export default function CallNotificationHost() {
  const { user } = useAuth();
  const router = useRouter();
  const navState = useRootNavigationState();
  const navReady = !!navState?.key;
  const socket = useSocket();
  const { openCallFromNotification, ingestIncomingCall, activeCall } = useCallNotificationBridge();
  const alert = useAlert();
  const { t } = useLanguage();
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);
  const busyRef = useRef(false);
  // An event that lands while a pass is running must not be lost: re-run after it.
  const rerunRef = useRef(false);
  const activeCallRef = useRef(activeCall);
  activeCallRef.current = activeCall;
  // callId:action pairs already processed in this session (double delivery guard).
  const doneRef = useRef<Set<string>>(new Set());

  // ---- event sources: foreground Notifee events, launch notification, app state ----
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") refresh();
    });
    const unTaps = subscribeCallTaps(refresh);
    // A call push while the app is open: the socket overlay rings. If the socket
    // is down, reconnect — the server replays a still-ringing call on register.
    const unIncoming = subscribeForegroundIncoming(() => {
      if (socket && !socket.connected && !socket.active) socket.connect();
    });

    const notifee = getCallNotifee();
    let unFg: (() => void) | undefined;
    if (notifee) {
      unFg = notifee.onForegroundEvent((event: any) => {
        // Notifee has one foreground listener for the app: chat taps are passed on
        if (handleChatNotifeeEvent(event)) return;
        handleCallNotifeeEvent(event).then((handled) => handled && refresh());
      });
      // Cold start from a notification: Accept / body tap that launched the app.
      notifee
        .getInitialNotification()
        .then((initial: any) => {
          if (handleChatNotificationTap(initial?.notification, "cold-start")) return;
          const sig = parseCallSignal(initial?.notification?.data);
          if (!sig || sig.kind !== "INCOMING_CALL") return;
          const id = String(initial?.pressAction?.id ?? "");
          // Decline never launches the app, so only Accept / open can arrive here.
          if (id === ACTION_DECLINE) return;
          return handleCallNotifeeEvent({
            type: id === ACTION_ACCEPT ? 2 /* ACTION_PRESS */ : 1 /* PRESS */,
            detail: { notification: initial.notification, pressAction: initial.pressAction },
          });
        })
        .then(() => refresh())
        .catch(() => {});
    }
    return () => {
      sub.remove();
      unTaps();
      unIncoming();
      unFg?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket]);

  // ---- helpers ----------------------------------------------------------------
  const showLate = useCallback(
    (code?: string) => {
      const key = lateActionMessageKey(code);
      alert(t("callEndedTitle"), t(key));
    },
    [alert, t],
  );

  const handleAccept = useCallback(
    async (p: PendingCallAction) => {
      // Already on another call here: don't grab the mic twice.
      const cur = activeCallRef.current;
      if (cur && cur.requestId !== p.requestId) {
        await declineViaApi(p.callId);
        await cancelCallNotification(p.callId);
        return;
      }
      // 1. session data: the socket must be up for WebRTC signalling.
      const connected = await waitForSocket(socket, SOCKET_WAIT_MS);
      if (!connected) {
        await declineViaApi(p.callId);
        await cancelCallNotification(p.callId);
        alert(t("callEndedTitle"), t("callConnectFailedBody"));
        return;
      }
      // 2. permission: no mic => we cannot hold the call; decline it cleanly.
      const micOk = await ensurePermission("microphone", {
        title: t("callMicNeededTitle"),
        message: t("callMicNeededBody"),
      });
      if (!micOk) {
        await declineViaApi(p.callId);
        await cancelCallNotification(p.callId);
        return;
      }
      // 3. the server decides whether this call can still be answered.
      try {
        const res = await callApi.accept(p.callId);
        const call = res.data?.call;
        await cancelCallNotification(p.callId);
        openCallFromNotification({
          requestId: call?.requestId || p.requestId,
          peerId: call?.callerId || p.callerId,
          peerName: call?.callerName || p.callerName || undefined,
        });
      } catch (e: any) {
        await cancelCallNotification(p.callId);
        const status = e?.response?.status;
        if (status === 409 || status === 404) showLate(e?.response?.data?.code);
        else alert(t("callEndedTitle"), t("callConnectFailedBody"));
      }
    },
    [alert, openCallFromNotification, showLate, socket, t],
  );

  // A ring notification was tapped (or iOS alert push): re-validate, then use the
  // ordinary in-app incoming-call UI. Nothing is opened for a dead call.
  const handleOpen = useCallback(
    async (p: { callId: string; requestId: string; callerId: string; callerName: string; expiresAt: number | null }) => {
      const server = await fetchCallState(p.callId);
      const verdict = evaluateRing({
        server: server ? { ringing: server.ringing, remainingMs: server.remainingMs } : null,
        expiresAt: p.expiresAt,
        now: Date.now(),
      });
      await cancelCallNotification(p.callId);
      if (verdict.ok) {
        await waitForSocket(socket, SOCKET_WAIT_MS);
        ingestIncomingCall({ requestId: server?.requestId || p.requestId, fromUserId: p.callerId, fromName: p.callerName || undefined });
        return;
      }
      if (server?.status === "missed") {
        router.push(
          missedCallRoute({
            kind: "MISSED_CALL",
            callerId: p.callerId,
            callerName: p.callerName,
            timestamp: new Date().toISOString(),
            callId: p.callId,
            requestId: p.requestId,
          }) as any,
        );
        return;
      }
      showLate(server?.status === "missed" ? "CALL_EXPIRED" : "CALL_NOT_RINGING");
    },
    [ingestIncomingCall, router, showLate, socket],
  );

  // ---- main loop: runs whenever everything needed is ready ----------------------
  useEffect(() => {
    if (!user || !navReady || !socket) return;
    if (busyRef.current) {
      rerunRef.current = true;
      return;
    }
    busyRef.current = true;

    (async () => {
      try {
        // Taps from expo-notifications (MISSED_CALL, iOS alert push).
        while (hasPendingCallTaps()) {
          const tap = takeNextCallTap();
          if (!tap) break;
          if (tap.type === "missed") {
            // Never during a live call: that screen owns the user right now.
            if (!activeCallRef.current) router.push(tap.route as any);
          } else if (tap.type === "incoming") {
            await handleOpen({ ...tap.signal });
          }
        }

        // Accept / tap recorded by the (possibly headless) notification handler.
        const pending = await peekPendingCallAction();
        if (!pending) return;
        const key = `${pending.callId}:${pending.action}`;
        if (doneRef.current.has(key)) {
          await clearPendingCallAction();
          return;
        }
        doneRef.current.add(key);
        await clearPendingCallAction();

        if (isPendingStale(pending, Date.now())) {
          await cancelCallNotification(pending.callId);
          return;
        }
        if (pending.action === "accept") {
          // Obviously dead by the payload's own clock: don't even prompt for the mic.
          if (isLocallyExpired(pending.expiresAt, Date.now())) {
            const server = await fetchCallState(pending.callId);
            if (!server?.ringing) {
              await cancelCallNotification(pending.callId);
              showLate("CALL_EXPIRED");
              return;
            }
          }
          await handleAccept(pending);
        } else {
          await handleOpen(pending);
        }
      } catch (err) {
        console.warn("[call] notification host failed:", err);
      } finally {
        busyRef.current = false;
        if (rerunRef.current) {
          rerunRef.current = false;
          refresh();
        }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, navReady, socket, tick]);

  return null;
}
