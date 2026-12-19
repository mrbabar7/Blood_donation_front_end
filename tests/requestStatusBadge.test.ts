// Run with: node --experimental-strip-types --import ./tests/mocks/chat/register.mjs --test tests/requestStatusBadge.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { ALL_REQUEST_STATUSES, STATUS_BADGE_SPEC, UNKNOWN_STATUS_BADGE, statusBadgeSpec, statusInfoKey } from "../src/utils/requestStatusBadge.ts";
import { translations } from "../src/i18n/translations.ts";

// Every status string the SERVER can store (salam_back/models/formModel.js enum).
const SERVER_STATUSES = ["pending", "accepted", "locked", "on_hold", "donation_started", "seeker_not_yet", "donation_agreed", "completed", "rejected", "expired", "released", "auto_released", "donor_unable", "reported", "cancelled_by_seeker"];

test("every status the server can store has a badge (and nothing extra)", () => {
  assert.deepEqual([...ALL_REQUEST_STATUSES].sort(), [...SERVER_STATUSES].sort());
  assert.deepEqual(Object.keys(STATUS_BADGE_SPEC).sort(), [...SERVER_STATUSES].sort());
});

test("badges are keyed by the exact backend value and report known=true", () => {
  for (const s of SERVER_STATUSES) assert.equal(statusBadgeSpec(s).known, true, s);
});

test("unknown, missing and prototype-ish values get the neutral fallback, never a wrong badge", () => {
  for (const bad of ["brand_new_status", "", undefined, null, "toString", "__proto__", "Locked"]) {
    const b = statusBadgeSpec(bad as any);
    assert.equal(b.known, false, String(bad));
    assert.equal(b.tone, "neutral");
    assert.equal(b.label, UNKNOWN_STATUS_BADGE.label);
  }
});

test("the requested examples: Locked, Expired, Released (concise labels)", () => {
  const en = (translations as any).en;
  assert.equal(en[STATUS_BADGE_SPEC.locked.label], "Locked");
  assert.equal(en[STATUS_BADGE_SPEC.expired.label], "Expired");
  assert.equal(en[STATUS_BADGE_SPEC.released.label], "Released");
  assert.equal(en[STATUS_BADGE_SPEC.pending.label], "Pending");
  assert.equal(en[STATUS_BADGE_SPEC.accepted.label], "Accepted");
});

test("every label and both role explanations exist in English AND Urdu", () => {
  const { en, ur } = translations as any;
  const specs = [...Object.values(STATUS_BADGE_SPEC), UNKNOWN_STATUS_BADGE];
  for (const spec of specs) for (const key of [spec.label, spec.seekerInfo, spec.donorInfo]) {
    assert.ok(en[key] && String(en[key]).trim(), `en ${key}`);
    assert.ok(ur[key] && String(ur[key]).trim(), `ur ${key}`);
  }
});

test("labels are concise enough for a badge (<= 14 characters in English)", () => {
  const en = (translations as any).en;
  for (const spec of [...Object.values(STATUS_BADGE_SPEC), UNKNOWN_STATUS_BADGE]) assert.ok(en[spec.label].length <= 14, en[spec.label]);
});

test("each status has a distinct explanation per role, and a semantic tone + icon", () => {
  const en = (translations as any).en;
  const tones = new Set(["info", "success", "warning", "danger", "neutral"]);
  for (const [status, spec] of Object.entries(STATUS_BADGE_SPEC)) {
    assert.notEqual(en[spec.seekerInfo], en[spec.donorInfo], `${status}: seeker and donor text should differ`);
    assert.ok(tones.has(spec.tone), status);
    assert.ok(spec.icon, status);
  }
  assert.equal(statusInfoKey(STATUS_BADGE_SPEC.locked, "seeker"), STATUS_BADGE_SPEC.locked.seekerInfo);
  assert.equal(statusInfoKey(STATUS_BADGE_SPEC.locked, "donor"), STATUS_BADGE_SPEC.locked.donorInfo);
});

test("outcome tones are semantic: success for good ends, danger for declined / reported, neutral for lapsed", () => {
  assert.equal(STATUS_BADGE_SPEC.completed.tone, "success");
  assert.equal(STATUS_BADGE_SPEC.rejected.tone, "danger");
  assert.equal(STATUS_BADGE_SPEC.reported.tone, "danger");
  for (const s of ["expired", "released", "auto_released", "donor_unable"] as const) assert.equal(STATUS_BADGE_SPEC[s].tone, "neutral");
});
