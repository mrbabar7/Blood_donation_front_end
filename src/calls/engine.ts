// The one voice call engine of the app. Request cards, chats, the Calls list and Help Center place calls
// here, answered calls from the native incoming screen arrive here, and one screen (ui/CallHost) shows
// the current call. The backend decides about every call: whatever happens, its answer wins.
//
// Personal calls: REST for starting and ending (safe to repeat), socket events for changes, and a look
// at the server's state after every reconnection. Support calls: the support team's own socket events.
import type { CallEndReason, CallPerson, CallView, CurrentCall, MissedDigest } from "./types";
import { endOf, refusalOf, supportEndOf } from "./types";
import type { PeerOptions, Signal } from "./peer";

type Socket = {
  connected: boolean;
  on(event: string, handler: (payload: any) => void): unknown;
  off(event: string, handler: (payload: any) => void): unknown;
  emit(event: string, ...args: any[]): unknown;
};
type Answer = { call?: CallView; answered?: boolean };

/** Everything outside this file, so that it can be tested with a real backend and without a phone. */
export type EngineDeps = {
  api: {
    start(body: { requestId: string; toUserId: string; key: string }): Promise<Answer>;
    state(id: string): Promise<Answer>;
    accept(id: string): Promise<Answer>;
    end(id: string): Promise<unknown>;
    connected(id: string): Promise<unknown>;
    missed(): Promise<MissedDigest>;
    missedSeen(before: number): Promise<unknown>;
    /** Never fails: there is a built-in list. */
    iceServers(): Promise<any[]>;
  };
  native: {
    showIncoming(call: { id: string; name: string; photo: string; remainingMs: number }): void;
    endIncoming(id: string, reason: string): void;
    takeAnswered(): string | null;
    startOngoing(id: string, name: string, support: boolean): void;
    updateOngoing(id: string, name: string, connectedMs: number): void;
    stopOngoing(): void;
    clearMissed(at: number): void;
  };
  audio: { start(): void; stop(): void; speaker(on: boolean): void; ringback(on: boolean): void };
  /** Asks for the microphone if needed. Throws when it is not allowed. */
  allowMicrophone(): Promise<void>;
  /** Asks too, and switches it on. */
  microphone(): Promise<any>;
  createConnection(iceServers: any[]): any;
  createPeer(o: PeerOptions): { begin(): void; receive(s: Signal): void; close(): void };
  newKey(): string;
};

type Transport = { join(): Promise<void>; send(s: Signal): void; end(answered: boolean): void };

const RETRY_MS = [600, 1500, 3000];
const CONNECT_MS = 45_000;
const STATE_CHECK_MS = 6000;
const ANSWER_LIMIT_MS = 40_000;

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const statusOf = (err: any): number => err?.response?.status ?? 0;
const codeOf = (err: any): string => err?.response?.data?.code ?? "";
/** The server was not reached, or could not answer now. */
const passing = (err: any) => [0, 408, 429].includes(statusOf(err)) ? codeOf(err) !== "RATE_LIMITED" : statusOf(err) >= 500;

export function createCallEngine(deps: EngineDeps) {
  let call: CurrentCall | null = null;
  let missed: MissedDigest = { total: 0, at: 0 };
  let socket: Socket | null = null;
  /** A new number for each call: late results of an earlier one are dropped. */
  let run = 0;
  let stream: any = null;
  let peer: ReturnType<EngineDeps["createPeer"]> | null = null;
  let transport: Transport | null = null;
  let early: Signal[] = [];
  let timers: ReturnType<typeof setTimeout>[] = [];
  let agentSeen = false;

  const callListeners = new Set<() => void>();
  const missedListeners = new Set<() => void>();
  const historyListeners = new Set<(row: any) => void>();

  const set = (change: Partial<CurrentCall>) => {
    if (!call) return;
    call = { ...call, ...change };
    callListeners.forEach((l) => l());
  };
  const live = () => !!call && call.phase !== "ended";
  const later = (ms: number, job: () => void) => {
    const mine = run;
    timers.push(setTimeout(() => { if (mine === run) job(); }, ms));
  };
  /** Repeats while the server can't be reached. */
  const insist = async <T,>(send: () => Promise<T>, waits = RETRY_MS): Promise<T> => {
    for (let i = 0; ; i += 1) {
      try {
        return await send();
      } catch (err) {
        if (!passing(err) || i >= waits.length) throw err;
        await wait(waits[i]);
      }
    }
  };

  // ---- one call from start to end ---------------------------------------------------------------

  function open(next: Pick<CurrentCall, "kind" | "id" | "requestId" | "role" | "peer" | "phase"> & { chat?: boolean }) {
    release();
    run += 1;
    agentSeen = false;
    call = { chat: false, ...next, connectedAt: 0, seconds: 0, muted: false, speaker: false, peerMuted: false, silent: false, minimized: false, end: null };
    callListeners.forEach((l) => l());
    void deps.api.iceServers(); // ready by the time it is answered
    return run;
  }

  /** Gives the microphone, the connection and the phone's call mode back. Safe to repeat. */
  function release() {
    timers.forEach(clearTimeout);
    timers = [];
    peer?.close();
    peer = null;
    transport = null;
    early = [];
    stream?.getTracks().forEach((t: any) => t.stop());
    stream = null;
    deps.audio.stop();
  }

  function finish(end: CallEndReason, seconds?: number) {
    if (!call || call.phase === "ended") return;
    const talked = call.connectedAt ? Math.round((Date.now() - call.connectedAt) / 1000) : 0;
    release();
    deps.native.stopOngoing();
    run += 1;
    set({ phase: "ended", end, seconds: Math.max(seconds ?? 0, talked), minimized: end === "ended" || end === "cancelled" ? call.minimized : false });
  }

  async function microphone(mine: number): Promise<boolean> {
    try {
      const s = await deps.microphone();
      if (mine !== run) {
        s.getTracks().forEach((t: any) => t.stop());
        return false;
      }
      stream = s;
      s.getAudioTracks().forEach((t: any) => { t.enabled = !call?.muted; });
      deps.audio.start();
      return true;
    } catch {
      if (mine === run) giveUp("microphone"); // an answered call must not leave the other one waiting
      return false;
    }
  }

  /** Answered: sets up the audio. Safe to repeat. */
  async function connect() {
    if (!call?.id || !transport || !["calling", "ringing", "connecting"].includes(call.phase) || peer) return;
    const mine = run;
    const way = transport;
    deps.audio.ringback(false);
    set({ phase: "connecting" });
    later(CONNECT_MS, () => { if (call?.phase === "connecting") giveUp("not_connected"); });
    const servers = await deps.api.iceServers();
    if (mine !== run || peer || !stream) return;
    peer = deps.createPeer({
      offers: call.kind === "support" || call.role === "caller",
      create: () => deps.createConnection(servers),
      stream,
      send: (s) => { if (mine === run) way.send(s); },
      onConnected: () => {
        if (mine !== run || !call?.id) return;
        const first = !call.connectedAt;
        set({ phase: "active", silent: false, connectedAt: call.connectedAt || Date.now() });
        deps.native.updateOngoing(call.id, call.peer.name, Date.now() - call.connectedAt);
        const id = call.id;
        if (first && call.kind === "personal") void insist(() => deps.api.connected(id)).catch(() => {});
        if (call.muted) way.send({ type: "status", muted: true });
      },
      onDropped: () => {
        if (mine !== run || call?.phase !== "active") return;
        set({ phase: "reconnecting" });
        const since = Date.now();
        const check = () => {
          if (call?.phase !== "reconnecting") return;
          if (Date.now() - since >= CONNECT_MS) giveUp("connection_lost");
          else later(3000, check);
        };
        later(3000, check);
      },
      onMuted: (peerMuted) => { if (mine === run) set({ peerMuted }); },
      onSilent: (silent) => { if (mine === run && call && call.silent !== silent) set({ silent }); },
    });
    early.splice(0).forEach((s) => peer?.receive(s));
    await way.join();
  }

  /** It can't go on from this side: tell the server, and say why here. */
  function giveUp(end: CallEndReason) {
    transport?.end(!!call && !["calling", "ringing"].includes(call.phase));
    finish(end);
  }

  const receive = (s: Signal) => { if (peer) peer.receive(s); else if (early.length < 60) early.push(s); };

  // ---- personal calls ------------------------------------------------------------------------------

  const personal = (id: string): Transport => ({
    join: () => new Promise((done) => {
      const mine = run;
      const tell = () => {
        if (mine !== run) return done();
        if (!socket?.connected) return done(); // the next connection joins
        let answered = false;
        socket.emit("call:join", { callId: id }, (r: { ok: boolean; reason?: string; call?: CallView }) => {
          answered = true;
          done();
          if (mine !== run) return;
          if (r?.call) update(r.call);
          if (mine !== run) return;
          if (r?.ok) return peer?.begin();
          if (r?.reason === "other_device") finish("elsewhere");
          else if (r?.reason === "not_found") finish("over");
          else later(2000, tell);
        });
        later(4000, () => { if (!answered) tell(); });
      };
      tell();
    }),
    send: (data) => socket?.emit("call:signal", { callId: id, data }),
    end: () => void insist(() => deps.api.end(id)).catch(() => {}),
  });

  /** What the server says about a call, from wherever it came. */
  function update(view: CallView) {
    if (!view?.callId) return;
    const over = !["ringing", "accepted"].includes(view.status);
    if (!call || call.id !== view.callId || call.phase === "ended") {
      if (view.role === "callee" && !view.ringing) deps.native.endIncoming(view.callId, view.status === "accepted" ? "answered" : String(view.endReason ?? "over"));
      return;
    }
    if (view.peer?.name) {
      const { name, photo } = view.peer;
      if (name !== call.peer.name || (photo ?? "") !== call.peer.photo) set({ peer: { id: view.peer.id, name, photo: photo ?? "" } });
    }
    if (over) {
      // Hung up after a talk, not refused: the length is the server's
      return finish(endOf(view), view.durationSeconds);
    }
    if (view.status === "accepted") {
      if (view.mine === false) return finish("elsewhere");
      if (stream) void connect();
    } else if (view.ringing && call.phase === "calling" && view.ringingAt) {
      set({ phase: "ringing" });
    }
  }

  /** While it rings, and after a gap: the socket may have missed something. */
  async function check() {
    const id = call?.kind === "personal" && live() ? call.id : null;
    if (!id) return;
    const mine = run;
    try {
      const { call: view } = await deps.api.state(id);
      if (mine === run && view) update(view);
    } catch (err) {
      if (mine === run && statusOf(err) === 404) finish("over");
    }
  }
  function keepChecking() {
    later(STATE_CHECK_MS, () => {
      if (!call || !["calling", "ringing"].includes(call.phase)) return;
      void check();
      keepChecking();
    });
  }

  /** Someone is already in a call: shows it instead of starting another. */
  function inCall() {
    if (!live()) return false;
    set({ minimized: false });
    return true;
  }

  async function callPerson(to: { requestId: string; person: CallPerson }) {
    if (inCall()) return;
    const mine = open({ kind: "personal", id: null, requestId: to.requestId, role: "caller", peer: to.person, phase: "calling" });
    const key = deps.newKey();
    try {
      await deps.allowMicrophone();
    } catch {
      if (mine === run) finish("microphone");
      return;
    }
    if (mine !== run) return;
    // The other phone starts to ring while this one's microphone is being switched on
    const micReady = microphone(mine);
    let answer: Answer;
    try {
      answer = await insist(() => deps.api.start({ requestId: to.requestId, toUserId: to.person.id, key }));
      if (answer.call) await micReady;
    } catch (err) {
      if (mine === run) finish(statusOf(err) === 0 || statusOf(err) >= 500 ? "offline" : refusalOf(codeOf(err)));
      return;
    }
    const view = answer.call;
    if (!view) return void (mine === run && finish("failed"));
    if (mine !== run) {
      // Cancelled before the server had answered, or the microphone failed
      void insist(() => deps.api.end(view.callId)).catch(() => {});
      return;
    }
    transport = personal(view.callId);
    // Both had called each other: this is now the other one's call, already answered
    set({ id: view.callId, role: view.role });
    deps.native.startOngoing(view.callId, to.person.name, false);
    if (view.status === "ringing") {
      deps.audio.ringback(true);
      keepChecking();
    }
    update(view);
  }

  /** Accepted on the native incoming call screen. */
  async function takeOver(id: string) {
    if (call?.id === id && live()) return;
    if (live()) giveUp("ended");
    const mine = open({ kind: "personal", id, requestId: "", role: "callee", peer: { id: "", name: "", photo: "" }, phase: "connecting" });
    transport = personal(id);
    const limit = Date.now() + ANSWER_LIMIT_MS;
    const micReady = microphone(mine);
    while (mine === run) {
      try {
        let { call: view } = await deps.api.state(id);
        if (mine !== run) return;
        // The phone could not answer by itself (no key yet): do it with the normal login
        if (view?.status === "ringing") ({ call: view } = await deps.api.accept(id));
        if (!(await micReady) || mine !== run) return;
        if (!view) return giveUp("failed");
        deps.native.startOngoing(id, view.peer?.name ?? "", false);
        update(view);
        return;
      } catch (err) {
        if (mine !== run) return;
        const refused = codeOf(err);
        if (refused === "CALL_OVER" || refused === "ANSWERED_ELSEWHERE" || refused === "CALL_NOT_FOUND") return finish(refusalOf(refused));
        // Also while the app is still restoring the login
        if (Date.now() > limit) return giveUp("offline");
        await wait(1000);
      }
    }
  }

  // ---- support calls ---------------------------------------------------------------------------------

  const support = (id: string): Transport => ({
    join: async () => { peer?.begin(); },
    send: (s) => {
      if (s.type === "ice") socket?.emit("support_call:ice", { callId: id, candidate: s.candidate });
      else if (s.type === "offer") socket?.emit("support_call:offer", { callId: id, sdp: s.sdp });
    },
    end: (answered) => socket?.emit(answered ? "support_call:end" : "support_call:cancel", { callId: id }),
  });

  async function callSupport(name: string, chat: boolean) {
    if (inCall()) return;
    const mine = open({ kind: "support", id: null, requestId: "", role: "caller", peer: { id: "", name, photo: "" }, phase: "calling", chat });
    if (!(await microphone(mine))) return;
    const line = socket;
    if (!line?.connected) return finish("offline");
    const ack = await new Promise<{ ok: boolean; callId?: string; reason?: string }>((done) => {
      const timer = setTimeout(() => done({ ok: false, reason: "offline" }), 10_000);
      line.emit("support_call:request", {}, (r: any) => { clearTimeout(timer); done(r ?? { ok: false }); });
    });
    if (mine !== run) {
      if (ack.ok && ack.callId) line.emit("support_call:cancel", { callId: ack.callId });
      return;
    }
    if (!ack.ok || !ack.callId) return finish(ack.reason === "offline" ? "offline" : supportEndOf(ack.reason, false));
    transport = support(ack.callId);
    set({ id: ack.callId, phase: "ringing" });
    deps.audio.ringback(true);
    deps.native.startOngoing(ack.callId, name, true);
  }

  const isSupport = (p: any) => call?.kind === "support" && live() && !!p?.callId && p.callId === call.id;
  function supportAnswered(p: any) {
    if (!call || agentSeen) return;
    agentSeen = true;
    if (p.agentName) set({ peer: { ...call.peer, name: p.agentName } });
    void connect();
  }

  // ---- the connection to the server -----------------------------------------------------------------------

  const events: Record<string, (p: any) => void> = {
    connect: () => {
      refreshMissed();
      if (!live() || !call?.id) return;
      const mine = run;
      if (call.kind === "personal") {
        // Not joined any more after a reconnection: join again, which also tells what happened meanwhile
        if (peer) void transport?.join();
        else void check();
        return;
      }
      socket?.emit("support_call:resume", { callId: call.id }, (r: any) => {
        if (mine !== run) return;
        if (!r?.ok) { if (r?.reason !== "error") finish(call?.connectedAt ? "ended" : "no_answer"); return; }
        if (r.status !== "active") return;
        if (agentSeen) peer?.begin();
        else supportAnswered(r);
      });
    },
    "call:incoming": (p) => {
      const c: CallView | undefined = p?.call;
      if (c?.callId && c.ringing && !live()) deps.native.showIncoming({ id: c.callId, name: c.peer?.name ?? "", photo: c.peer?.photo ?? "", remainingMs: c.remainingMs });
    },
    "call:state": (p) => update(p?.call),
    "call:ready": (p) => { if (p?.callId === call?.id) peer?.begin(); },
    "call:signal": (p) => { if (live() && p?.callId === call?.id && p?.data) receive(p.data); },
    "call:missed": (p) => setMissed(p?.digest),
    "call:history:update": (p) => { if (p?.call) historyListeners.forEach((l) => l(p.call)); },
    "support_call:accepted": (p) => { if (isSupport(p)) supportAnswered(p); },
    "support_call:answer": (p) => { if (isSupport(p) && p.sdp) receive({ type: "answer", sdp: p.sdp }); },
    "support_call:ice": (p) => { if (isSupport(p) && p.candidate) receive({ type: "ice", candidate: p.candidate }); },
    "support_call:ended": (p) => { if (isSupport(p)) finish(supportEndOf(p.reason, !!call?.connectedAt)); },
  };

  function attach(next: Socket | null) {
    if (next === socket) return;
    if (socket) for (const [e, fn] of Object.entries(events)) socket.off(e, fn);
    socket = next;
    if (!next) {
      // Signed out
      if (live()) finish("ended");
      close();
      setMissed({ total: 0, at: Date.now() });
      return;
    }
    for (const [e, fn] of Object.entries(events)) next.on(e, fn);
    if (next.connected) events.connect(undefined);
  }

  /** A call that was answered on the native screen, perhaps while the app was closed. */
  function pickUp() {
    const id = deps.native.takeAnswered();
    if (id) void takeOver(id);
  }

  function onNative(e: { event: string; callId: string }) {
    if (e.event === "answered") pickUp();
    else if (e.event === "hangup") { if (e.callId === call?.id) hangUp(); }
    else if (e.event === "over") { if (e.callId === call?.id) void check(); }
    else if (e.event === "muted" || e.event === "unmuted") mute(e.event === "muted");
  }

  // ---- missed calls -------------------------------------------------------------------------------------------

  function setMissed(d?: MissedDigest) {
    if (!d || d.at < missed.at) return;
    missed = { total: d.total, at: d.at };
    if (!d.total) deps.native.clearMissed(d.at);
    missedListeners.forEach((l) => l());
  }
  const refreshMissed = () => void deps.api.missed().then(setMissed).catch(() => {});
  /** The person looks at the Calls list. */
  function seenMissed() {
    if (!missed.total) return;
    const { at } = missed;
    setMissed({ total: 0, at });
    void insist(() => deps.api.missedSeen(at)).catch(() => {});
  }

  // ---- the call screen's buttons -------------------------------------------------------------------------------

  function hangUp() {
    if (!call || call.phase === "ended") return;
    const talked = !!call.connectedAt;
    transport?.end(!["calling", "ringing"].includes(call.phase));
    finish(talked ? "ended" : "cancelled");
  }
  function mute(muted: boolean) {
    if (!live()) return;
    stream?.getAudioTracks().forEach((t: any) => { t.enabled = !muted; });
    set({ muted });
    if (peer) transport?.send({ type: "status", muted });
  }
  function speaker(on: boolean) {
    if (!live()) return;
    deps.audio.speaker(on);
    set({ speaker: on });
  }
  function close() {
    if (!call || call.phase !== "ended") return;
    call = null;
    callListeners.forEach((l) => l());
  }

  const subscribe = (all: Set<any>) => (l: any) => { all.add(l); return () => { all.delete(l); }; };
  return {
    callPerson, callSupport, hangUp, mute, speaker, close,
    minimize: (minimized: boolean) => { if (live()) set({ minimized }); },
    attach, pickUp, onNative, seenMissed,
    isLive: live,
    current: () => call,
    missedTotal: () => missed.total,
    onCall: subscribe(callListeners) as (l: () => void) => () => void,
    onMissed: subscribe(missedListeners) as (l: () => void) => () => void,
    onHistory: subscribe(historyListeners) as (l: (row: any) => void) => () => void,
  };
}
