// The donor contact limit (100 donors per hour) as the app words it.
// Run: node --experimental-strip-types --test tests/sendLimitModel.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { fillLine, limitRefusal, sendLimitLook } from "../src/utils/sendLimitModel.ts";

const clock = (ms) => new Date(ms).toISOString().slice(11, 16);
const at = (hhmm) => `2026-01-05T${hhmm}:00.000Z`;
const q = (x) => ({ limit: 100, windowMinutes: 60, used: 0, remaining: 100, nextFreeAt: null, resetsAt: null, availableAt: null, ...x });
const keys = (look) => look.lines.map((l) => l.key);

test("nothing contacted yet: only the rule, and Send is on", () => {
  const look = sendLimitLook(q(), 20, clock);
  assert.deepEqual([look.blocked, look.full, look.percent, keys(look)], [false, false, 0, ["lc2LimitRule"]]);
});

test("some contacted: when places free up and when the whole limit is back", () => {
  const look = sendLimitLook(q({ used: 42, remaining: 58, nextFreeAt: at("10:10"), resetsAt: at("10:50") }), 58, clock);
  assert.equal(look.blocked, false);
  assert.deepEqual(look.lines[0], { key: "lc2LimitFrees", vars: { limit: 100, next: "10:10", when: "10:50" } });
  assert.deepEqual(keys(sendLimitLook(q({ used: 1, remaining: 99, nextFreeAt: at("10:10"), resetsAt: at("10:10") }), 1, clock)), ["lc2LimitReset", "lc2LimitRule"]);
});

test("more donors chosen than places left: Send is off, with how many fit and when all can be asked", () => {
  const look = sendLimitLook(q({ used: 90, remaining: 10, nextFreeAt: at("10:10"), resetsAt: at("10:50"), availableAt: at("10:20") }), 20, clock);
  assert.equal(look.blocked, true);
  assert.deepEqual(keys(look), ["lc2LimitShort", "lc2LimitAllFrom", "lc2LimitFrees"]);
  assert.deepEqual([look.lines[0].vars, look.lines[1].vars], [{ n: 20, left: 10 }, { n: 20, when: "10:20" }]);
});

test("limit reached: when the user can send again", () => {
  const look = sendLimitLook(q({ used: 100, remaining: 0, nextFreeAt: at("10:10"), resetsAt: at("10:50"), availableAt: at("10:10") }), 1, clock);
  assert.deepEqual([look.full, look.percent, keys(look)], [true, 100, ["lc2LimitFull", "lc2LimitAgainFrom", "lc2LimitReset"]]);
});

test("more than the whole limit at once can never be sent, so no time is promised", () => {
  assert.deepEqual(keys(sendLimitLook(q(), 120, clock)), ["lc2LimitTooMany"]);
});

test("the refusal of a send carries the numbers; other errors are not the limit", () => {
  const sendLimit = q({ used: 100, remaining: 0 });
  assert.deepEqual(limitRefusal({ response: { data: { code: "SEND_LIMIT_REACHED", sendLimit, requested: 3 } } }), { sendLimit, requested: 3 });
  assert.equal(limitRefusal({ response: { data: { code: "ALREADY_REQUESTED" } } }), null);
  assert.equal(limitRefusal(new Error("offline")), null);
});

test("every line has an English and an Urdu text that uses all its numbers", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../src/i18n/translations.ts", import.meta.url), "utf8");
  const looks = [
    sendLimitLook(q({ used: 1, remaining: 99, nextFreeAt: at("10:10"), resetsAt: at("10:10") }), 1, clock),
    sendLimitLook(q({ used: 90, remaining: 10, nextFreeAt: at("10:10"), resetsAt: at("10:50"), availableAt: at("10:20") }), 20, clock),
    sendLimitLook(q({ used: 100, remaining: 0, nextFreeAt: at("10:10"), resetsAt: at("10:50"), availableAt: at("10:10") }), 1, clock),
    sendLimitLook(q(), 120, clock),
  ];
  for (const l of looks.flatMap((x) => x.lines)) {
    const texts = [...src.matchAll(new RegExp(`${l.key}: "(.*)",`, "g"))].map((m) => m[1]);
    assert.equal(texts.length, 2, l.key);
    for (const text of texts) {
      assert.doesNotMatch(fillLine(l, () => text), /[{}]/, l.key);
      for (const v of Object.keys(l.vars)) assert.ok(text.includes(`{${v}}`), `${l.key} ${v}`);
    }
  }
});
