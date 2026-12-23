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

test("text keys built from server values exist (inventory, activity, alerts)", () => {
  const ws = fs.readFileSync(new URL("../src/organizations/workspace.ts", import.meta.url), "utf8");
  const maps = ["COMPONENT_KEY", "DISCARD_REASON_KEY", "SOURCE_KEY", "MOVEMENT_KEY", "STOCK_LEVEL_KEY", "ROLE_DESC_KEY", "DECLINE_REASON_KEY", "RESERVATION_STATUS_KEY"];
  for (const name of maps) {
    const at = ws.indexOf(`export const ${name}`);
    assert.ok(at >= 0, name);
    const body = ws.slice(at, ws.indexOf("}", at));
    for (const m of body.matchAll(/:\s*"([a-zA-Z0-9_]+)"/g)) assert.ok(m[1] in en, `${name}: ${m[1]}`);
  }
  for (const m of ws.matchAll(/textKey: "([a-zA-Z0-9_]+)"/g)) assert.ok(m[1] in en, m[1]);
  const kinds = ["issue", "discard", "count", "transfer"];
  for (const k of kinds) assert.ok(`${k}Title` in en && `${k}Confirm` in en, k);
  for (const k of ["lotExpired", "lotExpiresToday", "lotExpiresIn", "holdEnded", "holdMinutesLeft", "holdHoursLeft"]) assert.ok(k in en, k);
  for (const m of ws.matchAll(/"(hist[A-Z][a-zA-Z]+)"/g)) assert.ok(m[1] in en, m[1]);
  for (const m of ws.matchAll(/: "(act[A-Z][a-zA-Z]+)"/g)) assert.ok(m[1] in en, m[1]);
});
