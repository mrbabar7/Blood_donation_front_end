// The app's call engine against the real backend: its routes, sockets, sessions and database, with only the
// push network, the microphone and WebRTC replaced. Each phone below is a signed-in session.
// Needs the backend beside this repository (or BACKEND_DIR), with its packages installed. Skipped without it.
// Run: node --experimental-strip-types --import ./tests/mocks/calls/register.mjs --test tests/callsWithBackend.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { createCallEngine } from "../src/calls/engine.ts";
import { Peer } from "../src/calls/peer.ts";
import { FakeConnection, connections, cut, microphone, net } from "./mocks/calls/fakeRtc.mjs";

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const dir = [process.env.BACKEND_DIR, path.join(root, "../blood_donation_backend")].find((d) => d && existsSync(path.join(d, "services/callLifecycleService.js")));
const need = dir && createRequire(path.join(dir, "server.js"));

Object.assign(process.env, {
  JWT_SECRET: "test-secret", REDIS_URL: "", CALL_RING_WINDOW_MS: "4000", CALL_CONNECT_WINDOW_MS: "4000", CALL_RING_AGAIN_MS: "250",
  CALL_SWEEP_INTERVAL_MS: "100", CALL_LOST_MS: "5000", CALL_CALLER_LOST_MS: "3000", CALL_BOOT_GRACE_MS: "1",
});

let skip = dir ? null : "the backend repository is not here";
let mongod, mongoose, server, base, M, sessions, sockets;
const open = [];
const pushes = [];
let n = 0;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(check, what, ms = 5000) {
  for (const end = Date.now() + ms; ;) {
    const v = await check();
    if (v) return v;
    if (Date.now() > end) assert.fail(`not in time: ${what}`);
    await wait(15);
  }
}
const it = (name, fn) => test(name, async (t) => (skip ? t.skip(skip) : fn(t)));

test.before(async () => {
  if (skip) return;
  try {
    mongod = await need("mongodb-memory-server-core").MongoMemoryServer.create();
  } catch (err) {
    skip = `no database: ${err.message}`.slice(0, 200);
    return;
  }
  mongoose = need("mongoose");
  await mongoose.connect(mongod.getUri(), { dbName: "calls" });
  const { DonationRequest, Donor } = need("./models/formModel");
  M = { DonationRequest, Donor, User: need("./models/userMode"), Call: need("./models/callModel"), Admin: need("./models/adminModel"), Support: need("./models/supportCallModel") };
  await M.Call.syncIndexes();
  need("./services/callPushService").setSender(async (m) => { pushes.push(m); });
  sessions = need("./utils/sessionService");
  sockets = need("./services/socketService");
  const express = need("express");
  const app = express();
  app.use(express.json());
  app.use("/calls", need("./routes/callRouter"));
  server = http.createServer(app);
  sockets.initSocket(server);
  need("./services/callLifecycleService").startCallExpirySweeper();
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.afterEach(async () => {
  open.splice(0).forEach((close) => close());
  net.up = true;
  connections.length = 0;
  if (skip) return;
  await wait(60);
  await M.Call.deleteMany({});
  pushes.length = 0;
});
test.after(async () => {
  sockets?.getIO().close();
  await mongoose?.disconnect();
  await mongod?.stop();
  setTimeout(() => process.exit(), 200).unref();
});

async function person(name) {
  n += 1;
  return M.User.create({ name, email: `e${n}@example.test`, phone: `0300${3000000 + n}`, isVerified: true });
}

/** One phone with the app open: the real engine, with a log of what it asks of the native side. */
async function phone(user) {
  const { token } = await sessions.startSession(user, { headers: {} });
  const p = { user, mic: true, offline: false, native: [], shown: [], answered: null, streams: [], ringback: [] };
  const rest = async (method, url, body) => {
    if (p.offline) throw new Error("Network Error");
    const r = await fetch(`${base}/calls${url}`, { method, headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
    const data = await r.json();
    if (!r.ok) throw Object.assign(new Error(data.code), { response: { status: r.status, data } });
    if (p.loseAnswers > 0) { p.loseAnswers -= 1; throw new Error("Network Error"); } // done there, not heard here
    return data;
  };
  p.rest = rest;
  const note = (name) => (...a) => p.native.push([name, ...a]);
  p.calls = createCallEngine({
    api: {
      start: (b) => rest("POST", "", b), state: (id) => rest("GET", `/${id}/state`), accept: (id) => rest("POST", `/${id}/accept`), end: (id) => rest("POST", `/${id}/end`),
      connected: (id) => rest("POST", `/${id}/connected`), missed: () => rest("GET", "/missed").then((r) => r.digest), missedSeen: (before) => rest("POST", "/missed/seen", { before }),
      iceServers: async () => [],
    },
    native: {
      showIncoming: (c) => { p.shown.push(c); }, endIncoming: note("endIncoming"), takeAnswered: () => { const id = p.answered; p.answered = null; return id; },
      startOngoing: note("startOngoing"), updateOngoing: note("updateOngoing"), stopOngoing: note("stopOngoing"), clearMissed: note("clearMissed"),
    },
    audio: { start() {}, stop() {}, speaker() {}, ringback: (on) => { p.ringback.push(on); } },
    allowMicrophone: async () => { if (!p.mic) throw new Error("denied"); },
    microphone: async () => { await p.micBusy; if (!p.mic) throw new Error("denied"); const s = microphone(); p.streams.push(s); return s; },
    createConnection: () => new FakeConnection(),
    createPeer: (o) => new Peer(o),
    newKey: () => `press-${++n}-${Date.now()}`,
  });
  p.seen = [];
  p.calls.onCall(() => { const c = p.calls.current(); if (c && p.seen.at(-1) !== c.phase) p.seen.push(c.phase); });
  const { io } = need("socket.io-client");
  p.socket = io(base, { transports: ["websocket"], reconnection: true, reconnectionDelay: 50, reconnectionDelayMax: 80, forceNew: true, auth: { token } });
  open.push(() => { p.calls.attach(null); p.socket.close(); });
  p.calls.attach(p.socket);
  await until(() => p.socket.connected, "socket");
  p.is = (phase) => until(() => p.calls.current()?.phase === phase, `${user.name}: ${phase}, not ${p.calls.current()?.phase} ${p.calls.current()?.end}`);
  p.rings = () => until(() => p.shown.at(-1), `${user.name} rings`);
  /** Accept on the native screen: it answers there first, or leaves that to the app when it could not. */
  p.accept = async (natively = true) => {
    const { id } = await p.rings();
    if (natively) await rest("POST", `/${id}/accept`);
    p.answered = id;
    p.calls.onNative({ event: "answered", callId: id });
  };
  p.asPerson = { id: String(user._id), name: user.name, photo: "" };
  return p;
}
async function pair() {
  const [ali, sana] = [await person("Ali"), await person("Sana")];
  const donorId = new mongoose.Types.ObjectId();
  await M.Donor.collection.insertOne({ _id: donorId, userId: sana._id });
  const _id = new mongoose.Types.ObjectId();
  await M.DonationRequest.collection.insertOne({ _id, seekerId: ali._id, donorId, engine: "v2", createdAt: new Date(), lc: { stage: "accepted", acceptedAt: new Date(), holdReasons: [], final: { status: null } } });
  const both = { ali: await phone(ali), sana: await phone(sana), requestId: String(_id) };
  both.dial = (from = both.ali, to = both.sana) => from.calls.callPerson({ requestId: both.requestId, person: to.asPerson });
  return both;
}
const stopped = (p) => p.streams.every((s) => s.track.stopped);

it("a call from the button to the goodbye, with the time counted from the sound", async () => {
  const { ali, sana, dial } = await pair();
  void dial();
  const shown = await sana.rings();
  assert.deepEqual([shown.name, typeof shown.remainingMs], ["Ali", "number"]);
  assert.ok(!JSON.stringify(sana.shown).includes("0300"), "no phone number");
  await sana.rest("POST", `/${shown.id}/ringing`);
  await ali.is("ringing");
  assert.equal(ali.ringback.at(-1), true);
  await sana.accept();
  await Promise.all([ali.is("active"), sana.is("active")]);
  assert.equal(ali.ringback.at(-1), false);
  assert.ok(ali.calls.current().connectedAt && sana.calls.current().connectedAt);
  assert.deepEqual(ali.seen, ["calling", "ringing", "connecting", "active"]);

  sana.calls.mute(true);
  await until(() => ali.calls.current().peerMuted, "Ali sees that Sana is muted");
  assert.equal(sana.streams[0].track.enabled, false);
  await until(async () => (await M.Call.findById(shown.id).lean()).connectedAt, "the server knows that they talk");
  ali.calls.hangUp();
  await sana.is("ended");
  assert.deepEqual([ali.calls.current().end, sana.calls.current().end], ["ended", "ended"]);
  await until(async () => (await M.Call.findById(shown.id).lean()).status === "completed", "stored");
  assert.ok(stopped(ali) && stopped(sana), "both microphones are off");
  assert.ok(sana.native.some(([e]) => e === "stopOngoing"));
});

it("the app answers by itself when the phone could not, and a declined call says so", async () => {
  const { ali, sana, dial } = await pair();
  void dial();
  await sana.accept(false);
  await Promise.all([ali.is("active"), sana.is("active")]);
  sana.calls.hangUp();
  await ali.is("ended");
  ali.calls.close();
  await wait(100);
  void dial();
  const again = await until(() => sana.shown.length > 1 && sana.shown.at(-1), "rings again");
  await sana.rest("POST", `/${again.id}/decline`);
  await ali.is("ended");
  assert.equal(ali.calls.current().end, "declined");
});

it("cancelled before the server had answered: nothing keeps ringing", async () => {
  const { ali, sana, dial } = await pair();
  void dial();
  ali.calls.hangUp();
  assert.equal(ali.calls.current().end, "cancelled");
  await wait(300);
  assert.equal(await M.Call.countDocuments({ status: { $in: ["ringing", "accepted"] } }), 0);
  assert.ok(stopped(ali));
  assert.equal(sana.calls.current(), null);
});

it("cancelled while it rings, and Accept a moment too late", async () => {
  const { ali, sana, dial } = await pair();
  void dial();
  const { id } = await sana.rings();
  await until(() => ali.calls.current().id, "the call has its id");
  ali.calls.hangUp();
  await until(() => sana.native.some(([e, call]) => e === "endIncoming" && call === id), "Sana's phone stops ringing");
  await sana.accept(false);
  await sana.is("ended");
  assert.ok(["cancelled", "over"].includes(sana.calls.current().end), sana.calls.current().end);
  assert.ok(stopped(sana));
  await until(() => sana.calls.missedTotal() === 1, "one missed call");
});

it("nobody answers: no answer here, one missed call there; looking at the list clears it", async () => {
  const { ali, sana, dial } = await pair();
  void dial();
  await sana.rings();
  await until(() => ali.calls.current()?.phase === "ended", "it expires", 7000);
  assert.equal(ali.calls.current().end, "no_answer");
  await until(() => sana.calls.missedTotal() === 1, "missed");
  sana.calls.seenMissed();
  assert.equal(sana.calls.missedTotal(), 0);
  assert.ok(sana.native.some(([e]) => e === "clearMissed"));
  await until(async () => (await sana.rest("GET", "/missed")).digest.total === 0, "the server too");
});

it("the server's answer got lost: the repeated press is the same call", async () => {
  const { ali, sana, dial } = await pair();
  ali.loseAnswers = 1;
  void dial();
  await sana.accept();
  await Promise.all([ali.is("active"), sana.is("active")]);
  assert.equal(await M.Call.countDocuments({}), 1);
});

it("back online while it still rings: the phone rings then", async () => {
  const { ali, sana, dial } = await pair();
  sana.socket.disconnect();
  await wait(50);
  void dial();
  await until(() => ali.calls.current().id, "started");
  assert.equal(sana.shown.length, 0);
  sana.socket.connect();
  await sana.accept();
  await Promise.all([ali.is("active"), sana.is("active")]);
});

it("back online after it was over: no ringing, only the missed call", async () => {
  const { ali, sana, dial } = await pair();
  sana.socket.disconnect();
  await wait(50);
  void dial();
  await until(() => ali.calls.current().id, "started");
  ali.calls.hangUp();
  await until(async () => (await M.Call.findOne({}).lean()).status === "missed", "stored as missed");
  sana.socket.connect();
  await until(() => sana.calls.missedTotal() === 1, "missed");
  assert.equal(sana.shown.length, 0);
});

it("a second phone of the same person stops ringing and can't take the call", async () => {
  const { ali, sana, dial } = await pair();
  const tablet = await phone(sana.user);
  void dial();
  const { id } = await tablet.rings();
  await sana.accept();
  await Promise.all([ali.is("active"), sana.is("active")]);
  await until(() => tablet.native.some(([e, call, why]) => e === "endIncoming" && call === id && why === "answered"), "the tablet stops");
  await tablet.accept(false);
  await tablet.is("ended");
  assert.equal(tablet.calls.current().end, "elsewhere");
  assert.equal(ali.calls.current().phase, "active");
  assert.equal(tablet.calls.missedTotal(), 0);
});

it("both call each other at once: one call, connected", async () => {
  const { ali, sana, dial } = await pair();
  void dial(ali, sana);
  void dial(sana, ali);
  await Promise.all([ali.is("active"), sana.is("active")]);
  assert.equal(await M.Call.countDocuments({ status: "accepted" }), 1);
  assert.equal(ali.calls.current().id, sana.calls.current().id);
});

it("the network drops during a call: reconnecting, then the same call goes on", async () => {
  const { ali, sana, dial } = await pair();
  void dial();
  await sana.accept();
  await Promise.all([ali.is("active"), sana.is("active")]);
  const since = ali.calls.current().connectedAt;
  net.up = false;
  cut();
  sana.socket.io.engine.close(); // its connection to the server too
  await Promise.all([ali.is("reconnecting"), sana.is("reconnecting")]);
  net.up = true;
  await Promise.all([until(() => ali.calls.current().phase === "active", "Ali is back", 12000), until(() => sana.calls.current().phase === "active", "Sana is back", 12000)]);
  assert.equal(ali.calls.current().connectedAt, since, "the clock goes on");
});

it("hung up while the other was offline: it is told when it returns", async () => {
  const { ali, sana, dial } = await pair();
  void dial();
  await sana.accept();
  await Promise.all([ali.is("active"), sana.is("active")]);
  sana.socket.disconnect();
  await wait(50);
  ali.calls.hangUp();
  await wait(150);
  assert.equal(sana.calls.current().phase, "active");
  sana.socket.connect();
  await sana.is("ended");
});

it("without the microphone no call starts, and an answered one does not leave the caller waiting", async () => {
  const { ali, sana, dial } = await pair();
  ali.mic = false;
  await dial();
  assert.equal(ali.calls.current().end, "microphone");
  assert.equal(await M.Call.countDocuments({}), 0);
  ali.calls.close();
  ali.mic = true;
  sana.mic = false;
  void dial();
  await sana.accept();
  await sana.is("ended");
  assert.equal(sana.calls.current().end, "microphone");
  await ali.is("ended");
});

it("the other phone rings while the caller's microphone is still being switched on; if that fails, the call ends", async () => {
  const { ali, sana, dial } = await pair();
  let ready;
  ali.micBusy = new Promise((r) => { ready = r; });
  void dial();
  await until(() => sana.shown.length === 1, "rings");
  assert.equal(ali.streams.length, 0);
  ready();
  await sana.accept();
  await ali.is("active");
  ali.calls.hangUp();
  await sana.is("ended");
  ali.calls.close();
  sana.calls.close();

  ali.micBusy = new Promise((r) => { ready = r; });
  void dial();
  await until(() => sana.shown.length === 2, "rings again");
  ali.mic = false; // used by another app
  ready();
  await ali.is("ended");
  assert.equal(ali.calls.current().end, "microphone");
  const id = sana.shown[1].id;
  await until(async () => !["ringing", "accepted"].includes((await M.Call.findById(id).lean()).status), "nobody is left ringing");
});

it("a third person hears busy, offline says offline, and one tap more never starts a second call", async () => {
  const { ali, sana, dial } = await pair();
  void dial();
  await sana.accept();
  await Promise.all([ali.is("active"), sana.is("active")]);
  await dial();
  assert.equal(await M.Call.countDocuments({}), 1);

  const zed = await phone(await person("Zed"));
  const _id = new mongoose.Types.ObjectId();
  const donor = await M.Donor.collection.findOne({ userId: sana.user._id });
  await M.DonationRequest.collection.insertOne({ _id, seekerId: zed.user._id, donorId: donor._id, engine: "v2", createdAt: new Date(), lc: { stage: "accepted", acceptedAt: new Date(), holdReasons: [], final: { status: null } } });
  await zed.calls.callPerson({ requestId: String(_id), person: sana.asPerson });
  assert.equal(zed.calls.current().end, "busy");
  assert.equal(sana.calls.current().phase, "active");
  zed.calls.close();
  zed.offline = true;
  await zed.calls.callPerson({ requestId: String(_id), person: ali.asPerson });
  assert.equal(zed.calls.current().end, "offline");
});

it("signing out ends the call and forgets the missed ones", async () => {
  const { ali, sana, dial } = await pair();
  void dial();
  await sana.accept();
  await Promise.all([ali.is("active"), sana.is("active")]);
  sana.calls.attach(null);
  assert.equal(sana.calls.current(), null);
  assert.ok(stopped(sana));
});

it("support: refused without an agent, then answered and ended by one, on the same engine", async () => {
  const user = await phone(await person("Bilal"));
  await user.calls.callSupport("Support team", true);
  assert.deepEqual([user.calls.current().kind, user.calls.current().end, user.calls.current().chat], ["support", "no_agents", true]);
  user.calls.close();

  const agent = await supportAgent();
  void user.calls.callSupport("Support team", true);
  await user.is("ringing");
  const { callId } = await until(() => agent.of("support_call:incoming")[0], "the agent rings");
  // As the Admin website answers: it takes the call and waits for the offer
  const stream = microphone();
  const pc = new FakeConnection();
  pc.addTrack(stream.track);
  const early = [];
  pc.onicecandidate = (e) => agent.emit("support_call:ice", { callId, candidate: e.candidate });
  agent.on("support_call:offer", async ({ sdp }) => {
    if (pc.remote?.sdp === sdp.sdp) return;
    await pc.setRemoteDescription(sdp);
    for (const c of early.splice(0)) await pc.addIceCandidate(c);
    await pc.setLocalDescription(await pc.createAnswer());
    agent.emit("support_call:answer", { callId, sdp: pc.localDescription });
  });
  agent.on("support_call:ice", ({ candidate }) => (pc.remote ? pc.addIceCandidate(candidate) : early.push(candidate)));
  assert.equal((await agent.ask("support_call:accept", { callId })).ok, true);
  await user.is("active");
  assert.equal(user.calls.current().peer.name, "Agent Amna");
  agent.emit("support_call:end", { callId });
  await user.is("ended");
  assert.equal(user.calls.current().end, "ended");
  assert.ok(stopped(user));
});

/** The Admin website of a support agent who is free. */
async function supportAgent() {
  need("./services/adminRealtime");
  await M.Support.syncIndexes();
  const { io } = need("socket.io-client");
  const admin = await M.Admin.create({ name: "Agent Amna", email: `a${++n}@test.local`, password: "x", role: "support_agent", status: "active" });
  const session = await need("./models/adminSessionModel").create({ adminId: admin._id, adminName: admin.name });
  const token = need("jsonwebtoken").sign({ adminId: String(admin._id), isAdmin: true, sessionId: String(session._id) }, process.env.JWT_SECRET, { expiresIn: 3600 });
  const s = io(base, { transports: ["websocket"], reconnection: false, forceNew: true, auth: { adminToken: token } });
  open.push(() => s.close());
  const got = [];
  s.onAny((event, payload) => got.push({ event, payload }));
  s.of = (event) => got.filter((g) => g.event === event).map((g) => g.payload);
  s.ask = (event, payload) => s.timeout(5000).emitWithAck(event, payload);
  s.on("support_call:ping", (reply) => reply());
  s.on("connect", () => s.emit("admin_join", token, { answersPing: true }));
  await new Promise((ok) => s.once("admin_joined", ok));
  return s;
}
