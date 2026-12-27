// Run with:  node --experimental-strip-types --import ./tests/mocks/location/register.mjs --test tests/bloodStock.test.ts
import test from "node:test";
import assert from "node:assert/strict";
// @ts-ignore TS5097: node runs the .ts file directly
import { actionKeys, batchMark, emptyStockForm, expiringLines, expiryView, groupBars, groupStock, groupTotals, splitBagNumbers, stockPayload } from "../src/organizations/bloodStock.ts";

const today = "2026-12-22";
const ok = { ...emptyStockForm(), bloodGroup: "O+", component: "red_cells", units: "2", collectedOn: "20/12/2026", expiresOn: "25/01/2027", reference: " B-1 " };
const errorsOf = (over: Partial<typeof ok>) => stockPayload({ ...ok, ...over }, { today }).errors;

test("new bags are checked like the server checks them", () => {
  const r = stockPayload({ ...ok, bagNumbers: "W1 23\nw2, " }, { today });
  assert.deepEqual(r.errors, {});
  assert.deepEqual([r.payload.collectedOn, r.payload.expiresOn, r.payload.units, r.payload.reference, r.payload.bagNumbers], ["2026-12-20", "2027-01-25", 2, "B-1", ["W123", "w2"]]);
  assert.deepEqual(Object.keys(stockPayload(emptyStockForm(), { today }).errors).sort(), ["bloodGroup", "collectedOn", "component", "expiresOn", "units"]);
  for (const units of ["0", "201", "2.5", "x"]) assert.equal(errorsOf({ units }).units, "bagsRange");
  assert.equal(errorsOf({ collectedOn: "23/12/2026" }).collectedOn, "collectedFuture");
  assert.equal(errorsOf({ collectedOn: "31/02/2026" }).collectedOn, "invalidDate");
  assert.equal(errorsOf({ expiresOn: "19/12/2026" }).expiresOn, "alreadyExpired");
  assert.equal(errorsOf({ collectedOn: "22/12/2026", expiresOn: "22/12/2026" }).expiresOn, "alreadyExpired", "without a time, a bag ends as its date begins");
  assert.equal(errorsOf({ expiresOn: "22/12/2026", expiresTime: "23:59" }).expiresOn, undefined);
  assert.equal(errorsOf({ expiresTime: "24:10" }).expiresTime, "invalidExpiryTime");
  assert.equal(errorsOf({ bagNumbers: "W1" }).bagNumbers, "bagNumbersCount");
  assert.deepEqual(splitBagNumbers(" \n ,"), []);
});

test("an expiry reads by the days until the date on the label, in Pakistan time", () => {
  const now = Date.parse("2026-12-22T06:00:00Z"); // 11:00 on 22 December in Pakistan
  assert.deepEqual(expiryView("2026-12-22T05:00:00Z", now), { key: "stockExpired", n: 0, urgent: true });
  assert.equal(expiryView("2026-12-22T13:30:00Z", now).key, "expiresToday", "a label with a time");
  assert.equal(expiryView("2026-12-22T19:00:00Z", now).key, "oneDayLeft", "dated 23 December: usable until midnight");
  assert.deepEqual(expiryView("2026-12-24T19:00:00Z", now), { key: "licencePillDays", n: 3, urgent: true });
  assert.equal(expiryView("2026-12-25T19:00:00Z", now).urgent, false);
});

test("a batch says where it stands in a word or two", () => {
  const now = Date.parse("2026-12-22T06:00:00Z");
  const mark = (counts: object, expiresAt = "2027-01-20T19:00:00Z") => batchMark({ expiresAt, counts: { testing: 0, free: 0, held: 0, issued: 0, expired: 0, discarded: 0, transferred: 0, ...counts } }, now);
  assert.deepEqual([mark({ free: 14, held: 1 }).key, mark({ free: 14, held: 1 }).tone], ["bagFree", "good"]);
  assert.deepEqual([mark({ testing: 3 }).key, mark({ testing: 3 }).tone], ["bagTesting", "info"]);
  assert.equal(mark({ held: 2 }).key, "bagHeld");
  assert.deepEqual(mark({ held: 1 }, "2026-12-24T19:00:00Z"), { key: "licencePillDays", n: 3, tone: "amber", icon: "clock" });
  assert.deepEqual([mark({ expired: 2 }, "2026-12-21T19:00:00Z").key, mark({ issued: 2 }).key], ["stockExpired", "batchUsedUp"]);
});

test("totals of one blood group, for one component or all", () => {
  const line = (bloodGroup: string, component: string, free: number) => ({ bloodGroup, component, free, held: 1, testing: 0, expiringSoon: 0 });
  const stock = [line("O+", "red_cells", 3), line("O+", "plasma", 2), line("A+", "red_cells", 9)];
  assert.deepEqual(groupTotals(stock, "O+", null), { free: 5, held: 2, testing: 0, expiringSoon: 0 });
  assert.equal(groupTotals(stock, "O+", "plasma").free, 2);
});

test("pressing again sends the same key; a change or a finished action makes a new one", () => {
  let n = 0;
  const keys = actionKeys(() => `k${(n += 1)}`);
  assert.equal(keys.keyFor("clear", { a: 1 }), "k1");
  assert.equal(keys.keyFor("clear", { a: 1 }), "k1");
  assert.equal(keys.keyFor("clear", { a: 2 }), "k2");
  keys.done();
  assert.equal(keys.keyFor("clear", { a: 2 }), "k3");
});

test("the bars on Today add up one component over the branches", () => {
  const line = (bloodGroup: string, component: string, free: number, held: number) => ({ bloodGroup, component, free, held, testing: 9, expiringSoon: 0 });
  const bars = groupBars([{ stock: [line("O+", "red_cells", 4, 1), line("O+", "plasma", 7, 0)] }, { stock: [line("O+", "red_cells", 2, 0), line("A-", "red_cells", 0, 3)] }], "red_cells");
  assert.equal(bars.length, 8);
  assert.deepEqual(bars.filter((b) => b.free || b.held), [{ group: "O+", free: 6, held: 1 }, { group: "A-", free: 0, held: 3 }]);
});

test("what expires soon and what is left of a low group are read from the stock", () => {
  const line = (bloodGroup: string, component: string, free: number, held: number, expiringSoon: number) => ({ bloodGroup, component, free, held, testing: 0, expiringSoon });
  const branches = [{ stock: [line("O+", "platelets", 6, 0, 4), line("B-", "red_cells", 2, 2, 1), line("B-", "whole_blood", 1, 0, 0), line("B-", "plasma", 9, 0, 0)] }, { stock: [line("O+", "platelets", 2, 0, 2)] }];
  assert.deepEqual(expiringLines(branches), [{ component: "platelets", group: "O+", n: 6 }, { component: "red_cells", group: "B-", n: 1 }]);
  assert.deepEqual(groupStock(branches, "B-"), { free: 3, held: 2 }, "plasma doesn't count: the level is about whole blood and red cells");
  assert.deepEqual(expiringLines([]), []);
});
