// Run with:  node --test tests/organizationTranslations.test.mjs
// Every Other Services text has an Urdu version with the same {placeholders}.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = fs.readFileSync(new URL("../src/i18n/organizationTranslations.ts", import.meta.url), "utf8");
function entries(start, end) {
  const block = src.slice(src.indexOf(start), src.indexOf(end));
  const out = {};
  for (const m of block.matchAll(/^\s{2}([a-zA-Z0-9_]+):\s*("(?:[^"\\]|\\.)*")\s*,?\s*$/gm)) out[m[1]] = JSON.parse(m[2]);
  return out;
}
const en = entries("const en = {", "export type OrgTextKey");
const ur = entries("const ur:", "export const organizationText");

test("every English text has an Urdu version", () => {
  assert.ok(Object.keys(en).length > 250);
  const missing = Object.keys(en).filter((k) => !(k in ur));
  assert.deepEqual(missing, []);
});

test("Urdu keeps the same placeholders", () => {
  const holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const k of Object.keys(en)) if (ur[k] !== undefined) assert.deepEqual(holes(ur[k]), holes(en[k]), k);
});

test("no Urdu key that English lacks", () => {
  assert.deepEqual(Object.keys(ur).filter((k) => !(k in en)), []);
});
