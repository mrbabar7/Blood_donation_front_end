// One paged donor list for every screen that finds donors: no repeated requests, no
// duplicates, cancelled searches, and pages read on demand.
// Run: node --experimental-strip-types --import ./tests/mocks/chat/register.mjs --test tests/donorPager.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createDonorPager, DONOR_PAGE, FILL_PAGES } from "../src/utils/donorPager.ts";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const ids = (s) => s.donors.map((x) => x._id).join("");
const tick = () => new Promise((r) => setTimeout(r, 0));

/** A server with the donors a, b, c ... answered when the test says so. */
function server(all, size = 2) {
  const calls = [];
  const fetchDonors = (cursor, signal) =>
    new Promise((resolve, reject) => {
      const from = Number(cursor ?? 0);
      calls.push({
        cursor,
        signal,
        answer: (over) => resolve({ donors: [...all].slice(from, from + size).map((x) => ({ _id: x })), nextCursor: from + size < all.length ? String(from + size) : null, total: cursor ? null : all.length, ...over }),
        fail: (code) => reject(Object.assign(new Error("x"), code ? { response: { data: { code } } } : {})),
      });
    });
  return { calls, fetchDonors };
}
async function started(all, size) {
  const s = server(all, size);
  let state = null;
  const pager = createDonorPager(s.fetchDonors, (x) => (state = x));
  const loading = pager.load();
  s.calls[0].answer();
  await loading;
  return { ...s, pager, get state() { return state; } };
}

test("first page, then one request per page however fast the list is scrolled", async () => {
  const s = await started("abcde");
  assert.deepEqual([ids(s.state), s.state.status, s.state.hasMore, s.state.total], ["ab", "ready", true, 5]);
  for (let i = 0; i < 10; i += 1) s.pager.nearEnd();
  assert.equal(s.calls.length, 2);
  assert.equal(s.state.more, "loading");
  s.calls[1].answer();
  await tick();
  assert.equal(ids(s.state), "abcd");
  assert.equal(s.state.total, 5, "the total of the first page stays");
  s.pager.nearEnd();
  s.calls[2].answer();
  await tick();
  assert.deepEqual([ids(s.state), s.state.hasMore], ["abcde", false]);
  s.pager.nearEnd();
  s.pager.showMore();
  assert.equal(s.calls.length, 3, "nothing is asked past the end");
});

test("a donor who comes back on a later page is listed once, in the first place", async () => {
  const s = await started("abcd");
  s.pager.nearEnd();
  s.calls[1].answer({ donors: [{ _id: "b" }, { _id: "c" }, { _id: "c" }] });
  await tick();
  assert.equal(ids(s.state), "abc");
});

test("a failed page keeps the donors and waits for a tap; scrolling doesn't ask again", async () => {
  const s = await started("abcd");
  s.pager.nearEnd();
  s.calls[1].fail();
  await tick();
  assert.deepEqual([ids(s.state), s.state.more], ["ab", "error"]);
  s.pager.nearEnd();
  assert.equal(s.calls.length, 2);
  s.pager.showMore();
  s.calls[2].answer();
  await tick();
  assert.deepEqual([ids(s.state), s.state.more], ["abcd", "idle"]);
});

test("other criteria: the old search is cancelled and its late answer is dropped", async () => {
  const s = server("ab");
  const seen = [];
  const old = createDonorPager(s.fetchDonors, (x) => seen.push(x));
  void old.load();
  old.close();
  assert.equal(s.calls[0].signal.aborted, true);
  const before = seen.length;
  s.calls[0].answer();
  await tick();
  assert.equal(seen.length, before);
  // Starting again while a page loads cancels the page
  const again = await started("abcd");
  again.pager.nearEnd();
  const fresh = again.pager.load();
  assert.equal(again.calls[1].signal.aborted, true);
  again.calls[1].answer({ donors: [{ _id: "z" }] });
  again.calls[2].answer();
  await fresh;
  assert.equal(ids(again.state), "ab");
});

test("a first page that fails says so, and can be tried again", async () => {
  const s = server("ab");
  let state;
  const pager = createDonorPager(s.fetchDonors, (x) => (state = x));
  const first = pager.load();
  s.calls[0].fail();
  await first;
  assert.equal(state.status, "error");
  const second = pager.load();
  s.calls[1].answer();
  await second;
  assert.deepEqual([state.status, ids(state)], ["ready", "ab"]);
});

test("reading again keeps the rows on screen and brings back as many as there were", async () => {
  const s = await started("abcdef");
  s.pager.nearEnd();
  s.calls[1].answer();
  await tick();
  const again = s.pager.load(true);
  assert.deepEqual([ids(s.state), s.state.status], ["abcd", "refreshing"]);
  s.calls[2].answer();
  await tick();
  assert.equal(ids(s.state), "abcd");
  s.calls[3].answer();
  await again;
  assert.deepEqual([ids(s.state), s.state.status, s.state.hasMore], ["abcd", "ready", true]);
  // A cursor the server no longer takes starts the list again instead of failing
  s.pager.nearEnd();
  s.calls[4].fail("INVALID_CURSOR");
  await tick();
  assert.deepEqual([s.calls[5].cursor, s.state.more], [null, "idle"]);
});

test("Select All reads on only until there are enough donors, within a limit", async () => {
  const s = await started("abcdefgh");
  const run = s.pager.fill((x) => x.length >= 5);
  s.pager.nearEnd(); // scrolling meanwhile joins the same request
  for (const i of [1, 2]) {
    s.calls[i].answer();
    await tick();
  }
  assert.equal((await run).length, 6);
  assert.equal(s.calls.length, 3);
  const endless = createDonorPager(async (c) => ({ donors: [{ _id: String(c) }], nextCursor: String(Number(c ?? 0) + 1) }), () => {});
  await endless.load();
  assert.equal((await endless.fill(() => false)).length, FILL_PAGES + 1);
});

test("every place that finds donors pages through this one list", () => {
  assert.equal(DONOR_PAGE, 10);
  for (const f of ["app/guided-search.tsx", "src/components/LifecycleDonorSelect.tsx"]) {
    assert.match(read(f), /useDonorPages/, f);
    assert.match(read(f), /useDonorPicking/, f);
    assert.match(read(f), /<LifecycleMoreDonors/, f);
  }
  for (const f of ["LifecycleAddDonor", "LifecycleFindDonor", "LifecycleFillUnits"]) assert.match(read(`src/components/${f}.tsx`), /<LifecycleDonorSelect/, f);
  assert.match(read("app/lifecycle/new.tsx"), /<LifecycleDonorSelect/);
  // The screens that scroll around such a list let it load by itself
  for (const f of ["app/lifecycle/new.tsx", "app/lifecycle/card/[cardId].tsx", "src/components/BottomSheet.tsx"]) assert.match(read(f), /<(near\.)?NearEndScope>/, f);
  assert.doesNotMatch(read("src/api/seeker.ts"), /seeker\/search/);
});
