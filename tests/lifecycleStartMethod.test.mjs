// Seeker Home "Start a request" (Simple, Streak, Appointment): the chosen method is
// kept for 30 minutes, through Guided Search and the donor's profile, to New request.
// Run: node --experimental-strip-types --test tests/lifecycleStartMethod.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import * as s from "../src/utils/lifecycleStartMethod.ts";

test("set, read and clear the start method; unknown methods are ignored", () => {
  s.clearStartMethod();
  assert.equal(s.getStartMethod(), null);
  s.setStartMethod("appointment");
  assert.equal(s.getStartMethod(), "appointment");
  s.clearStartMethod();
  assert.equal(s.getStartMethod(), null);
  assert.equal(s.isStartMethod("streak"), true);
  assert.equal(s.isStartMethod("unlimited"), false);
  assert.deepEqual([...s.START_METHODS], ["simple", "streak", "appointment"]);
});

test("the method expires after 30 minutes", () => {
  s.setStartMethod("streak", 1000);
  assert.equal(s.getStartMethod(1000 + 30 * 60 * 1000), "streak");
  assert.equal(s.getStartMethod(1001 + 30 * 60 * 1000), null);
});
