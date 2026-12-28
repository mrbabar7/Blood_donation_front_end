// The audio connection of one call (WebRTC), for personal and support calls alike.
// The caller offers, the other side answers. Every message may get lost while a phone changes networks,
// so the offer is repeated until it is answered, and a repeated offer gets the same answer again.
// When the sound drops, the caller offers again with new network routes (ICE restart) until it is back.

export type Signal =
  | { type: "offer" | "answer"; sdp: { type: string; sdp: string }; n?: number }
  | { type: "ice"; candidate: { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null } }
  | { type: "status"; muted?: boolean; restart?: boolean };

export type PeerOptions = {
  offers: boolean;
  create: () => any;
  stream: any;
  send: (signal: Signal) => void;
  onConnected: () => void;
  onDropped: () => void;
  onMuted: (muted: boolean) => void;
  onSilent: (silent: boolean) => void;
};

const OFFER_AGAIN_MS = 3000;
const RESTART_AFTER_MS = 2500;
const RESTART_AGAIN_MS = 7000;
const SOUND_CHECK_MS = 4000;

const plainSdp = (d: any) => ({ type: String(d.type), sdp: String(d.sdp) });

export class Peer {
  private o: PeerOptions;
  private pc: any;
  private n = 0;
  private sentOffer: Signal | null = null;
  private sentAnswer: Signal | null = null;
  private answered = false;
  private described = false;
  private up = false;
  private closed = false;
  private work: Promise<void> = Promise.resolve();
  private out: Signal[] = [];
  private incoming: any[] = [];
  private offerTimer: ReturnType<typeof setTimeout> | null = null;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;
  private soundTimer: ReturnType<typeof setInterval> | null = null;

  constructor(o: PeerOptions) {
    this.o = o;
    const pc = (this.pc = o.create());
    o.stream.getTracks().forEach((track: any) => pc.addTrack(track, o.stream));
    pc.onicecandidate = (e: any) => {
      const c = e?.candidate;
      if (!c?.candidate) return;
      const signal: Signal = { type: "ice", candidate: { candidate: c.candidate, sdpMid: c.sdpMid ?? null, sdpMLineIndex: c.sdpMLineIndex ?? null } };
      // The other side can use our routes only after it has our offer, which its answer proves
      if (o.offers && !this.answered) this.out.push(signal);
      else o.send(signal);
    };
    pc.ontrack = (e: any) => { if (e?.track?.kind === "audio") e.track.enabled = true; };
    pc.onconnectionstatechange = () => this.changed();
    pc.oniceconnectionstatechange = () => this.changed();
  }

  /** Both sides are there. Also called when one of them came back. */
  begin() {
    if (this.closed) return;
    if (this.o.offers) {
      if (!this.sentOffer) void this.offer(false);
      else if (!this.answered) this.sendOffer();
      else if (!this.up) this.restart();
    } else if (this.sentAnswer && !this.up) this.restart();
  }

  receive(signal: Signal) {
    if (this.closed || !signal) return;
    if (signal.type === "status") {
      if (typeof signal.muted === "boolean") this.o.onMuted(signal.muted);
      if (signal.restart && this.o.offers && this.answered) void this.offer(true);
      return;
    }
    this.queue(async () => {
      if (signal.type === "ice") {
        if (this.described) await this.pc.addIceCandidate(signal.candidate).catch(() => {});
        else this.incoming.push(signal.candidate);
      } else if (signal.type === "answer" && this.o.offers) {
        // An answer to an earlier offer says nothing about this one
        if (this.answered || (signal.n !== undefined && signal.n !== this.n)) return;
        await this.pc.setRemoteDescription(signal.sdp);
        this.answered = true;
        if (this.offerTimer) clearTimeout(this.offerTimer);
        this.out.splice(0).forEach(this.o.send);
        await this.ready();
      } else if (signal.type === "offer" && !this.o.offers) {
        const n = signal.n ?? 0;
        if (this.sentAnswer && n === this.n) return this.o.send(this.sentAnswer);
        await this.pc.setRemoteDescription(signal.sdp);
        await this.ready();
        await this.pc.setLocalDescription(await this.pc.createAnswer());
        if (this.closed) return;
        this.n = n;
        this.sentAnswer = { type: "answer", sdp: plainSdp(this.pc.localDescription), n };
        this.o.send(this.sentAnswer);
      }
    });
  }

  close() {
    this.closed = true;
    for (const t of [this.offerTimer, this.restartTimer]) if (t) clearTimeout(t);
    if (this.soundTimer) clearInterval(this.soundTimer);
    try { this.pc.close(); } catch { /* already closed */ }
  }

  // ---- inside ------------------------------------------------------------------------------------

  private queue(job: () => Promise<void> | void) {
    this.work = this.work.then(() => (this.closed ? undefined : job())).catch((err) => console.warn("[call] audio set-up:", err?.message ?? err));
  }

  private offer(restart: boolean) {
    this.queue(async () => {
      this.answered = false;
      if (restart) this.described = false; // new routes belong to the new answer
      this.out = [];
      await this.pc.setLocalDescription(await this.pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: false, iceRestart: restart }));
      if (this.closed) return;
      this.n += 1;
      this.sentOffer = { type: "offer", sdp: plainSdp(this.pc.localDescription), n: this.n };
      this.sendOffer();
    });
  }

  private sendOffer() {
    if (this.closed || this.answered || !this.sentOffer) return;
    this.o.send(this.sentOffer);
    if (this.offerTimer) clearTimeout(this.offerTimer);
    this.offerTimer = setTimeout(() => this.sendOffer(), OFFER_AGAIN_MS);
  }

  private async ready() {
    this.described = true;
    for (const c of this.incoming.splice(0)) await this.pc.addIceCandidate(c).catch(() => {});
  }

  private changed() {
    if (this.closed) return;
    const { connectionState: all, iceConnectionState: ice } = this.pc;
    if (all === "connected" || (all === undefined && (ice === "connected" || ice === "completed"))) {
      if (this.restartTimer) clearTimeout(this.restartTimer);
      this.restartTimer = null;
      if (this.up) return;
      this.up = true;
      this.o.onConnected();
      this.listen();
      return;
    }
    if (![all, ice].some((s) => s === "disconnected" || s === "failed")) return;
    if (this.up) {
      this.up = false;
      this.o.onDropped();
    }
    // A short gap often closes by itself
    if (!this.restartTimer) this.restartTimer = setTimeout(() => this.restart(), all === "failed" ? 0 : RESTART_AFTER_MS);
  }

  private restart() {
    if (this.closed || this.up) return;
    if (this.restartTimer) clearTimeout(this.restartTimer);
    this.restartTimer = setTimeout(() => this.restart(), RESTART_AGAIN_MS);
    if (!this.o.offers) this.o.send({ type: "status", restart: true });
    else if (this.answered) void this.offer(true);
    else this.sendOffer();
  }

  /** Connected does not always mean heard: watches that sound really arrives. */
  private listen() {
    if (this.soundTimer) return;
    let packets = -1;
    let missing = 0;
    this.soundTimer = setInterval(async () => {
      if (!this.up || typeof this.pc.getStats !== "function") return;
      let now = 0;
      try {
        (await this.pc.getStats()).forEach((r: any) => { if (r.type === "inbound-rtp" && (r.kind ?? r.mediaType) === "audio") now += r.packetsReceived ?? 0; });
      } catch { return; }
      missing = now > packets ? 0 : missing + 1;
      packets = now;
      if (!this.closed) this.o.onSilent(missing >= 2);
    }, SOUND_CHECK_MS);
  }
}
