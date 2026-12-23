// Phase 1, Step 8 (app): Requests screen and Home dock display rules (boards 04,
// 05, 10–15) and the Step 8 server refusals.
// Run: node --experimental-strip-types --import ./tests/mocks/verify/register.mjs --test tests/lifecycleListModel.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as m from "../src/utils/lifecycleListModel.ts";

const read = (p) => readFileSync(`${process.cwd()}/${p}`, "utf8");
const translations = read("src/i18n/translations.ts");
const hasBoth = (k) => (translations.match(new RegExp(`\\b${k}:`, "g")) || []).length === 2;

const H = 3600 * 1000;
const NOW = Date.UTC(2026, 0, 5, 4, 0, 0); // 09:00 PKT
const card = (over = {}) => ({
  id: "c1", engine: "v2", role: "seeker", method: "simple", requestId: "r1", unitId: "u1", bloodGroup: "O+",
  stage: "seeker_selected", label: null, holdReasons: [], final: null,
  deadline: { kind: "t2", at: new Date(NOW + 2 * H).toISOString(), pktTime: "11:00", pktDate: "2026-01-05", remainingMs: 2 * H },
  validity: { hours: 24, unlimited: false },
  allowedActions: [{ action: "confirm_arrangement", enabled: true, reason: null }, { action: "cancel_arrangement", enabled: true, reason: null }],
  chatState: "open", version: 3, createdAt: new Date(NOW - 5 * H).toISOString(), acceptedAt: null, contactShared: false,
  seeker: { id: "s", name: "Ali Raza", phone: "" }, location: { province: "Punjab", city: "Lahore", addressLine: "" },
  donor: { id: "d", name: "Usman Javed", phone: "" },
  needsYou: true,
  ...over,
});

test("every chip, sort and date choice has English and Urdu text", () => {
  const chips = ["all", "needs_you", "pending", "accepted", "seeker_selected", "arrangement_confirmed", "donation_started", "needs_attention", "on_hold",
    "completed", "not_completed", "unverified", "cancelled_ended", "declined_released", "timed_out", "filled_elsewhere"];
  for (const c of chips) assert.ok(hasBoth(m.chipLabelKey(c)), c);
  for (const s of [...m.SORT_CHOICES, "ended"]) assert.ok(hasBoth(m.sortLabelKey(s)), s);
  for (const c of m.DATE_CHOICES) assert.ok(hasBoth(c.key), c.key);
  for (const k of ["lc2DockActive", "lc2DockNeedYou", "lc2DockLeftBy", "lc2YourCommitment", "lc2GroupOnHoldCommitted", "lc2ReleaseNote",
    "lc2DeleteCommitted", "lc2OpenRequest", "lc2SwitchTitle", "lc2SwitchOffOpenCards", "lc2RequestsForYou", "lc2EarlierRequests", "lc2BackToNewRequests", "lc2Close"])
    assert.ok(hasBoth(k), k);
});

test("N-9: the deletion refusal is the owner's exact wording", () => {
  assert.ok(translations.includes('lc2DeleteCommitted: "You can\'t delete your account while you are part of an active blood-request commitment. Complete or resolve that commitment first."'));
});

test("dock: counts, the top item's action and short party name, countdown", () => {
  const dock = m.dockContent({ activeCount: 3, needsYouCount: 1, top: card() }, NOW);
  assert.equal(dock.activeCount, 3);
  assert.equal(dock.needsYouCount, 1);
  assert.equal(dock.actionKey, "lc2ActConfirmArrangement");
  assert.equal(dock.party, "Usman J.");
  assert.equal(dock.countdown.urgent, true, "under 3 hours left turns red");
});

test("dock: no action shown when nothing waits on the user; hidden with no active card", () => {
  const dock = m.dockContent({ activeCount: 1, needsYouCount: 0, top: card({ needsYou: false }) }, NOW);
  assert.equal(dock.actionKey, null);
  assert.equal(m.dockContent({ activeCount: 0, needsYouCount: 0, top: null }, NOW), null);
  // the donor sees the seeker's name
  assert.equal(m.dockContent({ activeCount: 1, needsYouCount: 0, top: card({ role: "donor", needsYou: false }) }, NOW).party, "Ali R.");
});

test("shortName and the filter badge count", () => {
  assert.equal(m.shortName("Usman"), "Usman");
  assert.equal(m.shortName("  "), "");
  assert.equal(m.shortName("Muhammad Usman Javed"), "Muhammad J.");
  assert.equal(m.activeFilterCount({}), 0);
  assert.equal(m.activeFilterCount({ sort: "needs_action" }), 0);
  assert.equal(m.activeFilterCount({ sort: "newest", days: 7 }), 2);
});

test("Step 8 refusals are recognised only for their own codes", () => {
  const e = (status, data) => ({ response: { status, data } });
  assert.deepEqual(m.accountDeletionRefused(e(409, { code: "ACCOUNT_COMMITTED", cardId: "c9", message: "x" })), { cardId: "c9", message: "x" });
  assert.equal(m.accountDeletionRefused(e(409, { code: "REQUEST_CHANGED" })), null);
  assert.equal(m.accountDeletionRefused(e(500, {})), null);
  assert.equal(m.accountDeletionRefused(null), null);
  assert.equal(m.switchLockedCommitted(e(409, { code: "SWITCH_LOCKED_COMMITTED" })), true);
  assert.equal(m.switchLockedCommitted(e(403, { code: "SWITCH_LOCKED_COMMITTED" })), false);
});

test("the Requests tab, Home dock and switch only appear with the server's v2 answer", () => {
  const tab = read("app/(tabs)/requests.tsx");
  assert.match(tab, /engine === "v2" && !showEarlier/);
  const dock = read("src/components/LifecycleDock.tsx");
  assert.match(dock, /isV2.current = \(await fetchRequestEngine\(\)\) === "v2"/);
  assert.match(dock, /if \(isV2.current\) load\(\)/);
  const sw = read("src/components/LifecycleAvailabilitySwitch.tsx");
  assert.match(sw, /engine !== "v2"/);
});

test("Step 9: Help on every card, Report a Problem only when the server allows it, strings in both languages", () => {
  for (const k of ["lc2Help", "lc2ReportProblem", "lc2ReportHint", "lc2ReportPlaceholder", "lc2ReportSend", "lc2ReportSentTitle", "lc2ReportSentBody"]) assert.ok(hasBoth(k), k);
  const cardSrc = read("src/components/LifecycleRequestCard.tsx");
  assert.match(cardSrc, /onReportProblem && card\.canReportProblem/);
  const screen = read("app/lifecycle/card/[cardId].tsx");
  assert.match(screen, /requestsV2Api\.reportProblem\(card\.id, reportText\.trim\(\), reportKey\.current\)/);
  assert.match(read("src/api/requests.ts"), /\/v2\/cards\/\$\{cardId\}\/problem-report/);
});
