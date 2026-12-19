// Run with:  node --experimental-strip-types --test tests/iceServers.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { resolveIceServers, loadIceServers } from "../src/services/iceServers.ts";

const FALLBACK = [{ urls: "stun:fallback.example.com:19302" }];
const GOOD = [
  { urls: ["stun:stun.l.google.com:19302"] },
  { urls: ["turn:t.example.com:3478"], username: "1:u", credential: "abc" },
];

test("uses the server's ICE servers when valid", () => {
  assert.deepEqual(resolveIceServers(GOOD, FALLBACK), GOOD);
});

test("falls back on missing / malformed / empty answers", () => {
  for (const bad of [undefined, null, "x", {}, [], [{}], [{ urls: 5 }], [{ urls: ["http://evil"] }]]) {
    assert.deepEqual(resolveIceServers(bad, FALLBACK), FALLBACK);
  }
});

test("a TURN entry without credentials is dropped, valid STUN is kept", () => {
  const out = resolveIceServers([{ urls: "turn:t:3478" }, { urls: "stun:s:19302" }], FALLBACK);
  assert.deepEqual(out, [{ urls: "stun:s:19302" }]);
});

test("loadIceServers: success, request failure and timeout never throw", async () => {
  assert.deepEqual(await loadIceServers(async () => ({ data: { iceServers: GOOD } }), FALLBACK), GOOD);
  assert.deepEqual(await loadIceServers(async () => { throw new Error("offline"); }, FALLBACK), FALLBACK);
  const slow = () => new Promise<any>((r) => setTimeout(() => r({ data: { iceServers: GOOD } }), 200));
  assert.deepEqual(await loadIceServers(slow, FALLBACK, 20), FALLBACK);
});
