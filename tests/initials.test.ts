// Run with:  node --experimental-strip-types --test tests/initials.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { getInitials, avatarTintIndex, AVATAR_TINTS } from "../src/utils/initials.ts";

test("one word -> one initial, multi word -> first + last", () => {
  assert.equal(getInitials("ali"), "A");
  assert.equal(getInitials("Ali Khan"), "AK");
  assert.equal(getInitials("  muhammad   ali  khan "), "MK");
});

test("empty / blank / null / symbols-only -> ?", () => {
  assert.equal(getInitials(""), "?");
  assert.equal(getInitials("   "), "?");
  assert.equal(getInitials(null), "?");
  assert.equal(getInitials(undefined), "?");
  assert.equal(getInitials("()--"), "?");
});

test("leading punctuation is skipped", () => {
  assert.equal(getInitials("(Ali) .Khan"), "AK");
});

test("Urdu / non-Latin names", () => {
  assert.equal(getInitials("علی"), "ع");
  assert.equal(getInitials("علی خان"), "عخ");
  assert.equal(getInitials("محمد علی خان"), "مخ");
  assert.equal(getInitials("王小明"), "王");
});

test("a diacritic stays attached to its letter", () => {
  assert.equal(getInitials("عَلی"), "عَ");
});

test("tint is deterministic and in range", () => {
  assert.equal(avatarTintIndex("Ali Khan"), avatarTintIndex("  ali khan "));
  for (const n of ["", "x", "علی", "Sara Ahmed"]) {
    const i = avatarTintIndex(n);
    assert.ok(i >= 0 && i < AVATAR_TINTS.length);
  }
});
