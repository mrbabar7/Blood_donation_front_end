// Donor-search store: the real src/store/donorSearchSlice.ts running against a controllable
// network + a slow AsyncStorage. SLICE_ROOT picks which copy of src/store to load, so the
// same scenarios run against the ORIGINAL code and the new code (see tests/runPhase2.sh).
import test from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import path from "node:path";

const root = process.env.SLICE_ROOT ? path.resolve(process.env.SLICE_ROOT) : path.resolve("src/store");
const slice = await import(pathToFileURL(path.join(root, "donorSearchSlice.ts")).href);
const logic = await import(pathToFileURL(path.join(root, "donorSearchLogic.ts")).href);
const { makeStore } = await import(new URL("./mocks/store/rtk.mjs", import.meta.url).href);
const storage = (await import(new URL("./mocks/store/asyncStorage.mjs", import.meta.url).href)).default;
const T = globalThis.__t;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FILTERS = { ...logic.EMPTY_FILTERS, bloodGroups: ["A+"] };
const KEY = logic.donorQueryKey(FILTERS);

// The slice persists the first page fire-and-forget; let the previous test's write land (and
// be wiped) before the next one seeds storage, or it would overwrite the seeded cache.
async function setup({ storageDelay = 0, netDelay = 0, cacheAgeMs = null } = {}) {
  await sleep((T.storageDelay ?? 0) * 4 + 30);
  Object.assign(T, { storageDelay, netDelay, netStarts: [], netDone: [], netAborted: [] });
  storage.__mem.clear();
  if (cacheAgeMs != null) {
    storage.__mem.set("donor_search_first_page_v1", JSON.stringify({
      v: 1, ownerId: "u1",
      entries: { [KEY]: { items: [{ _id: "cached1" }], nextCursor: null, hasMore: false, savedAt: Date.now() - cacheAgeMs } },
    }));
  }
  const store = makeStore(slice.default);
  store.dispatch(slice.sessionChanged("u1"));
  return store;
}
const ids = (s) => s.getState().donorSearch.items.map((i) => i._id);
const stamp = () => performance.now();

test("miss: the network request starts at once, not after the cache read", async () => {
  const store = await setup({ storageDelay: 150, netDelay: 100 });
  const t0 = stamp();
  await store.dispatch(slice.openDonorSearch(FILTERS));
  const start = T.netStarts[0] - t0, end = stamp() - t0;
  console.log(`# MEASURE miss: request started at ${start.toFixed(0)} ms, rows on screen at ${end.toFixed(0)} ms`);
  assert.deepEqual(ids(store), ["net1", "net2"]);
  assert.equal(store.getState().donorSearch.status, "success");
  assert.equal(T.netStarts.length, 1);
  if (process.env.EXPECT === "new") assert.ok(start < 40, `request started after ${start}ms`);
});

test("stale cache: cached rows show first, the running request replaces them", async () => {
  const store = await setup({ storageDelay: 150, netDelay: 400, cacheAgeMs: 120_000 });
  const t0 = stamp();
  const p = store.dispatch(slice.openDonorSearch(FILTERS));
  await sleep(230);
  assert.deepEqual(ids(store), ["cached1"], "cached rows visible before the network answers");
  assert.ok(["success", "refreshing"].includes(store.getState().donorSearch.status));
  await p;
  const total = stamp() - t0;
  console.log(`# MEASURE stale: request started at ${(T.netStarts[0] - t0).toFixed(0)} ms, final rows at ${total.toFixed(0)} ms`);
  assert.deepEqual(ids(store), ["net1", "net2"]);
  assert.equal(store.getState().donorSearch.status, "success");
  assert.equal(store.getState().donorSearch.fromCache, false);
  assert.equal(T.netStarts.length, 1, "exactly one request");
});

test("fresh cache (< 30 s): served from cache, no request completes, nothing left loading", async () => {
  const store = await setup({ storageDelay: 50, netDelay: 300, cacheAgeMs: 5_000 });
  await store.dispatch(slice.openDonorSearch(FILTERS));
  await sleep(400);
  const s = store.getState().donorSearch;
  assert.deepEqual(ids(store), ["cached1"]);
  assert.equal(T.netDone.length, 0, "no request ran to completion");
  assert.equal(s.status, "success");
  assert.equal(s.fromCache, true);
  assert.equal(s.activeRequestId, null);
  // and a repeated open does not start anything either
  await store.dispatch(slice.openDonorSearch(FILTERS));
  await sleep(50);
  assert.equal(T.netDone.length, 0);
});

test("repeated open while the first request is running starts no second request", async () => {
  const store = await setup({ storageDelay: 100, netDelay: 300, cacheAgeMs: 120_000 });
  const first = store.dispatch(slice.openDonorSearch(FILTERS));
  await sleep(160); // cache hydrated, network still running
  await store.dispatch(slice.openDonorSearch(FILTERS));
  await first;
  assert.equal(T.netStarts.length, 1);
  assert.deepEqual(ids(store), ["net1", "net2"]);
});

test("changing the filters mid-flight: the superseded response is not applied", async () => {
  const store = await setup({ storageDelay: 60, netDelay: 200 });
  const other = { ...FILTERS, bloodGroups: ["O-"] };
  const first = store.dispatch(slice.openDonorSearch(FILTERS));
  await sleep(20);
  const second = store.dispatch(slice.openDonorSearch(other));
  await Promise.all([first, second]);
  const s = store.getState().donorSearch;
  assert.equal(s.queryKey, logic.donorQueryKey(other));
  assert.equal(s.status, "success");
  assert.deepEqual(ids(store), ["net1", "net2"]);
});

test("pull-to-refresh (force) always requests and keeps rows meanwhile", async () => {
  const store = await setup({ netDelay: 100 });
  await store.dispatch(slice.openDonorSearch(FILTERS));
  const before = T.netStarts.length;
  const p = store.dispatch(slice.openDonorSearch(FILTERS, { force: true }));
  assert.deepEqual(ids(store), ["net1", "net2"]);
  await p;
  assert.equal(T.netStarts.length, before + 1);
});
