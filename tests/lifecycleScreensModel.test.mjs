// Simple Request mobile areas (UI/UX A, D, F, G, J): discovery card states, the
// dock swipe, Pick dates, the donor eligibility strip and the "How requests work"
// guide.
// Run: node --experimental-strip-types --import ./tests/mocks/verify/register.mjs --test tests/lifecycleScreensModel.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as m from "../src/utils/lifecycleListModel.ts";
import * as g from "../src/utils/lifecycleGuide.ts";

const translations = readFileSync(`${process.cwd()}/src/i18n/translations.ts`, "utf8");
const hasBoth = (k) => (translations.match(new RegExp(`\\b${k}:`, "g")) || []).length === 2;
const NOW = Date.UTC(2026, 0, 5, 4, 0, 0);

test("discovery card: Open request wins, then resting, then the 24h block, else Send request", () => {
  const later = new Date(NOW + 3600e3).toISOString();
  const past = new Date(NOW - 1).toISOString();
  assert.equal(m.lifecycleCardState({ isAvailable: true, lifecycle: { openCardId: "c1", rejectionBlockUntil: later } }, NOW), "open");
  assert.equal(m.lifecycleCardState({ isAvailable: false, lifecycle: { openCardId: null, rejectionBlockUntil: null } }, NOW), "resting");
  assert.equal(m.lifecycleCardState({ isAvailable: true, lifecycle: { openCardId: null, rejectionBlockUntil: later } }, NOW), "blocked");
  assert.equal(m.lifecycleCardState({ isAvailable: true, lifecycle: { openCardId: null, rejectionBlockUntil: past } }, NOW), "send");
  assert.equal(m.lifecycleCardState({ isAvailable: true, lifecycle: null }, NOW), "send");
});

test("dock swipe steps through Needs you items, commitment first, and mirrors in RTL", () => {
  const it = (id, needsYou = true) => ({ id, needsYou });
  assert.deepEqual(m.dockItems({ top: it("t"), commitment: it("c"), groups: { needs_you: [it("a"), it("b")] } }).map((x) => x.id), ["c", "a", "b"]);
  assert.deepEqual(m.dockItems({ top: it("t", false), commitment: it("c", false), groups: { needs_you: [] } }).map((x) => x.id), ["t"]);
  assert.deepEqual(m.dockItems({ top: null, groups: { needs_you: [] } }), []);
  assert.equal(m.swipeIndex(0, 3, -60), 1);
  assert.equal(m.swipeIndex(2, 3, -60), 2);
  assert.equal(m.swipeIndex(1, 3, 60), 0);
  assert.equal(m.swipeIndex(0, 3, 60, true), 1);
  assert.equal(m.swipeIndex(1, 3, -10), 1, "small moves are taps");
  assert.equal(m.swipeIndex(0, 1, -80), 0);
});

test("Pick dates: Monday-first month grid and a two-tap range in either order", () => {
  const jan = m.monthGrid(2026, 1); // 1 Jan 2026 is a Thursday
  assert.deepEqual(jan.slice(0, 4), [null, null, null, "2026-01-01"]);
  assert.equal(jan.filter(Boolean).length, 31);
  assert.equal(m.monthGrid(2028, 2).filter(Boolean).length, 29);
  let r = m.pickRange({ from: null, to: null }, "2026-01-10");
  assert.deepEqual(r, { from: "2026-01-10", to: null });
  r = m.pickRange(r, "2026-01-04");
  assert.deepEqual(r, { from: "2026-01-04", to: "2026-01-10" });
  assert.deepEqual(m.pickRange(r, "2026-01-20"), { from: "2026-01-20", to: null });
  assert.equal(m.activeFilterCount({ from: "2026-01-04" }), 1);
});

test("donor eligibility strip: restricted, resting, committed, switch off, ready", () => {
  const base = { eligible: true, restingUntil: null, available: true, committed: false, restrictedUntil: null };
  assert.equal(m.eligibilityStrip(null), null);
  assert.equal(m.eligibilityStrip(base).key, "lc2EligReady");
  assert.equal(m.eligibilityStrip({ ...base, available: false }).key, "lc2EligSwitchOff");
  assert.equal(m.eligibilityStrip({ ...base, committed: true }).key, "lc2EligCommitted");
  assert.deepEqual(m.eligibilityStrip({ ...base, eligible: false, restingUntil: "2026-03-01" }), { key: "lc2EligResting", date: "2026-03-01", tone: "muted" });
  assert.equal(m.eligibilityStrip({ ...base, eligible: false, restrictedUntil: "2026-01-12" }).key, "lc2EligRestricted");
});

test("How requests work: 8 screens, 1-6 seekers and 7-8 donors, each side can start at its own", () => {
  assert.equal(g.GUIDE_SCREENS.length, 8);
  assert.deepEqual(g.GUIDE_SCREENS.map((s) => s.side), ["seeker", "seeker", "seeker", "seeker", "seeker", "seeker", "donor", "donor"]);
  assert.equal(g.guideStart("donor"), 6);
  assert.equal(g.guideStart("seeker"), 0);
  assert.equal(g.guideStart(undefined, "3"), 2);
  assert.equal(g.guideStart("donor", "99"), 6);
  assert.equal(g.guideScreenFor("donor", "accepted", false), 7);
  assert.equal(g.guideScreenFor("seeker", "pending", false), 4);
  assert.equal(g.guideScreenFor("seeker", "accepted", false), 3);
  assert.equal(g.guideScreenFor("seeker", "donation_started", false), 8);
  for (const s of g.GUIDE_SCREENS) assert.ok(hasBoth(s.titleKey) && hasBoth(s.bodyKey), s.titleKey);
});

test("new screen keys exist in English and Urdu", () => {
  for (const k of [
    "lc2ViewProfile", "lc2SendRequest", "lc2OpenRequestLine", "lc2RejectBlockLine", "lc2RejectBlockLineTomorrow", "lc2CountsLine",
    "lc2HeroCanRequest", "lc2StatActiveRequests", "lc2DockSwipeHint", "lc2TileNeedsReply", "lc2TileWaitingOnSeeker", "lc2TileOnHold",
    "lc2TileCompleted", "lc2SectionNeedsReply", "lc2SectionWaitingOnSeeker", "lc2SearchPlaceholder", "lc2DatePick", "lc2MethodLabel",
    "lc2EligReady", "lc2EligResting", "lc2EligCommitted", "lc2EligSwitchOff", "lc2EligRestricted",
    "lc2CoachDockTitle", "lc2CoachDockBody", "lc2CoachRequestsTitle", "lc2CoachRequestsBody", "lc2CoachAcceptTitle", "lc2CoachAcceptBody",
    "lc2GuideTitle",
  ]) assert.ok(hasBoth(k), k);
});

test("discovery line: Seekability % when shown, then the pending and accepted counts", () => {
  const t = (k) => ({ lc2Seekability: "Seekability {n}%", lc2CountsLine: "{p} pending · {a} accepted" })[k];
  assert.equal(m.lifecycleLine({ pending: 2, accepted: 1, seekability: 70 }, t), "Seekability 70% · 2 pending · 1 accepted");
  assert.equal(m.lifecycleLine({ pending: 0, accepted: 0, seekability: 100 }, t), "Seekability 100%");
  assert.equal(m.lifecycleLine({ pending: 1, accepted: 0, seekability: null }, t), "1 pending · 0 accepted");
});
