// Run with: node --experimental-strip-types --test tests/pressLock.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { createPressLock } from "../src/utils/pressLock.ts";

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

test("two taps in the same frame start only one async action", async () => {
  const lock = createPressLock(20);
  let calls = 0;
  let done!: () => void;
  const work = () => { calls++; return new Promise<void>((r) => (done = r)); };
  assert.equal(lock.run(work), true);
  assert.equal(lock.run(work), false);
  assert.equal(lock.run(work), false);
  assert.equal(calls, 1);
  done();
  await tick();
  assert.equal(lock.run(work), true, "released after the promise resolves");
  assert.equal(calls, 2);
  lock.dispose();
});

test("a rejected action releases the lock (button can never stay dead) and the error is reported, not hidden", async () => {
  const lock = createPressLock(20);
  const warned: unknown[][] = [];
  const orig = console.warn;
  console.warn = (...a: unknown[]) => { warned.push(a); };
  try {
    assert.equal(lock.run(() => Promise.reject(new Error("boom"))), true);
    await tick(5);
  } finally {
    console.warn = orig;
  }
  assert.equal(lock.locked, false);
  assert.equal(warned.length, 1);
  assert.match(String((warned[0][1] as Error).message), /boom/);
  lock.dispose();
});

test("a synchronous throw releases the lock and rethrows", () => {
  const lock = createPressLock(20);
  assert.throws(() => lock.run(() => { throw new Error("sync"); }), /sync/);
  assert.equal(lock.locked, false);
  lock.dispose();
});

test("a synchronous action (e.g. navigation) swallows double taps for syncMs then releases", async () => {
  const lock = createPressLock(30);
  let calls = 0;
  lock.run(() => { calls++; });
  lock.run(() => { calls++; });
  assert.equal(calls, 1);
  await tick(50);
  lock.run(() => { calls++; });
  assert.equal(calls, 2);
  lock.dispose();
});
