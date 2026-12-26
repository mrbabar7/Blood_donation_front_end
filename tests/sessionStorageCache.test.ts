// Run with:
//   node --experimental-strip-types --import ./tests/mocks/register.mjs --test tests/sessionStorageCache.test.ts
// Set SESSION_STORAGE_MODULE to point at another copy of sessionStorage.ts to compare
// (used to measure the pre-change module against the current one).
import test from "node:test";
import assert from "node:assert/strict";

const target = process.env.SESSION_STORAGE_MODULE ?? "../src/services/sessionStorage.ts";
const moduleUrl = new URL(target, import.meta.url).href;
// A query string gives a brand-new module instance, i.e. a "just launched app" with an unloaded cache.
let instances = 0;
const freshModule = async (): Promise<any> => import(`${moduleUrl}?instance=${++instances}`);
const ss: any = await freshModule();
const ctl: any = (globalThis as any).__secure;
const HAS_CACHE = typeof ss.warmSessionCache === "function";

function reset() {
  ctl.store.clear();
  ctl.reads = ctl.writes = ctl.deletes = 0;
  ctl.gate = null;
  ctl.failNextRead = false;
}
const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
};

test("MEASUREMENT: 10 sequential token reads hit the Keystore once (cache) instead of 10 times", async () => {
  reset();
  const m = await freshModule();
  ctl.store.set(m.TOKEN_KEY, "tok-1");
  for (let i = 0; i < 10; i++) assert.equal(await m.getAccessToken(), "tok-1");
  console.log(`# keystore reads for 10 getAccessToken(): ${ctl.reads}`);
  assert.equal(ctl.reads, HAS_CACHE ? 1 : 10);
});

test("MEASUREMENT: 6 concurrent first reads (startup) share one Keystore read", { skip: !HAS_CACHE }, async () => {
  reset();
  const m = await freshModule();
  ctl.store.set(m.TOKEN_KEY, "tok-2");
  const all = await Promise.all(Array.from({ length: 6 }, () => m.getAccessToken()));
  assert.deepEqual(all, Array(6).fill("tok-2"));
  assert.equal(ctl.reads, 1);
});

test("saveTokens updates the cache (login / refresh) without another read", { skip: !HAS_CACHE }, async () => {
  reset();
  const m = await freshModule();
  await m.saveTokens({ access: "A", refresh: "R1" });
  assert.equal(await m.getAccessToken(), "A");
  await m.saveTokens({ access: "B", refresh: "R2" }); // a token refresh rotates both
  assert.equal(await m.getAccessToken(), "B");
  assert.equal(ctl.reads, 0, "no Keystore reads at all");
  assert.equal(ctl.store.get(m.TOKEN_KEY), "B", "persisted too");
});

test("clearTokens (logout / dead session) makes the old token unusable at once", { skip: !HAS_CACHE }, async () => {
  reset();
  const m = await freshModule();
  await m.saveTokens({ access: "A", refresh: "R" });
  await m.clearTokens();
  assert.equal(await m.getAccessToken(), null);
  assert.equal(await m.getRefreshToken(), null);
  assert.equal(ctl.store.has(m.TOKEN_KEY), false);
});

test("account switch: user B never sees user A's token", { skip: !HAS_CACHE }, async () => {
  reset();
  const m = await freshModule();
  await m.saveTokens({ access: "tokenA", refresh: "rA" });
  assert.equal(await m.getAccessToken(), "tokenA");
  await m.clearAllCredentials();
  assert.equal(await m.getAccessToken(), null);
  await m.saveTokens({ access: "tokenB", refresh: "rB" });
  assert.equal(await m.getAccessToken(), "tokenB");
});

test("a slow read that started BEFORE a save cannot overwrite the newer token", { skip: !HAS_CACHE }, async () => {
  reset();
  const m = await freshModule();
  ctl.store.set(m.TOKEN_KEY, "OLD");
  const gate = deferred();
  ctl.gate = gate.promise;
  const slow = m.getAccessToken(); // starts reading "OLD", parked on the gate
  ctl.gate = null;
  await m.saveTokens({ access: "NEW", refresh: "R" }); // lands while the read is in flight
  gate.resolve();
  await slow;
  assert.equal(await m.getAccessToken(), "NEW", "cache must hold the newer token");
});

test("a read in flight when the user logs out cannot resurrect the token", { skip: !HAS_CACHE }, async () => {
  reset();
  const m = await freshModule();
  ctl.store.set(m.TOKEN_KEY, "STALE");
  const gate = deferred();
  ctl.gate = gate.promise;
  const slow = m.getAccessToken();
  ctl.gate = null;
  await m.clearTokens();
  gate.resolve();
  await slow;
  assert.equal(await m.getAccessToken(), null);
});

test("a failed Keystore read is not cached: the next call retries", { skip: !HAS_CACHE }, async () => {
  reset();
  const m = await freshModule();
  ctl.store.set(m.TOKEN_KEY, "REAL");
  ctl.failNextRead = true;
  assert.equal(await m.getAccessToken(), null, "failure reads as nothing stored for that call");
  assert.equal(await m.getAccessToken(), "REAL", "and is retried, not remembered");
});

test("refresh token is never cached (it rotates; a stale copy would revoke the session)", async () => {
  reset();
  const m = await freshModule();
  ctl.store.set(m.REFRESH_KEY, "R1");
  assert.equal(await m.getRefreshToken(), "R1");
  ctl.store.set(m.REFRESH_KEY, "R2"); // rotated by another context
  assert.equal(await m.getRefreshToken(), "R2");
});

test("getAccessTokenFresh bypasses and re-syncs the cache", { skip: !HAS_CACHE }, async () => {
  reset();
  const m = await freshModule();
  await m.saveTokens({ access: "X", refresh: "R" });
  ctl.store.set(m.TOKEN_KEY, "Y"); // changed behind the cache's back
  assert.equal(await m.getAccessToken(), "X");
  assert.equal(await m.getAccessTokenFresh(), "Y");
  assert.equal(await m.getAccessToken(), "Y");
});

// ---- "Keep me signed in" off, and a camera or file picker in front of the app ----------------

test("a new start while a picker is open is recognised, once and only for a short time", async () => {
  reset();
  const m = await freshModule();
  await m.setKeepSignedIn(false);
  await m.saveTokens({ access: "a", refresh: "r" });
  let closePicker!: () => void;
  const picked = m.whilePicking(() => new Promise<void>((r) => (closePicker = r)));
  await new Promise((r) => setTimeout(r, 5));
  assert.ok(ctl.store.has(m.PICKING_KEY));

  const relaunched = await freshModule(); // Android closed the app behind the camera
  assert.equal(await relaunched.returnedFromPicker(), true);
  assert.equal(await relaunched.returnedFromPicker(), false, "the next start ends the session as before");

  ctl.store.set(m.PICKING_KEY, String(Date.now() - m.PICKING_LIMIT_MS - 1));
  assert.equal(await relaunched.returnedFromPicker(), false, "too long ago");
  ctl.store.set(m.PICKING_KEY, String(Date.now() + 60_000));
  assert.equal(await relaunched.returnedFromPicker(), false, "a clock set back doesn't extend it");
  closePicker();
  await picked;
});

test("the mark goes when the picker closes, fails, or the person signs out", async () => {
  reset();
  const m = await freshModule();
  await m.setKeepSignedIn(false);
  assert.equal(await m.whilePicking(async () => "file"), "file");
  assert.equal(ctl.store.has(m.PICKING_KEY), false);
  await assert.rejects(m.whilePicking(async () => { throw new Error("no camera"); }), /no camera/);
  assert.equal(ctl.store.has(m.PICKING_KEY), false);
  ctl.store.set(m.PICKING_KEY, String(Date.now()));
  await m.clearAllCredentials();
  assert.equal(await m.returnedFromPicker(), false);
});

test("nothing is marked for someone who stays signed in", async () => {
  reset();
  const m = await freshModule();
  await m.setKeepSignedIn(true);
  let during = true;
  await m.whilePicking(async () => { during = ctl.store.has(m.PICKING_KEY); });
  assert.equal(during, false);
});
