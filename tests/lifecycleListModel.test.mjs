// Phase 1, Step 8 (app): Requests screen and Home dock display rules (boards 04,
// 05, 10–15) and the Step 8 server refusals.
// Run: npx tsx --test tests/lifecycleListModel.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import * as m from "../src/utils/lifecycleListModel.ts";

const read = (p) => readFileSync(`${process.cwd()}/${p}`, "utf8");
const translations = read("src/i18n/translations.ts");
const hasBoth = (k) => (translations.match(new RegExp(`\\b${k}:`, "g")) || []).length === 2;

const H = 3600 * 1000;
const NOW = Date.UTC(2026, 0, 5, 4, 0, 0); // 09:00 PKT
const key = (k) => k; // a "translator" that returns the text key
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
  for (const k of ["lc2DockActive", "lc2DockNeedYou", "lc2DockLeft", "lc2YourCommitment", "lc2GroupOnHoldCommitted", "lc2ReleaseNote",
    "lc2DeleteCommitted", "lc2OpenRequest", "lc2SwitchTitle", "lc2SwitchOffOpenCards", "lc2RequestsForYou", "lc2Close"])
    assert.ok(hasBoth(k), k);
});

test("N-9: the deletion refusal is the owner's exact wording", () => {
  assert.ok(translations.includes('lc2DeleteCommitted: "You can\'t delete your account while you are part of an active blood-request commitment. Complete or resolve that commitment first."'));
});

test("dock: counts, the top item's action and short party name, countdown", () => {
  const dock = m.dockContent({ activeCount: 3, needsYouCount: 1, top: card() }, NOW, null, key);
  assert.equal(dock.activeCount, 3);
  assert.equal(dock.needsYouCount, 1);
  assert.equal(dock.action, "lc2ActConfirmArrangement");
  assert.equal(dock.party, "Usman J.");
  assert.equal(dock.countdown.urgent, true, "under 3 hours left turns red");
});

test("dock: no action shown when nothing waits on the user; hidden with no active card", () => {
  const dock = m.dockContent({ activeCount: 1, needsYouCount: 0, top: card({ needsYou: false }) }, NOW, null, key);
  assert.equal(dock.action, null);
  assert.equal(m.dockContent({ activeCount: 0, needsYouCount: 0, top: null }, NOW, null, key), null);
  // the donor sees the seeker's name
  assert.equal(m.dockContent({ activeCount: 1, needsYouCount: 0, top: card({ role: "donor", needsYou: false }) }, NOW, null, key).party, "Ali R.");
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

test("the old request screens, their endpoints and the engine switch are gone", () => {
  const files = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) walk(`${dir}/${e.name}`);
      else if (/\.tsx?$/.test(e.name)) files.push(`${dir}/${e.name}`);
    }
  };
  walk("app");
  walk("src");
  const gone = /REQUEST_LIFECYCLE_V2|fetchRequestEngine|fetchEngineState|useDonorRequests|\/seeker\/(send-request|cancel-request|complete|my-requests)|\/donors\/(accept|reject|mark-donated|start-donation|cannot-donate|my-requests)|blood_request_status_updated/;
  assert.deepEqual(files.filter((f) => gone.test(read(f))), []);
  assert.match(read("app/(tabs)/requests.tsx"), /<LifecycleRequestsView/);
  assert.match(read("src/components/LifecycleRequestsView.tsx"), /<BloodBankRequests tab=\{tab\}/, "requests to blood banks stay on the Requests screen");
});

test("Step 9: Help on every card, Report a Problem only when the server allows it, strings in both languages", () => {
  for (const k of ["lc2Help", "lc2ReportProblem", "lc2ReportHint", "lc2ReportPlaceholder", "lc2ReportSend", "lc2ReportSentTitle", "lc2ReportSentBody"]) assert.ok(hasBoth(k), k);
  const cardSrc = read("src/components/LifecycleRequestCard.tsx");
  assert.match(cardSrc, /onReportProblem && card\.canReportProblem/);
  const screen = read("src/components/LifecycleLiveCard.tsx");
  assert.match(screen, /requestsV2Api\.reportProblem\(card\.id, reportText\.trim\(\), reportKey\.current\)/);
  assert.match(read("src/api/requests.ts"), /\/v2\/cards\/\$\{cardId\}\/problem-report/);
});

// ------------------------------------------------------------------ Streak campaigns as one item (audit issues 3, 4, 5)
const campaign = (over = {}) => ({
  id: "r9", kind: "campaign", engine: "v2", role: "seeker", method: "streak", requestId: "r9", bloodGroup: "B+", final: null,
  deadline: { kind: "campaign_decision", at: new Date(NOW + 2 * H).toISOString(), pktTime: "11:00 AM", pktDate: "2026-01-05", remainingMs: 2 * H },
  campaign: { status: "awaiting_decision", unitsTotal: 3, counts: { completed: 1, in_progress: 1, open: 1 }, units: [], cd: null, unlimited: false },
  attention: { kind: "campaign_decision", at: new Date(NOW + 2 * H).toISOString(), count: 2 },
  donorNames: [], holdReasons: [], createdAt: null, version: 1, needsYou: true, historyGroup: null,
  ...over,
});

test("a campaign is one dock item: its decision, its name and a red countdown", () => {
  const dock = m.dockContent({ activeCount: 2, needsYouCount: 1, top: campaign() }, NOW, null, key);
  assert.deepEqual([dock.activeCount, dock.needsYouCount, dock.action, dock.party], [2, 1, "lc2CampaignNeedsDecision", "lc2CampaignTitle"]);
  assert.equal(dock.countdown.whatKey, "lc2CdCampaignDecisionDue");
  assert.equal(dock.countdown.urgent, true);
});

test("a campaign shows a donor's action by name, or the Unit that needs a donor", () => {
  const confirm = campaign({ attention: { kind: "confirm_arrangement", at: null, cardId: "c1", donorName: "Usman Javed", count: 1 } });
  const dock = m.dockContent({ activeCount: 1, needsYouCount: 1, top: confirm }, NOW, null, key);
  assert.deepEqual([dock.action, dock.party], ["lc2ActConfirmArrangement", "Usman J."]);
  assert.equal(m.attentionText({ kind: "open_unit", unitNumber: 2 }, () => "Unit {n} needs a donor"), "Unit 2 needs a donor");
});

test("a campaign with nothing waiting shows its deadline and no action", () => {
  const quiet = campaign({ needsYou: false, attention: null, deadline: { ...campaign().deadline, kind: "cd" } });
  const dock = m.dockContent({ activeCount: 1, needsYouCount: 0, top: quiet }, NOW, null, key);
  assert.equal(dock.action, null);
  assert.equal(dock.countdown.whatKey, "lc2CdCampaignDeadline");
  assert.equal(m.itemCountdown({ ...quiet, deadline: null }, NOW), null, "Unlimited has no countdown");
});

test("a campaign opens the campaign screen, a card opens the card", () => {
  assert.deepEqual(m.itemRoute(campaign()), { pathname: "/lifecycle/campaign/[requestId]", params: { requestId: "r9" } });
  assert.deepEqual(m.itemRoute(card()), { pathname: "/lifecycle/card/[cardId]", params: { cardId: "c1" } });
  for (const f of ["src/components/LifecycleDock.tsx", "src/components/LifecycleRequestsView.tsx", "src/components/LifecycleDonorHome.tsx"]) assert.match(read(f), /<LifecycleItemRow /, f);
});

test("the dock steps through campaigns and cards alike", () => {
  const items = m.dockItems({ top: campaign(), commitment: null, groups: { needs_you: [campaign(), card()] } });
  assert.deepEqual(items.map((x) => x.id), ["r9", "c1"]);
});

test("the Requests badge and the drawer show the same number as the dock", () => {
  assert.match(read("src/hooks/useTabCounts.ts"), /setRequests\(await fetchRequestBadge\(/);
  assert.match(read("src/components/SideDrawer.tsx"), /fetchRequestBadge\(mode\)/);
});

test("campaign, calendar and alert texts exist in both languages", () => {
  for (const k of ["lc2CampaignNeedsDecision", "lc2CampaignNeedsCheckin", "lc2CampaignNeedsDonor", "lc2CampaignMoreWaiting", "lc2CalPrevious", "lc2CalNext", "lc2CalPast", "lc2CalTooSoon",
    "lc2ApptChangeTo", "lc2ApptPickNewDate", "availAlertOn", "availCancelAlert", "availAlertCancelledOn", "availAlertNotOffered", "donorCantTakeRequests", "availNothingSent", "notifyMeConfirmTemplate"])
    assert.ok(hasBoth(k), k);
});

test("the donor alert says what it does, never why the donor can't take requests", () => {
  assert.ok(translations.includes("Alert set. You'll get one notification when {name} is available for new requests in the app."));
  assert.ok(translations.includes("You cancelled your alert on {date}. You can set it again any time."));
  const profile = read("app/donor-profile/[id].tsx");
  assert.match(profile, /alertOffered/);
  assert.doesNotMatch(profile, /DONOR_COMMITTED|DONOR_RESTRICTED|committed elsewhere/i);
});

test("the appointment date is a calendar in both places, not a row of chips", () => {
  for (const f of ["app/lifecycle/new.tsx", "app/lifecycle/appointment/[requestId].tsx"]) {
    const src = read(f);
    assert.match(src, /<LifecycleAppointmentCalendar/, f);
    assert.doesNotMatch(src, /appointmentDays/, f);
  }
});

test("a confirmation asked from the Home sheet opens above the sheet", () => {
  const dock = read("src/components/LifecycleDock.tsx");
  assert.match(dock, /<BottomSheet visible=\{open\}[\s\S]*<AlertProvider>[\s\S]*<ReleaseAll[\s\S]*<\/AlertProvider>\s*<\/BottomSheet>/);
});
