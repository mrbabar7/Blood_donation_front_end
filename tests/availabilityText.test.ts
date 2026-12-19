// Run with:  node --experimental-strip-types --test tests/availabilityText.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { DAY_MS, remainingLabel, formatAvailabilityDate, isRestingDonor } from "../src/utils/availabilityText.ts";

const now = Date.parse("2026-10-22T10:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();

test("far future shows whole days, never negative", () => {
  assert.deepEqual(remainingLabel(iso(now + 42 * DAY_MS - 3600e3), now), { key: "availInDays", n: 42 });
});

test("between 1 and 2 days reads 2 days (ceil), exactly one day reads 1 day", () => {
  assert.deepEqual(remainingLabel(iso(now + 1.5 * DAY_MS), now), { key: "availInDays", n: 2 });
  assert.deepEqual(remainingLabel(iso(now + DAY_MS), now), { key: "availInOneDay" });
});

test("a date already in the past is 'soon', not a negative countdown", () => {
  assert.deepEqual(remainingLabel(iso(now - 5 * DAY_MS), now), { key: "availSoon" });
  assert.deepEqual(remainingLabel(iso(now), now), { key: "availSoon" });
});

test("less than a day left: same calendar day -> today, otherwise 1 day", () => {
  const sameDay = new Date(now);
  sameDay.setHours(23, 59, 0, 0);
  const nowLocal = new Date(now);
  nowLocal.setHours(8, 0, 0, 0);
  assert.deepEqual(remainingLabel(sameDay.toISOString(), nowLocal.getTime()), { key: "availToday" });
  const tomorrow = new Date(nowLocal.getTime() + 20 * 3600e3);
  tomorrow.setHours(6, 0, 0, 0);
  if (tomorrow.getTime() - nowLocal.getTime() < DAY_MS) {
    assert.deepEqual(remainingLabel(tomorrow.toISOString(), nowLocal.getTime()), { key: "availInOneDay" });
  }
});

test("missing date falls back to the server's daysRemaining, then to 'soon'", () => {
  assert.deepEqual(remainingLabel(null, now, 7), { key: "availInDays", n: 7 });
  assert.deepEqual(remainingLabel(undefined, now, 1), { key: "availInOneDay" });
  assert.deepEqual(remainingLabel(undefined, now, 0), { key: "availSoon" });
});

test("date is formatted DD MMM YYYY", () => {
  assert.equal(formatAvailabilityDate("2026-12-03T10:00:00Z", "en-GB"), "03 Dec 2026");
  assert.equal(formatAvailabilityDate(null, "en-GB"), "");
  assert.equal(formatAvailabilityDate("not-a-date", "en-GB"), "");
});

test("isRestingDonor trusts the server flag, falls back to date / days for old cached rows", () => {
  assert.equal(isRestingDonor({ isAvailable: true, isResting: true }, now), false);
  assert.equal(isRestingDonor({ isAvailable: false, isResting: true }, now), true);
  assert.equal(isRestingDonor({ isAvailable: false, isResting: false }, now), false);
  assert.equal(isRestingDonor({ isAvailable: false, nextAvailableDate: iso(now + DAY_MS) }, now), true);
  assert.equal(isRestingDonor({ isAvailable: false, nextAvailableDate: iso(now - DAY_MS) }, now), false);
  assert.equal(isRestingDonor({ isAvailable: false, daysRemaining: 12 }, now), true);
  assert.equal(isRestingDonor({ isAvailable: false }, now), false);
});
