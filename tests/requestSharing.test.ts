import test from "node:test";
import assert from "node:assert/strict";
import { bumpDataVersion, getDataVersion, onRequestSent, onServerEvent, resetRequestSharing, shareRequest, ttlCached } from "../src/api/requestSharing.ts";

const deferred = <T,>() => { let resolve!: (v: T) => void, reject!: (e: unknown) => void; const promise = new Promise<T>((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };

test("simultaneous callers share ONE request", async () => {
  resetRequestSharing();
  let calls = 0; const d = deferred<string>();
  const start = () => { calls++; return d.promise; };
  const a = shareRequest("k", start), b = shareRequest("k", start), c = shareRequest("k", start);
  d.resolve("data");
  assert.deepEqual(await Promise.all([a, b, c]), ["data", "data", "data"]);
  assert.equal(calls, 1);
});

test("a finished response is reused only inside the grace window", async () => {
  resetRequestSharing();
  let calls = 0, t = 1000; const now = () => t;
  const start = async () => ++calls;
  await shareRequest("k", start, { now, graceMs: 1000 });
  t = 1600; assert.equal(await shareRequest("k", start, { now, graceMs: 1000 }), 1);
  t = 2500; assert.equal(await shareRequest("k", start, { now, graceMs: 1000 }), 2);
});

test("fresh:true never joins an existing request", async () => {
  resetRequestSharing();
  let calls = 0; const d = deferred<number>();
  const slow = shareRequest("k", () => { calls++; return d.promise; });
  const forced = shareRequest("k", async () => { calls++; return 99; }, { fresh: true });
  assert.equal(await forced, 99); d.resolve(1); await slow;
  assert.equal(calls, 2);
});

test("a mutation sent after a request started stops later callers joining it", async () => {
  resetRequestSharing();
  let calls = 0; const d = deferred<string>();
  const before = shareRequest("k", () => { calls++; return d.promise; });
  onRequestSent("POST");                       // e.g. cancel / rate / notify
  const after = shareRequest("k", async () => { calls++; return "post-mutation"; });
  assert.equal(await after, "post-mutation");
  d.resolve("pre-mutation"); assert.equal(await before, "pre-mutation");
  assert.equal(calls, 2);
});

test("GET requests do not invalidate; every mutating verb does", () => {
  resetRequestSharing(); const v = getDataVersion();
  onRequestSent("get"); onRequestSent(undefined); assert.equal(getDataVersion(), v);
  for (const m of ["post", "PUT", "patch", "Delete"]) { const x = getDataVersion(); onRequestSent(m); assert.equal(getDataVersion(), x + 1, m); }
});

test("request-related socket events invalidate, unrelated ones do not", () => {
  resetRequestSharing(); const v = getDataVersion();
  onServerEvent("typing"); onServerEvent("call:history:update"); assert.equal(getDataVersion(), v);
  onServerEvent("chat_message"); assert.equal(getDataVersion(), v + 1, "the conversation list changed");
  onServerEvent("blood_request_status_updated"); assert.equal(getDataVersion(), v + 2);
  onServerEvent("new_blood_request_received"); assert.equal(getDataVersion(), v + 3);
});

test("a result started before a socket event is not served after it", async () => {
  resetRequestSharing(); let calls = 0;
  await shareRequest("k", async () => ++calls);
  onServerEvent("blood_request_status_updated");
  assert.equal(await shareRequest("k", async () => ++calls), 2);
});

test("failures are never cached or shared forward", async () => {
  resetRequestSharing(); let calls = 0;
  await assert.rejects(shareRequest("k", async () => { calls++; throw new Error("net"); }));
  assert.equal(await shareRequest("k", async () => ++calls), 2);
});

test("different keys (e.g. donor statuses) do not mix", async () => {
  resetRequestSharing();
  assert.equal(await shareRequest("donor:pending", async () => "p"), "p");
  assert.equal(await shareRequest("donor:completed", async () => "c"), "c");
});

test("account change drops everything", async () => {
  resetRequestSharing(); let calls = 0;
  await shareRequest("k", async () => ++calls);
  resetRequestSharing();
  assert.equal(await shareRequest("k", async () => ++calls), 2);
});

test("ttlCached: one call inside the TTL, refetch after, failure not cached", async () => {
  let t = 0, calls = 0; const now = () => t;
  assert.equal(await ttlCached("regions-t", 1000, async () => ++calls, now), 1);
  t = 500; assert.equal(await ttlCached("regions-t", 1000, async () => ++calls, now), 1);
  t = 1500; assert.equal(await ttlCached("regions-t", 1000, async () => ++calls, now), 2);
  await assert.rejects(ttlCached("regions-f", 1000, async () => { throw new Error("x"); }, now));
  assert.equal(await ttlCached("regions-f", 1000, async () => "ok", now), "ok");
});

test("bumpDataVersion exists for reconnects", () => { const v = getDataVersion(); bumpDataVersion(); assert.equal(getDataVersion(), v + 1); });

test("notify-then-list race: a list read while the POST is in flight is not served after the POST completes", async () => {
  resetRequestSharing();
  // Sequence the API client now produces: bump when the POST is SENT and again when it COMPLETES.
  onRequestSent("POST");                                   // POST /seeker/send-request sent
  const stale = deferred<string>();
  const during = shareRequest("seeker:my-requests:30", () => stale.promise); // e.g. tab-count/focus refresh mid-flight
  stale.resolve("list WITHOUT the new request");           // server answered before the POST committed
  await during;
  onRequestSent("POST");                                   // POST finished (server has committed)
  const after = await shareRequest("seeker:my-requests:30", async () => "list WITH the new request");
  assert.equal(after, "list WITH the new request");
});

test("without the completion bump the stale in-flight list WOULD be reused (documents the defect)", async () => {
  resetRequestSharing();
  onRequestSent("POST");
  const stale = deferred<string>();
  const during = shareRequest("k", () => stale.promise);
  stale.resolve("stale"); await during;
  // no second onRequestSent here = the old behaviour
  assert.equal(await shareRequest("k", async () => "fresh"), "stale");
});
