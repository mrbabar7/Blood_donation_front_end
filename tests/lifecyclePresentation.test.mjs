// Phase 1, Step 1 (app): status presentation of the new Request Lifecycle, the
// shared vocabulary fixture, the strict flag (TB-5) and the engine probe.
// Run: node --experimental-strip-types --test tests/lifecyclePresentation.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { evaluateFlag } from "../src/utils/featureFlagEval.ts";

const read = (p) => readFileSync(`${process.cwd()}/${p}`, "utf8");
const fixture = JSON.parse(read("src/constants/requestLifecycleStatuses.json"));
const presentationSrc = read("src/utils/lifecyclePresentation.ts");
const translations = read("src/i18n/translations.ts");

// The presentation module imports JSON and app types; load it through a copy that
// inlines the fixture, so the real mapping code runs in plain Node.
async function loadPresentation() {
  const { writeFileSync, mkdtempSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const src = presentationSrc
    .replace(/^import fixture from .*$/m, `const fixture = ${JSON.stringify(fixture)};`)
    .replace(/^import type .*$/gm, "");
  const dir = mkdtempSync(`${tmpdir()}/lcp-`);
  writeFileSync(`${dir}/presentation.ts`, src);
  return import(`${dir}/presentation.ts`);
}

const camel = (k) => k.replace(/_([a-z])/g, (_, c) => c.toUpperCase()).replace(/^./, (c) => c.toUpperCase());

test("the app's status fixture is the exact copy of the backend's", () => {
  const sha = createHash("sha256").update(readFileSync(`${process.cwd()}/src/constants/requestLifecycleStatuses.json`)).digest("hex");
  assert.match(presentationSrc, new RegExp(`STATUS_FIXTURE_SHA256 = "${sha}"`), "update the hash in both repositories together");
  assert.equal(sha, "8ad154347eee2931032f584e200837ff487568e911123967181e9818930521d2");
});

test("every status, hold reason and the fallback has an English name and an Urdu draft", () => {
  const keys = [
    "lc2StatusUnknown",
    ...fixture.stages.map((s) => `lc2Stage${camel(s.key)}`),
    ...fixture.holdReasons.map((h) => `lc2Hold${camel(h.key)}`),
    ...fixture.finals.map((f) => `lc2Final${camel(f.key)}`),
  ];
  assert.equal(keys.length, 28);
  for (const k of keys) assert.equal(translations.match(new RegExp(`\\b${k}:`, "g"))?.length, 2, `${k} in English and Urdu`);
  for (const f of fixture.finals) assert.match(translations, new RegExp(`lc2Final${camel(f.key)}: ${JSON.stringify(f.name).replace(/[()]/g, "\\$&")}`), "exact FD names");
});

test("presentation: stage, hold overlay, final statuses and unknown values", async () => {
  const { presentCard, UNKNOWN_PRESENTATION } = await loadPresentation();
  const p = presentCard({ stage: "pending" });
  assert.deepEqual([p.family, p.text, p.tint, p.icon, p.stageIndex, p.isFinal], ["pending", "#7C3A00", "#FEF0C7", "hourglass", 1, false]);
  const ac = presentCard({ stage: "arrangement_confirmed" });
  assert.equal(ac.cardStyle, "white_phone_row");
  assert.equal(ac.stageIndex, 4);
  const held = presentCard({ stage: "accepted", holdReasons: ["donor_busy"] });
  assert.deepEqual([held.key, held.family, held.cardStyle, held.held, held.stageIndex], ["accepted", "on_hold", "dashed_outline", true, 2]);
  const done = presentCard({ stage: null, final: { status: "completed_seeker_confirmed" } });
  assert.deepEqual([done.family, done.isFinal, done.stageIndex, done.icon], ["completed", true, null, "verified"]);
  const exp = presentCard({ stage: null, final: { status: "expired" } });
  assert.deepEqual([exp.family, exp.cardStyle], ["other_final", "grey_final"]);
  assert.equal(presentCard({ stage: "locked" }), UNKNOWN_PRESENTATION, "legacy names are not new statuses");
  assert.equal(presentCard({ stage: null, final: { status: "replaced" } }), UNKNOWN_PRESENTATION);
  for (const s of fixture.stages) assert.notEqual(presentCard({ stage: s.key }), UNKNOWN_PRESENTATION, s.key);
  for (const f of fixture.finals) assert.equal(presentCard({ stage: null, final: { status: f.key } }).isFinal, true, f.key);
});

test("TB-5: strict flags never fail open; the default behaviour is unchanged", () => {
  assert.equal(evaluateFlag(undefined, "u", "ANY", false), true, "existing flags: unknown key stays enabled");
  assert.equal(evaluateFlag(undefined, "u", "REQUEST_LIFECYCLE_V2", true), false, "strict: unknown key is off");
  assert.equal(evaluateFlag({ key: "K", status: "off", rolloutPercent: 100 }, "u", "K", true), false);
  assert.equal(evaluateFlag({ key: "K", status: "ga", rolloutPercent: 0 }, "u", "K", true), true);
  assert.equal(evaluateFlag({ key: "K", status: "beta", rolloutPercent: 0 }, "u", "K", true), false);
  assert.equal(evaluateFlag({ key: "K", status: "beta", rolloutPercent: 100 }, "u", "K", true), true);
  const ctx = read("src/context/FeatureFlagContext.tsx");
  assert.match(ctx, /isEnabledStrict: \(\) => false/, "strict default before flags load is off");
});

test("the app asks the server which engine to use and falls back to legacy", () => {
  const api = read("src/api/requests.ts");
  assert.match(api, /apiClient\.get<[^>]+>\("\/v2\/engine"\)/);
  assert.match(api, /state = engineAfterFailure\(lastAnswer, failure\)/); // the rules: tests/requestEngine.test.mjs
});
