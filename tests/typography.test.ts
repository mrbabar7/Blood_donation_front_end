// Run with: node --experimental-strip-types --import ./tests/mocks/typography/register.mjs --test tests/typography.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { typeScale, typography, textStyle, fontFamily, urduLineHeight, MAX_FONT_SCALE } from "../src/theme/typography.ts";
import { fontAssets, F } from "../src/theme/fonts.ts";
import { translations } from "../src/i18n/translations.ts";

const REQUIRED = ["h1", "h2", "h3", "h4", "bodyLarge", "body", "bodySmall", "buttonText", "caption"];

test("every requested semantic variant exists with size, line height and weight", () => {
  for (const r of REQUIRED) {
    const s = (typeScale as any)[r];
    assert.ok(s, `missing role ${r}`);
    assert.ok(s.fontSize > 0 && s.lineHeight > 0, r);
    assert.ok(["regular", "medium", "semibold", "bold"].includes(s.weight), r);
    assert.ok((typography as any)[r], `typography.${r} not exported`);
  }
});

test("headings step down in size and line height never drops below ~1.15x font size", () => {
  const sizes = ["h1", "h2", "h3", "h4", "bodyLarge", "body", "bodySmall"].map((r) => (typeScale as any)[r].fontSize);
  for (let i = 1; i < sizes.length; i++) assert.ok(sizes[i] <= sizes[i - 1], `scale not monotonic at ${i}`);
  for (const r of Object.keys(typeScale)) {
    const s = (typeScale as any)[r];
    assert.ok(s.lineHeight / s.fontSize >= 1.15, `${r} line height too tight`);
  }
});

test("buttonText is the same style as the older `button` role (no visual drift)", () => {
  assert.deepEqual(typeScale.buttonText, typeScale.button);
  assert.deepEqual(typography.buttonText, typography.button);
});

test("legacy caption look is unchanged (12/16 medium)", () => {
  assert.deepEqual(typeScale.caption, { fontSize: 12, lineHeight: 16, weight: "medium" });
});

test("all four weights (400/500/600/700) resolve to a bundled, loaded font file", () => {
  const loaded = new Set(Object.keys(fontAssets));
  for (const kind of ["sans", "display"] as const) {
    for (const w of ["regular", "medium", "semibold", "bold"] as const) {
      const name = (fontFamily as any)[kind][w];
      assert.ok(loaded.has(name), `${kind}/${w} -> ${name} is not in fontAssets`);
    }
  }
  for (const name of Object.values(F)) assert.ok(loaded.has(name as string), `${name} not loaded`);
});

test("no fontWeight is emitted (weight is carried by the family file)", () => {
  for (const r of REQUIRED) assert.equal("fontWeight" in textStyle(r as any), false);
});

test("Urdu line height is taller than Latin and Latin is untouched", () => {
  assert.equal(urduLineHeight(20, false), 20);
  assert.ok(urduLineHeight(20, true) > 20);
  assert.ok(MAX_FONT_SCALE >= 1 && MAX_FONT_SCALE <= 1.5);
});

test("new loading strings exist in English and Urdu and are non-empty", () => {
  for (const k of ["loggingIn", "creatingAccountLoading", "pleaseWait"]) {
    assert.ok((translations as any).en[k]?.trim(), `en.${k}`);
    assert.ok((translations as any).ur[k]?.trim(), `ur.${k}`);
    assert.notEqual((translations as any).en[k], (translations as any).ur[k], `${k} not translated`);
  }
});
