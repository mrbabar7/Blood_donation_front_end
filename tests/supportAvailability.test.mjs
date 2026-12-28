// Support availability in the app: what each answer, change and lost connection shows.
// Run: npx tsx --test tests/supportAvailability.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ANSWER_MS, RECHECK_MS, supportState, watchSupport } from "../src/utils/supportAvailability.ts";
import { endedInfo, refusalInfo } from "../src/utils/supportCallLogic.ts";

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
  for (const info of [refusalInfo("no_agents"), endedInfo("no_agents")]) assert.deepEqual(info, { key: "supportCallNoAgents", offerChat: true, title: "spUnavailable" });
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
