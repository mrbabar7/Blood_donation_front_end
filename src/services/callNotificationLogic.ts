// Pure decision logic for call notifications — NO React Native / Notifee /
// Firebase imports, so it runs under `node --test` (see tests/callNotificationLogic.test.ts)
// and is shared by the headless background handler and the foreground host.
//
// Principle: a push payload is only a SIGNAL. Nothing here decides that a call
// is live; the backend (GET /calls/:id/state, POST /calls/:id/accept|decline)
// does. This module parses signals, applies cheap local sanity checks, and
// decides where a tap may navigate (never the active call screen for a missed
// call).

// v2: Android notification channels are immutable once created, so giving the call channel the real
// ringtone + ring-style vibration required a new id. (Old "incoming_calls" is simply left unused.)
export const INCOMING_CALL_CHANNEL = "incoming_calls_v2";
export const PENDING_CALL_ACTION_KEY = "pending_call_action_v1";

// Notifee action ids.
export const ACTION_ACCEPT = "CALL_ACCEPT";
export const ACTION_DECLINE = "CALL_DECLINE";
export const ACTION_OPEN = "CALL_OPEN";

// Server ring window is 45 s; a pending action older than this can't be acted
// on locally (the server still has the final say).
export const RING_WINDOW_MS = 45_000;
// Local clocks drift; the server decides, this only avoids obviously dead rings
// when the server can't be reached.
export const CLOCK_SKEW_TOLERANCE_MS = 5_000;
// Don't raise a ring that would last less than this.
export const MIN_VISIBLE_RING_MS = 2_000;

export type IncomingCallSignal = {
  kind: "INCOMING_CALL";
  callId: string;
  requestId: string;
  callerId: string;
  callerName: string;
  expiresAt: number | null; // epoch ms
};
export type CallCancelledSignal = { kind: "CALL_CANCELLED"; callId: string; requestId: string };
export type MissedCallSignal = {
  kind: "MISSED_CALL";
  callerId: string;
  callerName: string;
  timestamp: string;
  callId: string;
  requestId: string;
};
export type CallDeclinedSignal = { kind: "CALL_DECLINED"; callId: string; requestId: string };
export type CallSignal = IncomingCallSignal | CallCancelledSignal | MissedCallSignal | CallDeclinedSignal;

const s = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));
const OBJECT_ID = /^[a-f0-9]{24}$/i;
const isId = (v: string) => OBJECT_ID.test(v);

const parseTime = (v: unknown): number | null => {
  const t = Date.parse(s(v));
  return Number.isFinite(t) ? t : null;
};

/** Validates raw push / notification `data`. null = not a call signal (or malformed). */
export function parseCallSignal(raw: any): CallSignal | null {
  if (!raw || typeof raw !== "object") return null;
  const type = s(raw.type);
  const callId = s(raw.callId);
  const requestId = s(raw.requestId);

  if (type === "INCOMING_CALL") {
    const callerId = s(raw.callerId);
    if (!isId(callId) || !requestId || !isId(callerId)) return null;
    return { kind: type, callId, requestId, callerId, callerName: s(raw.callerName), expiresAt: parseTime(raw.expiresAt) };
  }
  if (type === "CALL_CANCELLED") {
    if (!isId(callId)) return null;
    return { kind: type, callId, requestId };
  }
  if (type === "CALL_DECLINED") {
    if (!isId(callId)) return null;
    return { kind: type, callId, requestId };
  }
  if (type === "MISSED_CALL") {
    const callerId = s(raw.callerId);
    if (!isId(callerId)) return null;
    return {
      kind: type,
      callerId,
      callerName: s(raw.callerName),
      timestamp: s(raw.timestamp),
      callId: isId(callId) ? callId : "",
      requestId,
    };
  }
  return null;
}

/** One notification per call: a duplicate push replaces instead of stacking. */
export const notificationIdForCall = (callId: string) => `call_${callId}`;

/** Local-only expiry check (fallback when the server can't be asked). */
export function isLocallyExpired(expiresAt: number | null, now: number): boolean {
  if (expiresAt == null) return false; // unknown => let the server decide
  return now >= expiresAt + CLOCK_SKEW_TOLERANCE_MS;
}

/** How long a displayed ring may live. Prefer the SERVER's remainingMs (clock independent). */
export function ringLifetimeMs(args: { serverRemainingMs?: number | null; expiresAt: number | null; now: number }): number {
  if (typeof args.serverRemainingMs === "number") return Math.max(0, Math.min(args.serverRemainingMs, RING_WINDOW_MS));
  if (args.expiresAt != null) return Math.max(0, Math.min(args.expiresAt - args.now, RING_WINDOW_MS));
  return RING_WINDOW_MS;
}

export type StateCheck =
  | { ok: true; remainingMs: number | null; source: "server" | "local" }
  | { ok: false; reason: "not_ringing" | "expired" | "too_late" };

/**
 * Should a ring be raised? `server` is the result of GET /calls/:id/state, or
 * null when it couldn't be fetched (offline / auth) — then only the payload's
 * expiry can be used, fail-open so a genuine call is never swallowed.
 */
export function evaluateRing(args: {
  server: { ringing: boolean; remainingMs: number } | null;
  expiresAt: number | null;
  now: number;
}): StateCheck {
  if (args.server) {
    if (!args.server.ringing) return { ok: false, reason: "not_ringing" };
    if (args.server.remainingMs < MIN_VISIBLE_RING_MS) return { ok: false, reason: "too_late" };
    return { ok: true, remainingMs: args.server.remainingMs, source: "server" };
  }
  if (isLocallyExpired(args.expiresAt, args.now)) return { ok: false, reason: "expired" };
  if (args.expiresAt != null && args.expiresAt - args.now < MIN_VISIBLE_RING_MS - CLOCK_SKEW_TOLERANCE_MS) {
    return { ok: false, reason: "too_late" };
  }
  return { ok: true, remainingMs: null, source: "local" };
}

// ---- pending notification action (survives the process being killed) ---------

export type PendingCallAction = {
  action: "accept" | "open";
  callId: string;
  requestId: string;
  callerId: string;
  callerName: string;
  expiresAt: number | null;
  createdAt: number;
};

export const serializePending = (p: PendingCallAction) => JSON.stringify(p);

export function parsePending(raw: string | null | undefined): PendingCallAction | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    if ((p.action !== "accept" && p.action !== "open") || !isId(s(p.callId)) || !isId(s(p.callerId))) return null;
    return {
      action: p.action,
      callId: s(p.callId),
      requestId: s(p.requestId),
      callerId: s(p.callerId),
      callerName: s(p.callerName),
      expiresAt: typeof p.expiresAt === "number" ? p.expiresAt : null,
      createdAt: typeof p.createdAt === "number" ? p.createdAt : 0,
    };
  } catch {
    return null;
  }
}

/** A pending action this old is dropped without even asking the server. */
export const PENDING_MAX_AGE_MS = 2 * 60_000;
export const isPendingStale = (p: PendingCallAction, now: number) => now - p.createdAt > PENDING_MAX_AGE_MS;

// ---- tap routing ---------------------------------------------------------------

export type MissedCallRoute = { pathname: "/call-history"; params: Record<string, string> };

/**
 * Where tapping a MISSED_CALL notification goes: Call History with the missed
 * context (so the screen can show "Missed call from X" + Call back).
 * Structurally cannot return a /call/... route.
 */
export function missedCallRoute(sig: MissedCallSignal): MissedCallRoute {
  return {
    pathname: "/call-history",
    params: {
      missed: "1",
      callerId: sig.callerId,
      callerName: sig.callerName,
      ...(sig.requestId ? { requestId: sig.requestId } : {}),
      ...(sig.callId ? { callId: sig.callId } : {}),
      ...(sig.timestamp ? { ts: sig.timestamp } : {}),
    },
  };
}

export type TapDecision =
  | { type: "missed"; route: MissedCallRoute }
  | { type: "incoming"; signal: IncomingCallSignal } // revalidate with the server, then ring in-app
  | { type: "ignore" };

/** Decision for a tapped notification's data. */
export function decideCallTap(data: any): TapDecision {
  const sig = parseCallSignal(data);
  if (!sig) return { type: "ignore" };
  if (sig.kind === "MISSED_CALL") return { type: "missed", route: missedCallRoute(sig) };
  if (sig.kind === "INCOMING_CALL") return { type: "incoming", signal: sig };
  return { type: "ignore" };
}

export type MissedBanner = { callerId: string; callerName: string; requestId: string; callId: string; ts: string };

/** Reads the missed-call context off the Call History route params. */
export function parseMissedParams(params: Record<string, any> | null | undefined): MissedBanner | null {
  if (!params || s(params.missed) !== "1") return null;
  const callerId = s(Array.isArray(params.callerId) ? params.callerId[0] : params.callerId);
  if (!isId(callerId)) return null;
  const pick = (k: string) => s(Array.isArray(params[k]) ? params[k][0] : params[k]);
  return { callerId, callerName: pick("callerName"), requestId: pick("requestId"), callId: pick("callId"), ts: pick("ts") };
}

/**
 * In the foreground the socket overlay owns the ring; a push must not also
 * raise a notification (double ring). Background / inactive => notification.
 */
export const shouldRaiseNotification = (appState: string) => appState !== "active";

/** Server error code -> what the user is told when a late action fails. */
export function lateActionMessageKey(code: string | undefined): "callEndedBody" | "callMissedBody" | "callUnavailableBody" {
  if (code === "CALL_EXPIRED") return "callMissedBody";
  if (code === "CALL_NOT_RINGING") return "callEndedBody";
  return "callUnavailableBody";
}
