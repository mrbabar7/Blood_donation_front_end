// Choosing donors for the Units of a request, and asking them.
// Run: node --experimental-strip-types --test tests/donorSelection.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { parsePicked, selectAll, selectionCap, selectionStatus, tapDonor } from "../src/utils/donorSelection.ts";
import { askDonors, fillUnits } from "../src/utils/askDonors.ts";
import { translations } from "../src/i18n/translations.ts";

const D = (id) => ({ id, name: `Donor ${id}` });
const ids = (list) => list.map((x) => x.id).join("");
const pool = [..."abcdefgh"].map(D);

test("the cap is the Units and the donors left this hour, whichever is less", () => {
  assert.equal(selectionCap(5, null), 5);
  assert.equal(selectionCap(5, 100), 5);
  assert.equal(selectionCap(5, 2), 2);
  assert.equal(selectionCap(5, 0), 0);
  assert.equal(selectionCap(null, 7), 7);
});

test("tap: choose, take off, refuse when full, and never twice", () => {
  let list = tapDonor([], D("a"), 2).list;
  list = tapDonor(list, D("b"), 2).list;
  assert.equal(ids(list), "ab");
  assert.deepEqual(tapDonor(list, D("c"), 2), { list, full: true });
  assert.equal(ids(tapDonor(list, D("a"), 2).list), "b");
});

test("replace: the new donor takes the same Unit; a donor already chosen can't fill two", () => {
  const list = [D("a"), D("b"), D("c")];
  assert.equal(ids(tapDonor(list, D("x"), 3, "b").list), "axc", "also when every Unit has a donor");
  assert.equal(ids(tapDonor(list, D("c"), 3, "a").list), "ab", "a tap on a chosen donor takes them off");
  assert.equal(tapDonor(list, D("x"), 3, "gone").full, true, "nobody to replace");
});

test("Select All keeps the choices made and stops at the Units and the limit", () => {
  assert.equal(ids(selectAll([], pool, 3)), "abc");
  assert.equal(ids(selectAll([D("c")], pool, 3)), "cab");
  assert.equal(ids(selectAll([D("z"), D("a")], pool, selectionCap(5, 3))), "zab");
  assert.equal(ids(selectAll([], pool, selectionCap(20, 100))), "abcdefgh", "no more than there are");
  assert.equal(ids(selectAll([], pool, 0)), "");
  const all = selectAll([D("b")], [...pool, ...pool], 20);
  assert.equal(new Set(all.map((x) => x.id)).size, all.length, "no duplicates");
});

test("status: how many are chosen, how many Units are open, and the one thing to say", () => {
  const at = (x) => selectionStatus({ chosen: 0, units: 5, known: 10, limitLeft: 100, ...x });
  assert.deepEqual(at({ chosen: 2 }), { chosen: 2, open: 3, percent: 40, full: false, note: null });
  assert.equal(at({ chosen: 5 }).note.key, "selAllUnits");
  assert.equal(at({ chosen: 5 }).open, 0);
  assert.deepEqual(at({ known: 3 }).note, { key: "selShort", vars: { n: 3, units: 5, open: 2 } });
  assert.deepEqual(at({ chosen: 3, known: 0 }).note, { key: "selShort", vars: { n: 3, units: 5, open: 2 } });
  assert.equal(at({ known: 1 }).note.key, "selShortOne");
  assert.equal(at({ known: 0 }).note.key, "selNone");
  assert.equal(at({ known: null }).note, null, "nothing is said before the server answered");
  assert.deepEqual(at({ chosen: 2, limitLeft: 2 }).note, { key: "selLimit", vars: { n: 2 } });
  for (const k of ["selAllUnits", "selShort", "selShortOne", "selNone", "selLimit"]) assert.ok(translations.en[k] && translations.ur[k], k);
});

test("donors carried in a route: read once each; anything broken is ignored", () => {
  assert.equal(ids(parsePicked(JSON.stringify([D("a"), D("b"), D("a"), {}, null]))), "ab");
  for (const x of [undefined, "", "{", "5", '{"id":"a"}', ["a"]]) assert.deepEqual(parsePicked(x), []);
});

const refusal = (code) => Object.assign(new Error(code), { response: { status: 409, data: { code } } });

test("asking donors: one key each; a lost answer is retried with the same key", async () => {
  const calls = [];
  let n = 0;
  const r = await askDonors(["a", "b", "b", "c"], async (id, key) => {
    calls.push(`${id}:${key}`);
    if (id === "a" && calls.length === 1) throw new Error("Network Error");
    if (id === "b") throw refusal("ALREADY_REQUESTED");
    return id.toUpperCase();
  }, () => `k${++n}`);
  assert.deepEqual(calls, ["a:k1", "a:k1", "b:k2", "c:k3"]);
  assert.deepEqual(r.sent, [{ id: "a", card: "A" }, { id: "c", card: "C" }]);
  assert.deepEqual(r.failed, [{ id: "b", code: "ALREADY_REQUESTED" }]);
  assert.equal(r.limited, null);
});

test("filling open Units: one donor for each Unit, never more donors than Units, none twice", async () => {
  const sent = [];
  let n = 0;
  const r = await fillUnits(["u1", "u2", "u3"], ["a", "b", "a", "c", "d"], async (unit, donor, key) => {
    sent.push(`${unit}:${donor}:${key}`);
    if (donor === "b") throw refusal("DONOR_COMMITTED");
  }, () => `k${++n}`);
  assert.deepEqual(sent, ["u1:a:k1", "u2:b:k2", "u3:c:k3"]);
  assert.deepEqual(r.failed, [{ id: "b", code: "DONOR_COMMITTED" }]);
});

test("asking donors stops at the hourly limit", async () => {
  const asked = [];
  const r = await askDonors(["a", "b", "c"], async (id) => {
    asked.push(id);
    if (id === "b") throw refusal("SEND_LIMIT_REACHED");
    return id;
  }, () => "k");
  assert.deepEqual(asked, ["a", "b"]);
  assert.deepEqual(r.failed.map((x) => x.id), ["b", "c"]);
  assert.ok(r.limited);
});

test("the send button stays in reach while a donor list goes on loading", async () => {
  const fs = await import("node:fs");
  const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  for (const f of ["LifecycleFillUnits", "LifecycleFindDonor", "LifecycleAddDonor"]) assert.match(read(`src/components/${f}.tsx`), /<StickyFooter>/, f);
  // Below the list, not inside the part that scrolls
  assert.match(read("app/lifecycle/card/[cardId].tsx"), /<\/ScrollView>\s*<StickyFooterOutlet \/>/);
  assert.match(read("src/components/BottomSheet.tsx"), /<\/KeyboardScroll>[\s\S]*<StickyFooterOutlet [^>]*\/>\s*<\/View>\s*<\/Animated\.View>/);
});
