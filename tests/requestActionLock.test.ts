// Run with:  node --experimental-strip-types --test tests/requestActionLock.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { createRequestLock, runLocked, rowButtonState } from "../src/utils/requestActionLock.ts";

const deferred = () => {
  let resolve!: (v?: any) => void, reject!: (e?: any) => void;
  const promise = new Promise((res, rej) => ((resolve = res), (reject = rej)));
  return { promise, resolve, reject };
};

test("rapid double tap on the same request produces ONE call", async () => {
  const lock = createRequestLock();
  let calls = 0;
  const d = deferred();
  const task = () => (calls++, d.promise);
  const a = runLocked(lock, "r1", "accept", task);
  const b = runLocked(lock, "r1", "accept", task); // same frame, before any re-render
  const c = runLocked(lock, "r1", "reject", task); // other button of the same row
  d.resolve("ok");
  const results = await Promise.all([a, b, c]);
  assert.equal(calls, 1);
  assert.deepEqual(results.map((r) => r.started), [true, false, false]);
});

test("different requests run independently (one row never blocks another)", async () => {
  const lock = createRequestLock();
  const d1 = deferred();
  const d2 = deferred();
  const a = runLocked(lock, "r1", "accept", () => d1.promise);
  const b = runLocked(lock, "r2", "reject", () => d2.promise);
  assert.deepEqual(lock.snapshot(), { r1: "accept", r2: "reject" });
  d2.resolve();
  await b;
  assert.deepEqual(lock.snapshot(), { r1: "accept" });
  d1.resolve();
  await a;
  assert.deepEqual(lock.snapshot(), {});
});

test("failure returns the error, releases the lock, and allows an immediate retry", async () => {
  const lock = createRequestLock();
  const fail = await runLocked(lock, "r1", "accept", async () => {
    throw new Error("boom");
  });
  assert.equal(fail.started && !fail.ok, true);
  assert.equal(lock.current("r1"), undefined);
  const retry = await runLocked(lock, "r1", "accept", async () => "fine");
  assert.deepEqual(retry, { started: true, ok: true, value: "fine" });
});

test("success releases the lock too, and onChange fires on acquire and release", async () => {
  const lock = createRequestLock();
  const seen: Array<Record<string, string>> = [];
  await runLocked(lock, "r1", "reject", async () => 1, () => seen.push(lock.snapshot()));
  assert.deepEqual(seen, [{ r1: "reject" }, {}]);
});

test("clear() on unmount drops every in-flight entry", async () => {
  const lock = createRequestLock();
  runLocked(lock, "r1", "accept", () => new Promise(() => {}));
  lock.clear();
  assert.deepEqual(lock.snapshot(), {});
});

test("row button state: spinner only on the active button; both buttons disabled", () => {
  assert.deepEqual(rowButtonState("accept", "accept"), { loading: true, disabled: true });
  assert.deepEqual(rowButtonState("accept", "reject"), { loading: false, disabled: true });
  assert.deepEqual(rowButtonState("reject", "reject"), { loading: true, disabled: true });
  assert.deepEqual(rowButtonState("reject", "accept"), { loading: false, disabled: true });
  assert.deepEqual(rowButtonState(undefined, "accept"), { loading: false, disabled: false });
});

test("an empty id never acquires the lock", async () => {
  const lock = createRequestLock();
  assert.equal((await runLocked(lock, "", "accept", async () => 1)).started, false);
});
