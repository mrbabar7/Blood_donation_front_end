// Run with: node --test tests/requestCardLayout.test.mjs
// Source-level guard for the "never overflows / works in RTL" rules of the Requests tab cards.
// (Visual checks - narrow phones, Urdu, RTL - still need a device; these stop the rules regressing.)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
// Code only: the guards must not trip over words in comments.
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const badge = read("../src/components/StatusBadge.tsx");
const card = read("../src/components/RequestCard.tsx");
const screen = read("../app/(tabs)/requests.tsx");

test("status badge: one line, ellipsized, shrinkable and width-capped (cannot push the card wider)", () => {
  assert.match(badge, /numberOfLines=\{1\}/);
  assert.match(badge, /ellipsizeMode="tail"/);
  assert.match(badge, /flexShrink: 1/);
  assert.match(badge, /maxWidth: "46%"/);
});

test("status badge is a real pressable (touch + screen reader), not a hover tooltip", () => {
  assert.match(badge, /<Pressable/);
  assert.match(badge, /accessibilityRole="button"/);
  assert.match(badge, /accessibilityHint/);
  assert.doesNotMatch(code(badge), /onHover|onMouseEnter|Tooltip/i);
  assert.match(badge, /AppModal/); // the full explanation opens in a modal
});

test("card: name / subtitle / meta text is single-line + ellipsized, and the title column can shrink", () => {
  const singleLine = card.match(/numberOfLines=\{1\}/g) ?? [];
  assert.ok(singleLine.length >= 3, "name, subtitle and meta items");
  assert.match(card, /ellipsizeMode="tail"/);
  assert.match(card, /flex: 1, minWidth: 0/);
});

test("card: action buttons wrap instead of overflowing (wrapping row, bounded buttons, 2-line labels)", () => {
  assert.match(card, /flexWrap: "wrap", gap: 8/);
  assert.match(card, /minWidth: 104/);
  assert.match(card, /maxWidth: "100%"/);
  assert.match(card, /numberOfLines=\{2\}/);
  assert.match(card, /minHeight: 42/); // touch target, grows with wrapped text (no fixed height)
  assert.doesNotMatch(card, /height: 4[0-9],/); // no fixed-height buttons that would clip a second line
});

test("card: meta row (address + date) wraps on narrow screens", () => {
  assert.match(card, /flexWrap: "wrap", columnGap: 14/);
});

test("RTL: rows mirror and text aligns right in the badge and the card", () => {
  for (const src of [badge, card]) {
    assert.match(src, /isRTL \? "row-reverse" : "row"/);
  }
  assert.match(card, /isRTL \? "right" : "left"/);
});

test("the screen uses the shared card + badge and no longer renders raw backend status text", () => {
  assert.match(screen, /<RequestCard/);
  assert.match(screen, /StatusInfoModal/);
  // the raw status may be passed to the badge (status={r.status}) but never rendered as text
  assert.doesNotMatch(code(screen), />\s*\{r\.status\}\s*</);
});

test("the screen keeps independent per-role stores and 10-per-page paging", () => {
  assert.match(screen, /useRequestList\(\{\s*tabKeys: SEEKER_TABS/);
  assert.match(screen, /useRequestList\(\{\s*tabKeys: DONOR_TABS/);
  assert.match(read("../src/hooks/useRequestList.ts"), /REQUEST_PAGE_SIZE = 10/);
});
