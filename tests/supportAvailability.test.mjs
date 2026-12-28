// Support availability in the app: what each answer, change and lost connection shows.
// Run: npx tsx --test tests/supportAvailability.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ANSWER_MS, RECHECK_MS, supportState, watchSupport } from "../src/utils/supportAvailability.ts";
import { actionsFor, endBody, endedInfo, refusalInfo } from "../src/utils/supportCallLogic.ts";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

function phone(t, { connected = true } = {}) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const fns = {};
  const socket = {
    connected, asks: [], sent: [], connects: 0,
    connect() { this.connects += 1; },
    on: (e, f) => { (fns[e] ??= new Set()).add(f); },
    off: (e, f) => fns[e]?.delete(f),
    emit(e, _p, ack) { this.sent.push(e); if (e === "support_call:watch") this.asks.push(ack); },
    fire: (e, p) => [...(fns[e] ?? [])].forEach((f) => f(p)),
  };
  const seen = [];
  const watch = watchSupport(socket, (s) => seen.push(s));
  return { socket, seen, watch, now: () => seen.at(-1), listeners: () => Object.values(fns).reduce((n, s) => n + s.size, 0) };
}

test("only the server's own words are believed", () => {
  assert.equal(supportState("available"), "available");
  for (const odd of [undefined, null, "", "yes", true, "checking"]) assert.equal(supportState(odd), "unknown");
});

test("checking, then the answer, then every change", (t) => {
  const p = phone(t);
  assert.deepEqual(p.seen, ["checking"]);
  p.socket.asks[0]({ state: "available" });
  p.socket.fire("support_call:availability", { state: "busy" });
  p.socket.fire("support_call:availability", { state: "unavailable" });
  assert.deepEqual(p.seen, ["checking", "available", "busy", "unavailable"]);
});

test("losing the connection removes Available at once; it is asked again on return", (t) => {
  const p = phone(t);
  p.socket.asks[0]({ state: "available" });
  p.socket.connected = false;
  p.socket.fire("disconnect");
  assert.equal(p.now(), "unknown");
  p.socket.connected = true;
  p.socket.fire("connect");
  assert.equal(p.now(), "checking");
  p.socket.asks.at(-1)({ state: "unavailable" });
  assert.equal(p.now(), "unavailable");
});

test("no answer in time is unknown, and an answer that comes too late is ignored", (t) => {
  const p = phone(t);
  t.mock.timers.tick(ANSWER_MS);
  assert.equal(p.now(), "unknown");
  p.socket.asks[0]({ state: "available" });
  assert.equal(p.now(), "unknown");
});

test("a connection that died quietly stops showing Available", (t) => {
  const p = phone(t);
  p.socket.asks[0]({ state: "available" });
  t.mock.timers.tick(RECHECK_MS);
  assert.equal(p.now(), "available"); // asked again without flicker
  t.mock.timers.tick(ANSWER_MS);
  assert.equal(p.now(), "unknown");
});

test("offline: Check again reconnects and waits for the answer", (t) => {
  const p = phone(t, { connected: false });
  t.mock.timers.tick(ANSWER_MS);
  assert.equal(p.now(), "unknown");
  p.watch.check();
  assert.equal(p.now(), "checking");
  assert.equal(p.socket.connects, 1);
  p.socket.connected = true;
  p.socket.fire("connect");
  p.socket.asks.at(-1)({ state: "available" });
  assert.equal(p.now(), "available");
});

test("leaving the screen stops everything", (t) => {
  const p = phone(t);
  p.watch.stop();
  p.socket.asks[0]({ state: "available" });
  t.mock.timers.tick(RECHECK_MS * 3);
  assert.deepEqual(p.seen, ["checking"]);
  assert.equal(p.listeners(), 0);
  assert.equal(p.socket.sent.at(-1), "support_call:unwatch");
});

test("a call nobody can take says so and offers Help Chat, before or while ringing", () => {
  for (const info of [refusalInfo("no_agents"), endedInfo("no_agents")]) assert.deepEqual(info, { kind: "noAgent", title: "spUnavailable", body: "supportCallNoAgents" });
  assert.deepEqual(actionsFor("noAgent", { chat: true, canCall: false }), ["chat", "close"]);
});

test("each way a call can finish has its own words, and only a real conversation says how long it was", () => {
  assert.equal(endedInfo("ended", true).body, "spSpoke");
  assert.equal(endedInfo("ended", false).kind, "dropped");
  assert.equal(endedInfo("no_answer").title, "spNoAnswer");
  for (const why of ["failed", "agent_disconnected"]) for (const live of [true, false]) assert.equal(endedInfo(why, live).title, "spDropped");
  assert.equal(refusalInfo(undefined).kind, "failed");
});

test("a call can be placed again only while an agent is free, and chat is never offered while it is off", () => {
  const kinds = ["before", "ended", "noAgent", "noAnswer", "dropped", "failed", "mic"];
  for (const k of kinds) {
    assert.ok(!actionsFor(k, { chat: true, canCall: false }).includes("again"), k);
    assert.ok(!actionsFor(k, { chat: false, canCall: true }).includes("chat"), k);
    assert.ok(actionsFor(k, { chat: false, canCall: false }).length > 0, k);
  }
  assert.deepEqual(actionsFor("dropped", { chat: true, canCall: true }), ["chat", "again"]);
  const text = read("src/i18n/translations.ts");
  for (const end of [refusalInfo("no_agents"), refusalInfo("disabled"), endedInfo("no_answer")]) {
    assert.equal(endBody(end, true), end.body);
    assert.doesNotMatch(new RegExp(`${endBody(end, false)}:\\s*"([^"]*)"`).exec(text)[1], /chat|message/i);
  }
});

test("the call is timed from the real audio connection, not from the arriving track", () => {
  const sheet = read("src/components/SupportCallSheet.tsx");
  const track = sheet.slice(sheet.indexOf("pc.ontrack"), sheet.indexOf("pc.onconnectionstatechange"));
  assert.doesNotMatch(track, /connected|setSeconds/);
  assert.match(sheet, /pc\.connectionState !== "connected"/);
});

test("the call button is there only while an agent is available, and nothing dials a phone", () => {
  const card = read("src/components/SupportCard.tsx");
  assert.match(card, /state === "available" \? \(\s*<LargeButton label=\{t\("hcCallSupport"\)\}/);
  for (const f of ["src/components/SupportCard.tsx", "src/components/SupportCallSheet.tsx", "app/help-center.tsx"]) assert.doesNotMatch(read(f), /tel:|Linking|supportPhone/);
});

test("the donor card does not say its code can be scanned", () => {
  const text = read("src/i18n/translations.ts");
  assert.match(text, /dcQrTitle: "Your Donor QR Code"/);
  assert.doesNotMatch(text, /Scan at the hospital desk|Show this card to hospital staff/);
});
