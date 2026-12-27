// Run: node --experimental-strip-types --import ./tests/mocks/location/register.mjs --test tests/bloodFinder.test.ts
import test from "node:test";
import assert from "node:assert/strict";
// @ts-ignore TS5097: node runs the .ts file directly
import { availabilityOf, clockText, dayRun, groupSign, hoursText, levelAt, nearCount, openText } from "../src/organizations/finder.ts";

test("old stock is never shown as current, and a missing line means none", () => {
  const levels = [{ component: "red_cells", bloodGroup: "O+", level: "high" as const }];
  assert.equal(levelAt({ levels, stockFresh: true }, "red_cells", "O+"), "high");
  assert.equal(levelAt({ levels, stockFresh: true }, "platelets", "O+"), "none");
  assert.equal(levelAt({ levels, stockFresh: false }, "red_cells", "O+"), "ask");
  assert.equal(levelAt({}, "red_cells", "O+"), "ask");
  assert.equal(availabilityOf("something_new").key, "bfAskBank");
  assert.equal(availabilityOf(undefined).key, "bfAskBank");
});

test("hours in words", () => {
  assert.deepEqual([0, 540, 720, 1200, 1439].map(clockText), ["12:00 AM", "9:00 AM", "12:00 PM", "8:00 PM", "11:59 PM"]);
  assert.deepEqual(hoursText({ openMinutes: 540, closeMinutes: 1020 }), { key: "bfHours", vars: { from: "9:00 AM", to: "5:00 PM" } });
  assert.equal(hoursText({ open24h: true }).key, "bfOpen24");
  assert.equal(hoursText({}).key, "bfAskHours");
  assert.deepEqual(openText({ openNow: true, closeMinutes: 1200 }), { key: "bfOpenUntil", vars: { time: "8:00 PM" }, open: true });
  assert.equal(openText({ openNow: false, open24h: true }).key, "bfClosed", "a 24-hour bank on a closed day");
  assert.equal(openText({ openNow: null }).open, null);
});

test("banks farther than 50 km come under their own line", () => {
  const km = (...x: (number | null)[]) => nearCount(x.map((distanceKm) => ({ distanceKm })));
  assert.deepEqual([km(1, 49, 51, 900), km(80), km(), km(null, null), km(3, null)], [2, 0, 0, 2, 2]);
});

test("a negative group is written with a real minus sign", () => {
  assert.deepEqual(["AB-", "O+"].map(groupSign), ["AB\u2212", "O+"]);
});

test("days in a row are shortened", () => {
  assert.deepEqual(dayRun(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]), ["Mon", "Sat"]);
  assert.deepEqual([["Mon", "Tue"], ["Mon", "Wed", "Fri"], []].map(dayRun), [null, null, null]);
});
