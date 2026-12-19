// Phase 2: the real useFocusRefresh hook (+ coalescer, focus policy, request-sharing version)
// under real React. Boundaries mocked: expo-router's useFocusEffect only.
//   node --experimental-strip-types --import ./tests/mocks/verify/register.mjs --test tests/phase2Hooks.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { mount, settle, React } from "./mocks/verify/render.mjs";
import { useFocusRefresh } from "../src/hooks/useFocusRefresh.ts";
import { bumpDataVersion, resetRequestSharing } from "../src/api/requestSharing.ts";

const h = React.createElement;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function Probe({ load, min }) {
  globalThis.__probe = useFocusRefresh(load, min);
  return null;
}
function world() {
  resetRequestSharing();
  globalThis.__v = { focusCount: 0, focused: true };
  const log = [];
  const load = async (o) => { log.push(o.fresh ? "fresh" : "normal"); await sleep(15); return true; };
  return { log, load };
}
// A NEW element object each time, otherwise React bails out of the re-render (same element).
const refocus = async (el, m) => { globalThis.__v.focusCount++; await m.rerender(h(el.type, { ...el.props })); await settle(40); };

test("first focus loads once", async () => {
  const { log, load } = world();
  const el = h(Probe, { load, min: 10_000 });
  const m = await mount(el); await settle(60);
  assert.deepEqual(log, ["normal"]);
  await m.unmount();
});

test("quick tab hop with nothing changed does NOT reload", async () => {
  const { log, load } = world();
  const el = h(Probe, { load, min: 10_000 });
  const m = await mount(el); await settle(60);
  await refocus(el, m); await refocus(el, m);
  assert.equal(log.length, 1);
  await m.unmount();
});

test("a mutation or socket event (data version bump) makes the next focus reload", async () => {
  const { log, load } = world();
  const el = h(Probe, { load, min: 10_000 });
  const m = await mount(el); await settle(60);
  bumpDataVersion();
  await refocus(el, m);
  assert.equal(log.length, 2);
  await m.unmount();
});

test("after the interval has passed, focus reloads", async () => {
  const { log, load } = world();
  const el = h(Probe, { load, min: 30 });
  const m = await mount(el); await settle(60);
  await sleep(40); await refocus(el, m);
  assert.equal(log.length, 2);
  await m.unmount();
});

test("a failed load (returns false) is retried on the next focus", async () => {
  resetRequestSharing(); globalThis.__v = { focusCount: 0, focused: true };
  const log = []; let ok = false;
  const load = async () => { log.push("x"); await sleep(5); return ok; };
  const el = h(Probe, { load, min: 10_000 });
  const m = await mount(el); await settle(40);
  ok = true; await refocus(el, m);
  assert.equal(log.length, 2);
  await refocus(el, m);
  assert.equal(log.length, 2, "a good load is not repeated");
  await m.unmount();
});

test("role switch (new loader identity) reloads immediately with the NEW loader", async () => {
  resetRequestSharing(); globalThis.__v = { focusCount: 0, focused: true };
  const seen = [];
  const mk = (name) => async () => { seen.push(name); await sleep(5); return true; };
  const seeker = mk("seeker"), donor = mk("donor");
  const m = await mount(h(Probe, { load: seeker, min: 10_000 })); await settle(40);
  await m.rerender(h(Probe, { load: donor, min: 10_000 })); await settle(40);
  assert.deepEqual(seen, ["seeker", "donor"]);
  await m.unmount();
});

test("pull-to-refresh asks fresh; overlapping asks collapse into one follow-up", async () => {
  const { log, load } = world();
  const el = h(Probe, { load, min: 10_000 });
  const m = await mount(el); await settle(60);
  const a = globalThis.__probe.refresh(true), b = globalThis.__probe.refresh(true), c = globalThis.__probe.refresh();
  await Promise.all([a, b, c]); await settle(10);
  assert.equal(log.length, 3, `1 initial + running + ONE follow-up, got ${log}`);
  assert.equal(log[1], "fresh");
  await m.unmount();
});

test("a socket burst via schedule() is ONE load; unmount cancels a pending one", async () => {
  const { log, load } = world();
  const el = h(Probe, { load, min: 10_000 });
  const m = await mount(el); await settle(60);
  for (let i = 0; i < 8; i++) globalThis.__probe.schedule(20);
  await settle(80);
  assert.equal(log.length, 2);
  globalThis.__probe.schedule(50);
  await m.unmount(); await sleep(90);
  assert.equal(log.length, 2, "nothing runs after unmount");
});

// ---- Phase 3: mount-time load + first-focus load must not duplicate ----
function EnsureProbe({ load }) {
  const api = useFocusRefresh(load, 10_000);
  globalThis.__probe = api;
  React.useEffect(() => { globalThis.__ensured = api.ensure(); }, [api.ensure]);
  return null;
}

test("mount-time ensure() + first-focus load = ONE request (Chats / Calls pattern)", async () => {
  const { log, load } = world();
  const m = await mount(h(EnsureProbe, { load })); await settle(80);
  assert.equal(log.length, 1, `got ${log}`);
  await m.unmount();
});

test("a focus while a load from an OLDER data version is running queues exactly one follow-up", async () => {
  const { log, load } = world();
  const el = h(Probe, { load, min: 10_000 });
  const m = await mount(el);          // load #1 starts now (15 ms)
  bumpDataVersion();                  // something changed while it is in flight
  await refocus(el, m); await settle(60);
  assert.equal(log.length, 2, `got ${log}`);
  await m.unmount();
});
