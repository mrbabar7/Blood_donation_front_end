// A stand-in for react-native-webrtc: two connections "hear" each other when each has the other's current
// description and at least one of the other's routes, and the network between them is up.
let count = 0;
const bySdp = new Map();
export const net = { up: true };
export const connections = [];

export class FakeConnection {
  connectionState = "new";
  iceConnectionState = "new";
  tracks = [];
  routes = 0;
  constructor() { connections.push(this); }
  addTrack(t) { this.tracks.push(t); }
  async createOffer() { return this.#describe("offer"); }
  async createAnswer() {
    if (this.remote?.type !== "offer") throw new Error("an answer needs an offer");
    return this.#describe("answer");
  }
  #describe(type) {
    const sdp = `${type}-${++count}`;
    bySdp.set(sdp, this);
    return { type, sdp };
  }
  async setLocalDescription(d) {
    this.localDescription = d;
    if (d.type === "offer") this.pending = true;
    setTimeout(() => this.closed || this.onicecandidate?.({ candidate: { candidate: `route-of-${d.sdp}`, sdpMid: "0", sdpMLineIndex: 0 } }), 2);
    this.#look();
  }
  async setRemoteDescription(d) {
    if (d.type === "answer" && !this.pending) throw new Error("an answer without an offer");
    this.pending = false;
    this.remote = d;
    this.routes = 0;
    this.#look();
  }
  async addIceCandidate(c) {
    if (!this.remote) throw new Error("a route before the description");
    if (c.candidate === `route-of-${this.remote.sdp}`) this.routes += 1;
    this.#look();
  }
  #look() {
    const other = this.remote && bySdp.get(this.remote.sdp);
    if (!net.up || !other || other.closed || !this.routes || !other.routes || other.remote?.sdp !== this.localDescription?.sdp || other.localDescription?.sdp !== this.remote.sdp) return;
    for (const c of [this, other]) c.become("connected");
  }
  become(state) {
    if (this.closed || this.connectionState === state) return;
    this.connectionState = state;
    this.iceConnectionState = state;
    this.onconnectionstatechange?.();
  }
  close() { this.closed = true; }
}
/** The network between two phones goes away. */
export const cut = () => connections.forEach((c) => c.become("disconnected"));
export const microphone = () => {
  const track = { kind: "audio", enabled: true, stopped: false, stop() { this.stopped = true; } };
  return { track, getTracks: () => [track], getAudioTracks: () => [track] };
};
