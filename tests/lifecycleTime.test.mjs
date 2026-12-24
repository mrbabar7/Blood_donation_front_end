// Request Lifecycle dates, times and time left, in English and Urdu, always in PKT.
// Run: node --experimental-strip-types --test tests/lifecycleTime.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as T from "../src/utils/lifecycleTime.ts";

const H = 3600 * 1000;
const MIN = 60 * 1000;

test("time left in both languages", () => {
  const cases = [
    [30 * 1000, "<1m", "1 منٹ سے کم"],
    [-5, "<1m", "1 منٹ سے کم"],
    [45 * MIN, "45m", "45 منٹ"],
    [H, "1h", "1 گھنٹہ"],
    [7 * H + 20 * MIN, "7h 20m", "7 گھنٹے 20 منٹ"],
    [24 * H, "1d", "1 دن"],
    [52 * H, "2d 4h", "2 دن 4 گھنٹے"],
  ];
  for (const [ms, en, ur] of cases) {
    assert.equal(T.formatLeft(ms), en);
    assert.equal(T.formatLeft(ms, "ur"), `\u200F${ur}`, "starts with a right-to-left mark");
  }
});

test("dates and times are PKT, and a day end reads 24:00 of the day that ends", () => {
  assert.equal(T.pktLabel("2027-01-06T19:00:00Z"), "6 Jan, 24:00");
  assert.equal(T.pktLabel("2027-01-06T19:00:00Z", "ur"), "6 جنوری، 24:00");
  assert.equal(T.pktLabel("2027-01-06T20:05:00Z", "ur"), "7 جنوری، 01:05");
  assert.equal(T.pktLabel("not a date"), "");
  assert.equal(T.pktStart("2027-01-06T19:00:00Z"), "7 Jan, 00:00");
  assert.equal(T.pktStart("2027-01-06T19:00:00Z", "ur"), "7 جنوری، 00:00");
  assert.equal(T.pktKey(Date.parse("2026-12-31T19:30:00Z")), "2027-01-01");
  assert.equal(T.pktDateTime("2026-12-31T19:30:00Z"), "1 Jan 2027, 00:30");
  assert.equal(T.pktDateTime("2026-12-31T19:30:00Z", "ur"), "1 جنوری 2027، 00:30");
  assert.equal(T.pktDate(null), "");
});

test("days, months and calendar heads", () => {
  assert.equal(T.shortDay("2027-01-06"), "Wed 6 Jan");
  assert.equal(T.shortDay("2027-01-06", "ur"), "بدھ 6 جنوری");
  assert.equal(T.longDay("2027-01-06"), "Wednesday 6 January 2027");
  assert.equal(T.longDay("2027-01-06", "ur"), "بدھ 6 جنوری 2027");
  assert.equal(T.monthTitle(2026, 12, "ur"), "دسمبر 2026");
  assert.equal(T.weekHeads("en").join(" "), "Mo Tu We Th Fr Sa Su");
  assert.deepEqual([T.weekHeads("ur")[0], T.weekHeads("ur")[6]], ["پیر", "اتوار"]);
});

test("no Latin letters in any Urdu date or countdown", () => {
  const all = [];
  for (let m = 1; m <= 12; m += 1) all.push(T.monthTitle(2026, m, "ur"), T.shortDay(`2026-${String(m).padStart(2, "0")}-0${(m % 7) + 1}`, "ur"));
  for (const ms of [0, 5 * MIN, H, 30 * H, 90 * H]) all.push(T.formatLeft(ms, "ur"));
  for (const x of [...all, ...T.weekHeads("ur")]) assert.doesNotMatch(x, /[A-Za-z]/, x);
});

test("lifecycle screens never use the phone's own date format or an unlocalised helper", () => {
  const files = [
    ...readdirSync("src/components").filter((f) => f.startsWith("Lifecycle")).map((f) => `src/components/${f}`),
    ...readdirSync("app/lifecycle", { recursive: true }).filter((f) => f.endsWith(".tsx")).map((f) => `app/lifecycle/${f}`),
  ];
  assert.ok(files.length > 12);
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    assert.doesNotMatch(src, /toLocale(Date|Time)?String/, f);
    for (const call of src.matchAll(/\b(formatLeft|countdown|pktLabel|pktStart|shortDay|dayMonth|pktDate|pktDateTime|monthTitle|longDay|itemCountdown)\((.*)/g))
      assert.match(call[2], /,\s*(l|lang\(language\))\)/, `${f}: ${call[0].slice(0, 80)}`);
  }
});
