import test from "node:test";
import assert from "node:assert/strict";
import { createCoalescer } from "../src/utils/coalescer.ts";

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

test("many asks during one load cost exactly ONE follow-up load, never overlapping", async () => {
  let running = 0, maxRunning = 0, calls = 0;
  const c = createCoalescer(async () => { calls++; running++; maxRunning = Math.max(maxRunning, running); await tick(20); running--; });
  const all = [c.run(), c.run(), c.run(), c.run()];
  await Promise.all(all);
  assert.equal(calls, 2);
  assert.equal(maxRunning, 1);
  assert.equal(c.isRunning(), false);
});

test("a single ask is a single load", async () => {
  let calls = 0; const c = createCoalescer(async () => { calls++; });
  await c.run(); await c.run(); assert.equal(calls, 2);
});

test("the follow-up starts only after the earlier response arrived (no out-of-order overwrite)", async () => {
  const log: string[] = []; let n = 0;
  const c = createCoalescer(async () => { const id = ++n; log.push(`start${id}`); await tick(10); log.push(`end${id}`); });
  const p = c.run(); c.run(); await p;
  assert.deepEqual(log, ["start1", "end1", "start2", "end2"]);
});

test("a throwing loader does not wedge the queue", async () => {
  let calls = 0; const c = createCoalescer(async () => { calls++; if (calls === 1) throw new Error("boom"); });
  await c.run(); await c.run(); assert.equal(calls, 2);
});

test("schedule() turns a burst into one load; cancel() drops it", async () => {
  let calls = 0; const c = createCoalescer(async () => { calls++; }, 15);
  for (let i = 0; i < 6; i++) c.schedule();
  await tick(60); assert.equal(calls, 1);
  c.schedule(); c.cancel(); await tick(40); assert.equal(calls, 1);
});

test("join() waits for a running load without queueing another; starts one when idle", async () => {
  let calls = 0; const c = createCoalescer(async () => { calls++; await tick(15); });
  const a = c.run(); const b = c.join(); const d = c.join();
  await Promise.all([a, b, d]);
  assert.equal(calls, 1);
  await c.join(); assert.equal(calls, 2);
});
