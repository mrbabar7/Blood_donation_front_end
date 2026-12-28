// Calls without a server: how a call reads, what the alerts checklist shows, the texts, and the audio connection.
// Run: node --experimental-strip-types --import ./tests/mocks/calls/register.mjs --test tests/calls.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { alertRows, alertsNeedLook } from "../src/calls/alerts.ts";
import { byDay, isMissed, lookOf } from "../src/calls/history.ts";
import { Peer, type Signal } from "../src/calls/peer.ts";
import { callClock, canCallAgain, closesItself, endOf, refusalOf, supportEndOf } from "../src/calls/types.ts";
import { autoStartSteps, callAlertsTexts } from "../src/i18n/callAlertsTranslations.ts";
import { callTexts } from "../src/i18n/callTranslations.ts";
import { FakeConnection, connections, cut, microphone, net } from "./mocks/calls/fakeRtc.mjs";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("a call that nobody answered is \"No answer\" to the caller and only \"over\" to the phone that was too late", () => {
  assert.equal(endOf({ endReason: "expired", status: "missed", role: "caller" }), "no_answer");
  assert.equal(endOf({ endReason: "expired", status: "missed", role: "callee" }), "over");
  assert.equal(endOf({ endReason: "caller_cancelled", status: "missed", role: "callee" }), "cancelled");
  assert.equal(endOf({ endReason: null, status: "rejected", role: "caller" }), "declined");
  assert.equal(refusalOf("ANSWERED_ELSEWHERE"), "elsewhere");
  assert.equal(refusalOf("something new"), "failed");
  assert.equal(supportEndOf("agent_disconnected", true), "connection_lost");
  assert.equal(supportEndOf(undefined, true), "ended");
  assert.deepEqual([0, 7, 765, 3723].map(callClock), ["0:00", "0:07", "12:45", "1:02:03"]);
});

test("every way a call ends has its words, in both languages, and never offers a call that can't work", () => {
  const ends = ["ended", "cancelled", "declined", "no_answer", "busy", "in_call", "over", "elsewhere", "not_connected", "connection_lost", "microphone", "offline", "not_allowed", "account_deleted", "too_many", "failed", "no_agents", "support_off"] as const;
  for (const e of ends) for (const lang of ["en", "ur"] as const) assert.ok(callTexts[lang][`end_${e}`], `${lang} ${e}`);
  for (const e of ["microphone", "not_allowed", "account_deleted", "in_call", "too_many", "support_off", "no_agents"] as const) assert.equal(canCallAgain(e), false, e);
  assert.ok(closesItself("ended") && !closesItself("no_answer"));
});

test("the call texts are the same set in Urdu, with the same names and numbers in them", () => {
  const parts = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  for (const texts of [callTexts, callAlertsTexts]) {
    const [en, ur] = [texts.en, texts.ur] as Record<string, string>[];
    assert.deepEqual(Object.keys(ur).sort(), Object.keys(en).sort());
    for (const k of Object.keys(en)) {
      assert.ok(ur[k].trim() && en[k].trim(), k);
      assert.equal(parts(ur[k]), parts(en[k]), k);
      if (en[k].length > 12) assert.notEqual(ur[k], en[k], k);
    }
  }
});

test("the Calls list tells answered, missed, declined and failed calls apart", () => {
  const look = (direction: any, outcome: any) => lookOf({ direction, outcome });
  assert.deepEqual([look("incoming", "answered").mark, look("outgoing", "answered").mark], ["in", "out"]);
  assert.equal(look("incoming", "missed").tone, "missed");
  assert.notEqual(look("incoming", "declined").label, look("outgoing", "declined").label);
  assert.equal(isMissed({ direction: "incoming", outcome: "busy" }), true, "called while on another call");
  for (const outcome of ["busy", "no_answer", "cancelled", "failed", "declined"] as const) assert.equal(isMissed({ direction: "outgoing", outcome }), false, outcome);
  const now = new Date(2026, 11, 28, 0, 30);
  const at = (d: Date) => ({ createdAt: d.toISOString() }) as any;
  const days = byDay([at(new Date(2026, 11, 28, 0, 10)), at(new Date(2026, 11, 27, 23, 50)), at(new Date(2026, 11, 27, 1, 0)), at(new Date(2026, 10, 2))], now);
  assert.deepEqual(days.map((d) => [d.daysAgo, d.data.length]), [[0, 1], [1, 2], [56, 1]]);
});

test("the checklist asks only for what this phone has, and separates needed from optional", () => {
  const phone = { brand: "infinix", notifications: true, callChannel: true, fullScreen: false, battery: false, autoStart: true, popups: false } as const;
  const rows = alertRows({ notifications: true, microphone: false, bluetooth: false, androidApi: 34, phone });
  assert.deepEqual(rows.needed.map((r) => `${r.item} ${r.state}`), ["notifications on", "microphone off", "fullScreen off"]);
  assert.deepEqual(rows.optional.map((r) => `${r.item} ${r.state}`), ["battery off", "autoStart unknown", "bluetooth off"]);
  const old = alertRows({ notifications: true, microphone: true, bluetooth: null, androidApi: 30, phone: { ...phone, brand: "samsung", autoStart: false, fullScreen: true, callChannel: false } });
  assert.deepEqual(old.needed.map((r) => r.item), ["notifications", "callChannel", "microphone"]);
  assert.deepEqual(old.optional.map((r) => r.item), ["battery"]);
  assert.deepEqual(alertRows({ notifications: true, microphone: true, bluetooth: null, androidApi: 0, phone: null }).optional, [], "nothing of Android on an iPhone");
  for (const brand of ["xiaomi", "oppo", "realme", "vivo", "infinix", "tecno", "huawei"] as const) assert.ok(autoStartSteps[brand]?.en && autoStartSteps[brand]?.ur, brand);
  assert.equal(alertsNeedLook(false, null), true);
  assert.equal(alertsNeedLook(true, { ...phone, fullScreen: true, autoStart: false }), false);
  assert.ok(!/guarantee|always ring[^s]/i.test(Object.values(callAlertsTexts.en).join(" ")));
});

// ---- the audio connection ----------------------------------------------------------------------------------

/** Two ends of a call. `lose` says which messages never arrive. */
function talk(t: any, lose: (from: "a" | "b", s: Signal, nth: number) => boolean = () => false) {
  net.up = true;
  connections.length = 0;
  const log: string[] = [];
  const ends: Record<string, Peer> = {};
  let nth = 0;
  const end = (me: "a" | "b", other: "a" | "b") => new Peer({
    offers: me === "a", create: () => new FakeConnection(), stream: microphone(),
    send: (s) => { if (!lose(me, s, ++nth)) setTimeout(() => ends[other]?.receive(s), 1); },
    onConnected: () => log.push(`${me} up`), onDropped: () => log.push(`${me} down`),
    onMuted: (m) => log.push(`${me} hears muted ${m}`), onSilent: () => {},
  });
  ends.a = end("a", "b");
  ends.b = end("b", "a");
  t.after(() => { ends.a.close(); ends.b.close(); });
  return { a: ends.a, b: ends.b, log };
}

test("two phones connect once, however often both are told to begin", async (t) => {
  const { a, b, log } = talk(t);
  for (let i = 0; i < 3; i += 1) { a.begin(); b.begin(); }
  await wait(60);
  assert.deepEqual(log.sort(), ["a up", "b up"]);
  a.receive({ type: "status", muted: true });
  assert.equal(log.at(-1), "a hears muted true");
});

test("a lost offer is sent again, and a lost answer is repeated", async (t) => {
  const seen = new Set<string>();
  const { a, b, log } = talk(t, (_, s) => (s.type === "offer" || s.type === "answer") && !seen.has(s.type) && !!seen.add(s.type));
  a.begin();
  b.begin();
  await wait(200);
  assert.deepEqual(log, []);
  await wait(6200);
  assert.deepEqual(log.sort(), ["a up", "b up"]);
});

test("after the network was gone the same call connects again", async (t) => {
  const { a, b, log } = talk(t);
  a.begin();
  b.begin();
  await wait(60);
  net.up = false;
  cut();
  assert.deepEqual(log.slice(2).sort(), ["a down", "b down"]);
  net.up = true;
  await wait(2800);
  assert.deepEqual(log.slice(4).sort(), ["a up", "b up"]);
  assert.equal(connections.length, 2, "on the same connection, not a new one");
});
