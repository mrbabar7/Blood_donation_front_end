import test from "node:test";
import assert from "node:assert/strict";
import { shouldRefreshOnFocus } from "../src/utils/focusPolicy.ts";

const loader = () => {};
const base = { loader, version: 3, now: 100_000, minIntervalMs: 10_000 };

test("never loaded -> load", () => assert.equal(shouldRefreshOnFocus({ ...base, last: null }), true));
test("recent good load, nothing changed -> skip the reload", () =>
  assert.equal(shouldRefreshOnFocus({ ...base, last: { at: 95_000, version: 3, loader } }), false));
test("old load -> reload", () =>
  assert.equal(shouldRefreshOnFocus({ ...base, last: { at: 80_000, version: 3, loader } }), true));
test("a mutation / socket event since the load -> reload even if recent", () =>
  assert.equal(shouldRefreshOnFocus({ ...base, last: { at: 99_000, version: 2, loader } }), true));
test("different loader (role switched) -> reload", () =>
  assert.equal(shouldRefreshOnFocus({ ...base, last: { at: 99_000, version: 3, loader: () => {} } }), true));
test("clock moved backwards -> reload", () =>
  assert.equal(shouldRefreshOnFocus({ ...base, last: { at: 200_000, version: 3, loader } }), true));
