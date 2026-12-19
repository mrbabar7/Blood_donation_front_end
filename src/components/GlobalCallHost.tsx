import { useEffect, useRef } from "react";
import { useRouter, usePathname, useRootNavigationState } from "expo-router";
import { useCallHost } from "../context/SocketContext";

// ============================================================================
// Centralized call navigation (root layout).
//
// Mounted exactly once in app/_layout.tsx, inside SocketProvider. It owns one
// rule: whenever this device is in a call, the full-screen
// /call/[requestId] route must be the screen the user is looking at — no
// matter whether they were on the Chat screen, the Home / Profile / any other
// tab, or a deeply nested stack screen when the call was accepted.
//
// Triggers (all recorded in SocketContext as `activeCall`, never navigated
// inline by the trigger itself):
//   • callee taps Accept on IncomingCallOverlay        (call:invite → accept)
//   • callee answers the native CallKit/ConnectionService UI
//   • a call push notification is tapped
//   • caller's call screen is open and the callee picks up (call:accept)
//
// Behaviour:
//   1. activeCall set + call screen not showing  → navigate to it.
//      `router.navigate` pushes if the route isn't in the stack yet, or pops
//      back to it if it's already there but something got stacked on top —
//      so it never creates a second call screen (and a second mic/peer
//      connection) for the same call.
//   2. The navigation is verified and retried on a watchdog. If a call that
//      never managed to appear can't be surfaced after MAX_ATTEMPTS, it is
//      abandoned cleanly (other side told, device released from "busy")
//      rather than left running invisibly with no hang-up control.
//   3. The call screen clears the record itself the moment it is about to be
//      removed (see beforeRemove in app/call/[requestId].tsx), so a normal
//      hang-up / remote hang-up / back gesture is never "fixed" by this host.
// ============================================================================

const CALL_ROUTE_PREFIX = "/call/";
const MAX_ATTEMPTS = 5;
const WATCHDOG_MS = 1200;
// Tiny grace period when the call screen *was* showing and something else
// took over: lets a legitimate exit (which clears activeCall) win the race.
const REASSERT_DELAY_MS = 250;

export default function GlobalCallHost() {
  const router = useRouter();
  const pathname = usePathname();
  const navState = useRootNavigationState();
  const navReady = !!navState?.key;
  const { activeCall, callFocusTick, abandonCall } = useCallHost();

  const attemptsRef = useRef(0);
  const attemptsForRef = useRef<string | null>(null);
  // Timers below fire later than the render that scheduled them — read the
  // freshest pathname through a ref instead of the stale closure value.
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  useEffect(() => {
    if (!activeCall) {
      attemptsRef.current = 0;
      attemptsForRef.current = null;
      return;
    }
    if (attemptsForRef.current !== activeCall.requestId) {
      attemptsForRef.current = activeCall.requestId;
      attemptsRef.current = 0;
    }
    // Navigator not mounted yet (e.g. cold start straight from a native
    // answer) — this effect re-runs as soon as it is.
    if (!navReady) return;
    // Already where it should be.
    if (pathname.startsWith(CALL_ROUTE_PREFIX)) {
      attemptsRef.current = 0;
      return;
    }

    let stopped = false;

    const surfaceCallScreen = () => {
      if (stopped) return;
      if (pathnameRef.current.startsWith(CALL_ROUTE_PREFIX)) return;

      if (attemptsRef.current >= MAX_ATTEMPTS) {
        // A call that was accepted but whose screen never appeared can't be
        // used — end it properly. A call whose screen already existed is left
        // alone (the audio session is live and the user may still recover it).
        if (!activeCall.mounted) abandonCall();
        return;
      }
      attemptsRef.current += 1;

      try {
        router.navigate({
          pathname: "/call/[requestId]",
          params: {
            requestId: activeCall.requestId,
            toUserId: activeCall.peerId,
            ...(activeCall.peerName ? { toUserName: activeCall.peerName } : {}),
            ...(activeCall.isCaller ? { isCaller: "1" } : {}),
          },
        } as any);
      } catch (err) {
        console.warn("[call] GlobalCallHost failed to navigate to the call screen:", err);
      }
    };

    const first = setTimeout(surfaceCallScreen, activeCall.mounted ? REASSERT_DELAY_MS : 0);
    const watchdog = setInterval(surfaceCallScreen, WATCHDOG_MS);

    return () => {
      stopped = true;
      clearTimeout(first);
      clearInterval(watchdog);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCall, navReady, pathname, callFocusTick]);

  return null;
}
