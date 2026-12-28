// Pure helpers for the Help Center "Call support" sheet (kept free of React / native modules so they can be tested).
// The signalling itself is the backend's existing in-app support-call protocol (services/supportCallService.js):
//   request -> accepted -> app sends offer -> agent answers -> ICE both ways -> end.

import type { TranslationKey } from "../i18n/translations";

export type RequestAck = { ok: boolean; callId?: string; reason?: string; message?: string; alreadyRinging?: boolean; ringSeconds?: number };

/** How a call finished, or why it never started. */
export type CallEnd = {
  kind: "ended" | "noAgent" | "noAnswer" | "dropped" | "failed" | "mic";
  title: TranslationKey;
  body: TranslationKey;
};

const NO_AGENT: CallEnd = { kind: "noAgent", title: "spUnavailable", body: "supportCallNoAgents" };
const NOT_STARTED: CallEnd = { kind: "failed", title: "supportCallError", body: "spTryAgain" };
export const MIC_DENIED: CallEnd = { kind: "mic", title: "micPermissionTitle", body: "micPermissionBody" };

/** Why the server refused to ring the support team. */
export function refusalInfo(reason?: string): CallEnd {
  switch (reason) {
    case "no_agents": return NO_AGENT;
    case "disabled": return { kind: "noAgent", title: "spOff", body: "supportCallDisabled" };
    case "not_signed_in": return { ...NOT_STARTED, body: "supportCallSignIn" };
    default: return NOT_STARTED;
  }
}

/** Why a call that was ringing or live ended. */
export function endedInfo(reason?: string, wasConnected = false): CallEnd {
  switch (reason) {
    case "no_answer": return { kind: "noAnswer", title: "spNoAnswer", body: "supportCallNoAnswer" };
    case "no_agents": return NO_AGENT;
    case "agent_disconnected": return { kind: "dropped", title: "spDropped", body: "supportCallAgentLeft" };
    case "failed": return { kind: "dropped", title: "spDropped", body: "supportCallFailed" };
    case "superseded": return NOT_STARTED;
    default: return wasConnected ? { kind: "ended", title: "callEndedStatus", body: "spSpoke" } : { kind: "dropped", title: "spDropped", body: "spTryLater" };
  }
}

const NEEDS_CHAT: TranslationKey[] = ["supportCallNoAgents", "supportCallDisabled", "supportCallNoAnswer"];
/** The explanation, without sending anyone to Help Chat while Admin has it turned off. */
export const endBody = (end: CallEnd, chat: boolean): TranslationKey => (!chat && NEEDS_CHAT.includes(end.body) ? "spTryLater" : end.body);

export type CallAction = "start" | "chat" | "again" | "settings" | "done" | "close";
/** The main button and the one under it. A new call is offered only while an agent is free. */
export function actionsFor(kind: CallEnd["kind"] | "before", { chat, canCall }: { chat: boolean; canCall: boolean }): CallAction[] {
  const wanted: (CallAction | false)[] =
    kind === "before" ? ["start", chat && "chat"]
      : kind === "ended" ? ["done", chat && "chat"]
        : kind === "mic" ? ["settings", chat && "chat"]
          : kind === "noAgent" ? [chat && "chat", "close"]
            : [chat && "chat", canCall && "again", "close"];
  return wanted.filter((a): a is CallAction => !!a).slice(0, 2);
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

/** How long to wait for the audio after an agent answers. */
export const CONNECT_MS = 30000;

export const formatTimer = (totalSeconds: number) => {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
