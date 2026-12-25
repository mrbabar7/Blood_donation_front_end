// English / Urdu parity of the app's texts, on the real module.
// Run: node --experimental-strip-types --test tests/translationsParity.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { translations } from "../src/i18n/translations.ts";

test("Urdu has every English key and no key is empty (all lifecycle strings included)", () => {
  const en = Object.keys(translations.en);
  const ur = new Set(Object.keys(translations.ur));
  const missing = en.filter((k) => !ur.has(k));
  assert.deepEqual(missing, [], `keys missing in ur: ${missing.slice(0, 15).join(", ")}`);
  const empty = en.filter((k) => !String(translations.en[k]).trim() || !String(translations.ur[k] ?? "").trim());
  assert.deepEqual(empty, [], `empty values: ${empty.slice(0, 15).join(", ")}`);
});

test("{placeholders} are identical in English and Urdu (counts/names never lost)", () => {
  const ph = (s) => (String(s).match(/\{[a-zA-Z0-9_]+\}/g) ?? []).sort().join("|");
  const bad = Object.keys(translations.en).filter((k) => translations.ur[k] !== undefined && ph(translations.en[k]) !== ph(translations.ur[k]));
  assert.deepEqual(bad, [], `placeholder mismatch: ${bad.slice(0, 15).join(", ")}`);
});
