// Long labels, Urdu and large text: buttons grow with their label instead of letting it run over the edge.
// Run: node --experimental-strip-types --test tests/textFits.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("the live-location button of the filters holds its own text", () => {
  const sheet = read("src/components/FilterSheet.tsx");
  assert.match(sheet, /locBtn: \{ minHeight: 54, gap: 10, paddingHorizontal: 18, paddingVertical: 10/);
  assert.match(sheet, /locWords: \{ flexShrink: 1, minWidth: 0 \}/, "the text leaves room for the icon beside it");
  assert.doesNotMatch(sheet, /(locBtn|groupBtn): \{[^}]*[ {]height:/);
});

test("the shared buttons have a least height, not a fixed one, and centre a label of two lines", () => {
  assert.match(read("src/components/AppButton.tsx"), /minHeight: height/);
  const small = read("src/components/DesignKit.tsx").split("export function SmallButton")[1].split("export function Toggle")[0];
  assert.match(small, /minHeight: height/);
  assert.match(small, /flexDirection: isRTL \? "row-reverse" : "row"/, "the icon is on the reading side");
  assert.match(small, /flexShrink: 1,\s+textAlign: "center"/);
});

test("a donor card in Urdu counts its requests in Urdu", () => {
  const [, line] = [...read("src/i18n/translations.ts").matchAll(/lc2CountsLine: "([^"]+)"/g)].map((m) => m[1]);
  assert.doesNotMatch(line.replace(/\{\w\}/g, ""), /[A-Za-z]/);
});
