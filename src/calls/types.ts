// A voice call as the app sees it. The backend decides everything about it (services/callLifecycleService.js
// there); this is only what the call screen shows.

export type CallPerson = { id: string; name: string; photo: string };

/** calling: not ringing yet · ringing: the other phone rings · connecting: answered, no sound yet */
export type CallPhase = "calling" | "ringing" | "connecting" | "active" | "reconnecting" | "ended";

/**
 * Why a call is over, or did not start.
 * From the server: expired, caller_cancelled, caller_lost, superseded, declined, busy, ended, not_connected,
 * connection_lost. From this phone: microphone, offline, elsewhere, and the server's refusals.
 */
export type CallEndReason =
  | "ended" | "cancelled" | "declined" | "no_answer" | "busy" | "in_call" | "over" | "elsewhere"
  | "not_connected" | "connection_lost" | "microphone" | "offline" | "not_allowed" | "account_deleted"
  | "too_many" | "failed" | "no_agents" | "support_off";

export type CurrentCall = {
  kind: "personal" | "support";
  /** The server's id, once it knows of the call. */
  id: string | null;
  requestId: string;
  role: "caller" | "callee";
  peer: CallPerson;
  phase: CallPhase;
  /** Clock time at which the two could hear each other, or 0. */
  connectedAt: number;
  /** Length of the talk, once it is over. */
  seconds: number;
  muted: boolean;
  speaker: boolean;
  peerMuted: boolean;
  /** Connected, but no sound arrives. */
  silent: boolean;
  /** The person went back into the app; a bar leads here again. */
  minimized: boolean;
  /** Support calls: Help Chat is open, so it can be offered instead. */
  chat: boolean;
  end: CallEndReason | null;
};

/** One person's view of a call (REST, call:incoming, call:state, call:join). */
export type CallView = {
  callId: string;
  requestId: string;
  role: "caller" | "callee";
  peer: { id: string; name?: string; photo?: string };
  status: "ringing" | "accepted" | "completed" | "missed" | "rejected" | "busy" | "failed";
  endReason?: string | null;
  ringing: boolean;
  /** The other phone has said that it rings. */
  ringingAt?: number | null;
  remainingMs: number;
  connectedMs?: number | null;
  durationSeconds?: number;
  /** This device started or answered it. */
  mine?: boolean;
};

export type MissedDigest = { total: number; at: number };

const END: Record<string, CallEndReason> = {
  expired: "no_answer", caller_cancelled: "cancelled", caller_lost: "cancelled", superseded: "ended",
  declined: "declined", busy: "busy", ended: "ended", not_connected: "not_connected", connection_lost: "connection_lost",
};
/** The end of a call in the words of this screen. */
export function endOf(call: Pick<CallView, "endReason" | "status" | "role">): CallEndReason {
  const reason = END[String(call.endReason ?? "")] ?? (call.status === "busy" ? "busy" : call.status === "rejected" ? "declined" : call.status === "missed" ? "no_answer" : "ended");
  // "No answer" is what the caller sees. The other phone was only too late.
  return reason === "no_answer" && call.role === "callee" ? "over" : reason;
}

const REFUSED: Record<string, CallEndReason> = {
  BUSY: "busy", IN_CALL: "in_call", ACCOUNT_DELETED: "account_deleted", RATE_LIMITED: "too_many",
  BLOCKED: "not_allowed", NOT_AVAILABLE: "not_allowed", NOT_ALLOWED: "not_allowed",
  CALL_OVER: "over", CALL_NOT_FOUND: "over", ANSWERED_ELSEWHERE: "elsewhere", OTHER_DEVICE: "elsewhere",
};
/** Why the server refused. */
export const refusalOf = (code?: string): CallEndReason => REFUSED[String(code ?? "")] ?? "failed";

/** Why support did not answer or the call with it ended. */
export function supportEndOf(reason: string | undefined, talked: boolean): CallEndReason {
  switch (reason) {
    case "no_agents": return "no_agents";
    case "disabled": return "support_off";
    case "in_call": return "in_call";
    case "no_answer": return "no_answer";
    case "caller_cancelled": return "cancelled";
    case "agent_disconnected":
    case "caller_disconnected": return "connection_lost";
    case "failed": return talked ? "connection_lost" : "not_connected";
    default: return talked ? "ended" : "failed";
  }
}

/** Nothing to explain: the screen closes by itself. */
export const closesItself = (end: CallEndReason) => ["ended", "cancelled", "over", "elsewhere"].includes(end);
/** Trying again can help. */
export const canCallAgain = (end: CallEndReason) => ["no_answer", "busy", "declined", "not_connected", "connection_lost", "offline", "failed", "ended"].includes(end);

/** 0:07, 12:45, 1:02:03 */
export function callClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}
