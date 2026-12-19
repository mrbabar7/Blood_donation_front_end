// Run with:  node --experimental-strip-types --test tests/callNotificationLogic.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  parseCallSignal,
  notificationIdForCall,
  isLocallyExpired,
  ringLifetimeMs,
  evaluateRing,
  parsePending,
  serializePending,
  isPendingStale,
  missedCallRoute,
  decideCallTap,
  parseMissedParams,
  shouldRaiseNotification,
  lateActionMessageKey,
  RING_WINDOW_MS,
} from "../src/services/callNotificationLogic.ts";

const CALL = "64b7f0a1c2d3e4f5a6b7c8d9";
const CALLER = "64b7f0a1c2d3e4f5a6b7c8da";
const base = { type: "INCOMING_CALL", callId: CALL, requestId: "req1", callerId: CALLER, callerName: "Ali", expiresAt: "2026-10-17T10:00:45.000Z" };

test("parses a valid incoming_call signal and rejects malformed ones", () => {
  const sig = parseCallSignal(base);
  assert.equal(sig?.kind, "INCOMING_CALL");
  assert.equal((sig as any).expiresAt, Date.parse("2026-10-17T10:00:45.000Z"));
  assert.equal(parseCallSignal({ ...base, callId: "nope" }), null);
  assert.equal(parseCallSignal({ ...base, callerId: "" }), null);
  assert.equal(parseCallSignal({ type: "chat", chatRoomId: "x" }), null);
  assert.equal(parseCallSignal(null), null);
});

test("one notification id per call => duplicate pushes replace, not stack", () => {
  assert.equal(notificationIdForCall(CALL), notificationIdForCall(CALL));
  assert.notEqual(notificationIdForCall(CALL), notificationIdForCall(CALLER));
});

test("server verdict is authoritative; local expiry is only the offline fallback", () => {
  const now = Date.parse("2026-10-17T10:00:10.000Z");
  const exp = Date.parse("2026-10-17T10:00:45.000Z");
  assert.deepEqual(evaluateRing({ server: { ringing: true, remainingMs: 35_000 }, expiresAt: exp, now }), { ok: true, remainingMs: 35_000, source: "server" });
  // server says dead even though the (skewed) local clock thinks it is fine
  assert.deepEqual(evaluateRing({ server: { ringing: false, remainingMs: 0 }, expiresAt: exp, now }), { ok: false, reason: "not_ringing" });
  assert.deepEqual(evaluateRing({ server: { ringing: true, remainingMs: 500 }, expiresAt: exp, now }), { ok: false, reason: "too_late" });
  // offline: fall back to payload expiry, fail-open when unknown
  assert.equal(evaluateRing({ server: null, expiresAt: exp, now }).ok, true);
  assert.deepEqual(evaluateRing({ server: null, expiresAt: exp, now: exp + 10_000 }), { ok: false, reason: "expired" });
  assert.equal(evaluateRing({ server: null, expiresAt: null, now }).ok, true);
});

test("stale incoming_call (after the 45s ring window) is never shown as a live ring", () => {
  const exp = Date.parse("2026-10-17T10:00:45.000Z");
  assert.equal(isLocallyExpired(exp, exp + 6_000), true);
  assert.equal(isLocallyExpired(exp, exp - 1_000), false);
  assert.equal(evaluateRing({ server: null, expiresAt: exp, now: exp + 20_000 }).ok, false);
});

test("ring lifetime follows the server's remaining time, capped at the 45s window", () => {
  assert.equal(ringLifetimeMs({ serverRemainingMs: 30_000, expiresAt: null, now: 0 }), 30_000);
  assert.equal(ringLifetimeMs({ serverRemainingMs: 999_999, expiresAt: null, now: 0 }), RING_WINDOW_MS);
  assert.equal(ringLifetimeMs({ expiresAt: 20_000, now: 5_000 }), 15_000);
  assert.equal(ringLifetimeMs({ expiresAt: 1_000, now: 5_000 }), 0);
});

test("pending accept survives a process kill and goes stale after 2 minutes", () => {
  const p = { action: "accept" as const, callId: CALL, requestId: "req1", callerId: CALLER, callerName: "Ali", expiresAt: 123, createdAt: 1_000 };
  assert.deepEqual(parsePending(serializePending(p)), p);
  assert.equal(parsePending("garbage"), null);
  assert.equal(parsePending(JSON.stringify({ ...p, action: "hack" })), null);
  assert.equal(isPendingStale(p, 1_000 + 119_000), false);
  assert.equal(isPendingStale(p, 1_000 + 121_000), true);
});

test("MISSED_CALL tap routes to Call History with missed context — never the call screen", () => {
  const raw = { type: "MISSED_CALL", callerId: CALLER, callerName: "Ali", timestamp: "2026-10-17T10:00:45.000Z", callId: CALL, requestId: "req1", link: "/call/req1" };
  const d = decideCallTap(raw);
  assert.equal(d.type, "missed");
  if (d.type !== "missed") return;
  assert.equal(d.route.pathname, "/call-history");
  assert.equal(d.route.params.missed, "1");
  assert.equal(d.route.params.callerId, CALLER);
  assert.equal(d.route.params.callerName, "Ali");
  assert.ok(!JSON.stringify(d.route).includes("/call/"));
  // even a hostile payload with a call link cannot produce a call route
  assert.ok(!JSON.stringify(missedCallRoute(parseCallSignal(raw) as any)).includes("[requestId]"));
});

test("history screen reads the missed context back from the route params", () => {
  const route = missedCallRoute(parseCallSignal({ type: "MISSED_CALL", callerId: CALLER, callerName: "Ali", callId: CALL, requestId: "req1", timestamp: "t" }) as any);
  const banner = parseMissedParams(route.params);
  assert.equal(banner?.callerId, CALLER);
  assert.equal(banner?.callerName, "Ali");
  assert.equal(parseMissedParams({}), null);
  assert.equal(parseMissedParams({ missed: "1", callerId: "bad" }), null);
});

test("tapping an incoming_call notification re-validates instead of opening the call screen", () => {
  assert.equal(decideCallTap(base).type, "incoming");
  assert.equal(decideCallTap({ type: "CALL_CANCELLED", callId: CALL }).type, "ignore");
  assert.equal(decideCallTap({ type: "chat" }).type, "ignore");
});

test("foreground: socket overlay owns the ring, so no notification is raised (no double ring)", () => {
  assert.equal(shouldRaiseNotification("active"), false);
  assert.equal(shouldRaiseNotification("background"), true);
  assert.equal(shouldRaiseNotification("inactive"), true);
});

test("late-action error codes map to a user message", () => {
  assert.equal(lateActionMessageKey("CALL_EXPIRED"), "callMissedBody");
  assert.equal(lateActionMessageKey("CALL_NOT_RINGING"), "callEndedBody");
  assert.equal(lateActionMessageKey(undefined), "callUnavailableBody");
});
