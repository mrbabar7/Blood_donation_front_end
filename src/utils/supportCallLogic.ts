// Pure helpers for the Help Center "Call support" sheet (kept free of React / native modules so they can be tested).
// The signalling itself is the backend's existing in-app support-call protocol (services/supportCallService.js):
//   request -> accepted -> app sends offer -> agent answers -> ICE both ways -> end.

import type { TranslationKey } from "../i18n/translations";

export type RequestAck = { ok: boolean; callId?: string; reason?: string; message?: string; alreadyRinging?: boolean; ringSeconds?: number };

export type FailureInfo = { key: TranslationKey | ""; offerChat: boolean; title?: TranslationKey };

/** Why the server refused to ring the support team -> which message to show and whether to suggest chat instead. */
export function refusalInfo(reason?: string): FailureInfo {
  switch (reason) {
    case "no_agents": return { key: "supportCallNoAgents", offerChat: true, title: "spUnavailable" };
    case "disabled": return { key: "supportCallDisabled", offerChat: true };
    case "not_signed_in": return { key: "supportCallSignIn", offerChat: false };
    default: return { key: "supportCallError", offerChat: true };
  }
}

/** Why a call that was ringing or live ended -> message + whether to suggest chat. */
export function endedInfo(reason?: string, wasConnected = false): FailureInfo {
  switch (reason) {
    case "no_answer": return { key: "supportCallNoAnswer", offerChat: true };
    case "no_agents": return { key: "supportCallNoAgents", offerChat: true, title: "spUnavailable" };
    case "agent_disconnected": return { key: "supportCallAgentLeft", offerChat: true };
    case "failed": return { key: "supportCallFailed", offerChat: true };
    case "superseded": return { key: "supportCallError", offerChat: false };
    default: return { key: wasConnected ? "supportCallEnded" : "supportCallError", offerChat: !wasConnected };
  }
}

/**
 * Candidates we generate are held back until the agent has ANSWERED, then flushed in order.
 * The agent's screen only starts accepting ICE once it has switched to "on call"; anything sent before that is
 * silently dropped, which can leave the call connected to silence. Waiting for the answer proves they're ready.
 */
export class OutgoingIceBuffer<T> {
  private open = false;
  private held: T[] = [];
  push(c: T, send: (c: T) => void) { if (this.open) send(c); else this.held.push(c); }
  release(send: (c: T) => void) { this.open = true; this.held.splice(0).forEach(send); }
  reset() { this.open = false; this.held = []; }
  get pending() { return this.held.length; }
}

/** Remote candidates can arrive before the answer has been applied; keep them and apply once it has. */
export class RemoteIceQueue<T> {
  private ready = false;
  private held: T[] = [];
  push(c: T, apply: (c: T) => void) { if (this.ready) apply(c); else this.held.push(c); }
  markReady(apply: (c: T) => void) { this.ready = true; this.held.splice(0).forEach(apply); }
  reset() { this.ready = false; this.held = []; }
}

/** socket.io should carry plain JSON, not native RTC objects. */
export const plainCandidate = (c: any) => ({ candidate: c?.candidate ?? "", sdpMid: c?.sdpMid ?? null, sdpMLineIndex: c?.sdpMLineIndex ?? null });
export const plainSdp = (d: any) => ({ type: d?.type, sdp: d?.sdp });

/** The offer is re-sent (same SDP) if no answer arrives, in case the agent's screen wasn't ready for the first one. */
export const OFFER_RESEND_MS = 2000;
export const MAX_OFFER_SENDS = 4;
export const shouldResendOffer = (sentCount: number, answered: boolean) => !answered && sentCount < MAX_OFFER_SENDS;

export const formatTimer = (totalSeconds: number) => {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
