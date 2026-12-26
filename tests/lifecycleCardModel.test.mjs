// Phase 1, Step 3 (app): display rules of the new Request Lifecycle card (boards
// 02, 07, 16) and the new request flow wiring.
// Run: npx tsx --test tests/lifecycleCardModel.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as m from "../src/utils/lifecycleCardModel.ts";

const read = (p) => readFileSync(`${process.cwd()}/${p}`, "utf8");
const translations = read("src/i18n/translations.ts");
const hasBoth = (k) => (translations.match(new RegExp(`\\b${k}:`, "g")) || []).length === 2;

const H = 3600 * 1000;
const NOW = Date.UTC(2026, 0, 5, 4, 0, 0); // 09:00 PKT
const card = (over = {}) => ({
  id: "c1",
  engine: "v2",
  role: "donor",
  method: "simple",
  requestId: "r1",
  unitId: "u1",
  bloodGroup: "O+",
  stage: "pending",
  label: null,
  holdReasons: [],
  final: null,
  deadline: { kind: "t1", at: new Date(NOW + 5 * H).toISOString(), pktTime: "2:00 PM", pktDate: "2026-01-05", remainingMs: 5 * H },
  validity: { hours: 24, unlimited: false },
  allowedActions: [
    { action: "accept", enabled: true, reason: null },
    { action: "cant_help_now", enabled: true, reason: null },
  ],
  chatState: "none",
  version: 0,
  createdAt: null,
  acceptedAt: null,
  contactShared: false,
  seeker: { id: "s", name: "Ali", phone: "" },
  location: { province: "Punjab", city: "Lahore", addressLine: "" },
  donor: { id: "d" },
  ...over,
});

test("countdown: '[What] by [PKT] · [time left]', per role, red under 3 hours", () => {
  const c = m.countdown(card(), NOW);
  assert.deepEqual(c, { whatKey: "lc2CdRespondBy", when: "2:00 PM", left: "5h", urgent: false, overdue: false });
  assert.equal(m.countdown(card({ role: "seeker" }), NOW).whatKey, "lc2CdValidUntil");
  assert.equal(m.countdown(card(), NOW + 2.5 * H).urgent, true);
  assert.equal(m.countdown(card(), NOW + 6 * H).overdue, true);
  // another PKT day shows the date
  const later = card({ deadline: { kind: "post_accept", at: new Date(NOW + 30 * H).toISOString(), pktTime: "3:00 PM", pktDate: "2026-01-06", remainingMs: 30 * H } });
  assert.equal(m.countdown(later, NOW).when, "6 Jan, 3:00 PM");
  assert.equal(m.countdown(later, NOW).left, "1d 6h");
  assert.equal(m.countdown(later, NOW).whatKey, "lc2CdChooseBy");
  assert.equal(m.countdown(card({ deadline: null }), NOW), null);
  assert.equal(m.countdown(card({ deadline: { ...card().deadline, kind: "mystery" } }), NOW), null);
});

test("formatLeft", () => {
  assert.equal(m.formatLeft(0), "<1m");
  assert.equal(m.formatLeft(45 * 60000), "45m");
  assert.equal(m.formatLeft(7 * H + 20 * 60000), "7h 20m");
  assert.equal(m.formatLeft(2 * H), "2h");
  assert.equal(m.formatLeft(52 * H), "2d 4h");
  assert.equal(m.formatLeft(-5), "<1m");
});

test("primary action follows K.1 / K.2; ending actions are red", () => {
  assert.equal(m.primaryAction(card()), "accept");
  assert.equal(m.primaryAction(card({ role: "seeker", allowedActions: [{ action: "cancel_request", enabled: true, reason: null }] })), null);
  // decision window: Accept disabled, so no filled button for the donor
  assert.equal(m.primaryAction(card({ allowedActions: [{ action: "accept", enabled: false, reason: "DECISION_WINDOW" }, { action: "cant_help_now", enabled: true, reason: null }] })), null);
  const heldSeeker = card({ role: "seeker", holdReasons: ["donor_busy"], allowedActions: [{ action: "no_longer_need", enabled: true, reason: null }] });
  assert.equal(m.primaryAction(heldSeeker), "no_longer_need");
  assert.equal(m.isEndingAction("cant_help_now"), true);
  assert.equal(m.isEndingAction("accept"), false);
});

test("disabled reasons", () => {
  assert.equal(m.disabledReasonKey({ action: "accept", enabled: false, reason: "DECISION_WINDOW" }), "lc2WhyAcceptDecision");
  assert.equal(m.disabledReasonKey({ action: "choose", enabled: false, reason: "DECISION_WINDOW" }), "lc2WhyChooseDecision");
  assert.equal(m.disabledReasonKey({ action: "extend_24h", enabled: false, reason: "LIFETIME_7_DAYS" }), "lc2WhyLifetime7Days");
  assert.equal(m.disabledReasonKey({ action: "accept", enabled: true, reason: null }), null);
});

test("chat line and next line", () => {
  assert.equal(m.chatLineKey(card()), "lc2ChatNotYet");
  assert.equal(m.chatLineKey(card({ chatState: "open", stage: "accepted" })), "lc2ChatOpen");
  assert.equal(m.chatLineKey(card({ chatState: "read_only", final: { status: "withdrawn" } })), "lc2ChatReadOnly");
  assert.equal(m.chatLineKey(card({ stage: "accepted", holdReasons: ["donor_busy"] })), "lc2ChatHeld");
  assert.equal(m.chatLineKey(card({ stage: null, final: { status: "rejected" } })), "lc2ChatNone");
  assert.equal(m.nextLineKey(card()), "lc2MovePendingDonor");
  assert.equal(m.nextLineKey(card({ role: "seeker" })), "lc2WaitDonorResponds");
  assert.equal(m.nextLineKey(card({ label: "waiting_for_seeker_decision" })), "lc2WaitSeekerDecides");
  assert.equal(m.nextLineKey(card({ role: "seeker", stage: "accepted" })), "lc2WaitDonorChooses");
  assert.equal(m.nextLineKey(card({ role: "seeker", stage: null, final: { status: "rejected" } })), "lc2EndDeclined");
  assert.equal(m.nextLineKey(card({ stage: null, final: { status: "rejected" } })), "lc2EndYouDeclined");
});

test("server refusals map to strings; anything unknown is 'This request has changed.'", () => {
  assert.equal(m.errorKey("REJECTION_BLOCK"), "lc2ErrRejectionBlock");
  assert.equal(m.errorKey("ALREADY_REQUESTED"), "lc2ErrAlreadyRequested");
  assert.equal(m.errorKey("REQUEST_CHANGED"), "lc2ErrRequestChanged");
  assert.equal(m.errorKey("SOMETHING_NEW"), "lc2ErrRequestChanged");
  assert.equal(m.errorKey(null), "lc2ErrRequestChanged");
});

test("every key the card and the flow can show has English and an Urdu draft", () => {
  const actions = ["accept", "cant_help_now", "cancel_request", "choose", "no_longer_need", "keep", "extend_24h", "make_unlimited", "remove", "find_more_donors", "release", "confirm_arrangement", "cancel_arrangement", "cancel_selection", "cant_proceed", "extend_start_time", "donation_started", "mark_complete", "remind_seeker", "checkin_still_needed", "checkin_no_longer_needed"];
  const keys = new Set(actions.map(m.actionLabelKey));
  ["DECISION_WINDOW", "LIFETIME_7_DAYS", "MAX_EXTENSIONS", "TOO_EARLY", "RECENTLY_REMINDED"].forEach((r) => {
    keys.add(m.disabledReasonKey({ action: "accept", enabled: false, reason: r }));
    keys.add(m.disabledReasonKey({ action: "choose", enabled: false, reason: r }));
  });
  for (const kind of ["t1", "pending_decision", "post_accept", "a2", "t2", "t3", "d9"]) {
    for (const role of ["seeker", "donor"]) {
      keys.add(m.countdown(card({ role, deadline: { ...card().deadline, kind } }), NOW).whatKey);
    }
  }
  ["REQUEST_CHANGED", "ALREADY_REQUESTED", "REJECTION_BLOCK", "DONOR_COMMITTED", "DONOR_UNAVAILABLE", "DONOR_RESTING", "DONOR_RESTRICTED", "DONOR_SUSPENDED", "BLOCKED", "SEEKER_BLOCKED", "ADDRESS_REQUIRED", "INVALID_VALIDITY", "NOTES_TOO_LONG"].forEach((c) => keys.add(m.errorKey(c)));
  ["lc2ChatOpen", "lc2ChatReadOnly", "lc2ChatNotYet", "lc2ChatHeld", "lc2ChatNone", "lc2StageOf", "lc2CdLeft", "lc2CdNoExpiry", "lc2LabelWaitingForSeekerDecision", "lc2LabelCommittedElsewhere"].forEach((k) => keys.add(k));
  for (const src of ["src/components/LifecycleRequestCard.tsx", "app/lifecycle/new.tsx", "app/lifecycle/card/[cardId].tsx", "src/components/LifecycleLiveCard.tsx", "src/utils/lifecycleCardModel.ts"]) {
    for (const [, k] of read(src).matchAll(/"(lc2[A-Za-z0-9]+)"/g)) keys.add(k);
  }
  ["lc2Move", "lc2Checkin"].forEach((k) => keys.delete(k)); // beginnings of keys, not keys
  const missing = [...keys].filter((k) => !hasBoth(k));
  assert.deepEqual(missing, []);
});

test("wiring: donor cards and profile open the request flow; calls carry a key and the card version", () => {
  const profile = read("app/donor-profile/[id].tsx");
  assert.match(profile, /discovery\.onSend\(donor\)/);
  assert.match(profile, /discovery\.onOpenCard\(donor\.lifecycle!\.openCardId!\)/);
  const api = read("src/api/requests.ts");
  assert.match(api, /"Idempotency-Key": key/);
  const screen = read("src/components/LifecycleLiveCard.tsx");
  assert.match(screen, /\{ version: card\.version[ ,]/);
  assert.match(screen, /if \(refusal\.card\) onCard\(refusal\.card\)/); // live state after a refusal
  const flow = read("app/lifecycle/new.tsx");
  assert.match(flow, /method: "simple"/);
  assert.match(flow, /groupFixed \?/); // donors chosen before keep their blood group
});

// ---------------------------------------------------------------- Step 4
test("held cards: next line per hold and role; confirmations; Find / Add Another Donor offer", () => {
  assert.equal(m.nextLineKey(card({ role: "seeker", stage: "accepted", holdReasons: ["donor_busy"] })), "lc2HeldDonorBusySeeker");
  assert.equal(m.nextLineKey(card({ stage: "accepted", holdReasons: ["donor_busy"] })), "lc2HeldDonorBusyDonor");
  assert.equal(m.nextLineKey(card({ stage: "accepted", holdReasons: ["unit_being_arranged"] })), "lc2HeldUnitArranged");
  assert.equal(m.nextLineKey(card({ role: "seeker", holdReasons: ["donor_busy", "unit_being_arranged"] })), "lc2HeldDonorBusySeeker");
  for (const a of ["choose", "release", "cancel_selection", "cant_help_now", "cancel_request", "no_longer_need"]) assert.equal(m.needsConfirm(a), true, a);
  assert.equal(m.needsConfirm("accept"), false);
  assert.equal(m.addDonorOffer(card({ role: "seeker" })), "add");
  assert.equal(m.addDonorOffer(card({ role: "seeker", stage: "accepted", holdReasons: ["donor_busy"] })), "find");
  assert.equal(m.addDonorOffer(card({ role: "seeker", stage: null, final: { status: "released" } })), "find");
  assert.equal(m.addDonorOffer(card({ role: "seeker", stage: null, final: { status: "cancelled_by_seeker" } })), "find");
  assert.equal(m.addDonorOffer(card({ role: "seeker", stage: null, final: { status: "donor_donated_elsewhere" }, unitOpen: true })), "find"); // T-13
  assert.equal(m.addDonorOffer(card({ role: "seeker", stage: null, final: { status: "account_closed" }, unitOpen: true })), "find"); // T-41
  assert.equal(m.addDonorOffer(card({ role: "seeker", stage: null, final: { status: "released" }, unitOpen: false })), null); // another donor filled the Unit
  assert.equal(m.addDonorOffer(card({ role: "seeker", stage: "seeker_selected" })), null);
  assert.equal(m.addDonorOffer(card()), null); // donors never get it
});

test("adding a donor happens inside the card: its own blood group and place, no detour to a search", () => {
  const live = read("src/components/LifecycleLiveCard.tsx");
  assert.doesNotMatch(live, /guided-search/);
  assert.match(live, /add_another_donor"\)\) \{\s+openAdd\("lc2FindAnotherDonor"\)/);
  assert.match(live, /<LifecycleRequestCard[\s\S]*<LifecycleAddDonor[\s\S]*<\/LifecycleRequestCard>/);
  const add = read("src/components/LifecycleAddDonor.tsx");
  assert.match(add, /requestsV2Api\.addDonor\(requestId, id, key\)/);
  assert.match(add, /<LifecycleDonorSelect [^>]*requestId=\{card\.requestId/);
  assert.doesNotMatch(add, /BloodGroupPicker|Dropdown|router/);
  assert.match(read("src/components/LifecycleRequestCard.tsx"), /card\.paused \?/);
  assert.match(read("src/api/requests.ts"), /\/v2\/donor\/release-all/);
});

test("a new donor waits On Hold only once another donor of the Unit is being arranged", () => {
  const unit = (stage, final = null) => ({ cardId: "x", donorName: "", stage, holdReasons: [], final });
  const at = (...unitDonors) => m.unitInProgress(card({ role: "seeker", unitDonors }));
  assert.equal(at(unit("pending")), false, "the first donor is Pending");
  assert.equal(at(unit("accepted"), unit("pending")), false, "the first donor is Accepted");
  for (const stage of ["seeker_selected", "arrangement_confirmed", "donation_started", "needs_attention"]) assert.equal(at(unit("pending"), unit(stage)), true, stage);
  assert.equal(at(unit("seeker_selected", { status: "released" })), false, "that arrangement ended");
  assert.equal(m.unitInProgress(card({ role: "seeker", holdReasons: ["unit_being_arranged"] })), true);
});

test("no phone number on a card, a donor profile or in any text; chat, in-app calls and the address stay", () => {
  for (const f of ["src/components/LifecycleRequestCard.tsx", "src/components/LifecycleLiveCard.tsx", "src/components/LifecycleItemRow.tsx", "src/components/DonorRow.tsx", "src/components/LifecycleAddDonor.tsx", "src/components/LifecycleDonorSelect.tsx", "src/utils/lifecycleCardModel.ts", "app/donor-profile/[id].tsx", "app/lifecycle/card/[cardId].tsx", "app/lifecycle/campaign/[requestId].tsx", "app/lifecycle/appointment/[requestId].tsx"])
    assert.doesNotMatch(read(f), /mobileNumber|contactShared|\.phone\b|phone: string|tel:/, f);
  const texts = translations.split("\n").filter((l) => /^    lc2/.test(l)).join("\n");
  assert.doesNotMatch(texts, /phone number|فون نمبر/i);
  const live = read("src/components/LifecycleLiveCard.tsx");
  assert.match(live, /startVoiceCall\(socket, router, \{ requestId: card\.id/);
  assert.match(live, /onChat=\{card\.chatState === "none" \? undefined : openChat\}/);
  const location = { province: "Punjab", city: "Lahore", addressLine: "12 Mall Road" };
  assert.equal(m.showsExactPlace(card({ role: "donor", stage: "arrangement_confirmed", location })), true);
  assert.equal(m.showsExactPlace(card({ role: "donor", stage: "accepted", location: { ...location, addressLine: "" } })), false);
  assert.equal(m.showsExactPlace(card({ role: "seeker", stage: "pending", location })), false);
  assert.equal(m.showsExactPlace(card({ role: "seeker", stage: "donation_started", location })), true);
});

// ---------------------------------------------------------------- Step 5
test("arrangement and donation: next lines per stage and role; completion lines; confirmations", () => {
  const at = (stage, role) => m.nextLineKey(card({ stage, role }));
  assert.equal(at("seeker_selected", "seeker"), "lc2MoveConfirm");
  assert.equal(at("seeker_selected", "donor"), "lc2WaitSeekerConfirms");
  assert.equal(at("arrangement_confirmed", "donor"), "lc2MoveStartDonation");
  assert.equal(at("arrangement_confirmed", "seeker"), "lc2WaitDonorStarts");
  assert.equal(at("donation_started", "seeker"), "lc2MoveMarkComplete");
  assert.equal(at("needs_attention", "donor"), "lc2NeedsAttentionNote");
  assert.equal(m.nextLineKey(card({ role: "seeker", stage: null, final: { status: "completed_seeker_confirmed" } })), "lc2NextThanks");
  assert.equal(m.nextLineKey(card({ stage: null, final: { status: "completed_seeker_confirmed" } })), "lc2NextRestDonor");
  assert.equal(m.nextLineKey(card({ role: "seeker", stage: null, final: { status: "arrangement_cancelled", by: "donor" } })), "lc2EndTheyCancelled");
  for (const a of ["confirm_arrangement", "donation_started", "mark_complete", "cant_proceed", "cancel_arrangement"]) assert.equal(m.needsConfirm(a), true, a);
  assert.equal(m.needsConfirm("extend_start_time"), false);
  assert.equal(m.needsConfirm("remind_seeker"), false);
  // primary per stage (K.1)
  const only = (stage, role, actions) => m.primaryAction(card({ stage, role, allowedActions: actions.map((a) => ({ action: a, enabled: true, reason: null })) }));
  assert.equal(only("seeker_selected", "seeker", ["confirm_arrangement", "cancel_arrangement"]), "confirm_arrangement");
  assert.equal(only("arrangement_confirmed", "donor", ["donation_started", "cant_proceed"]), "donation_started");
  assert.equal(only("arrangement_confirmed", "seeker", ["cancel_arrangement", "extend_start_time"]), null);
  assert.equal(only("donation_started", "seeker", ["mark_complete"]), "mark_complete");
});

// ---------------------------------------------------------------- Step 6
test("windows: decision lines, check-in prompts, Find More Donors opens the search", () => {
  assert.equal(m.nextLineKey(card({ role: "seeker", label: "waiting_for_seeker_decision" })), "lc2MovePendingDecision");
  assert.equal(m.nextLineKey(card({ role: "seeker", stage: "accepted", label: "waiting_for_seeker_decision" })), "lc2MoveAcceptedDecision");
  assert.equal(m.nextLineKey(card({ role: "seeker", deadline: null, checkIn: { promptedAt: "x", prompts: 1 } })), "lc2CheckinAsk");
  assert.equal(m.nextLineKey(card({ role: "seeker", deadline: null, checkIn: { promptedAt: "x", prompts: 2 } })), "lc2CheckinSecond");
  assert.equal(m.nextLineKey(card({ deadline: null, checkIn: { promptedAt: "x", prompts: 1 } })), "lc2WaitDonorResponds");
  assert.equal(m.countdown(card({ role: "seeker", deadline: { ...card().deadline, kind: "pending_decision" } }), NOW).whatKey, "lc2CdDecideBy");
  assert.equal(m.primaryAction(card({ role: "seeker", allowedActions: ["extend_24h", "make_unlimited", "remove", "find_more_donors"].map((a) => ({ action: a, enabled: true, reason: null })) })), "extend_24h");
  assert.equal(m.primaryAction(card({ role: "seeker", stage: "accepted", allowedActions: [{ action: "keep", enabled: false, reason: "LIFETIME_7_DAYS" }, { action: "no_longer_need", enabled: true, reason: null }] })), null);
  assert.match(read("src/components/LifecycleLiveCard.tsx"), /next\?\.includes\("add_another_donor"\)/);
});

// ------------------------------------------------------------------ failure, Needs Attention, outcome (G.6 to G.8)
test("failure report: the responder sees Agree / Disagree labels and a reply countdown; the reporter waits", () => {
  const base = { stage: "donation_started", label: "failure_reported", deadline: { kind: "fail", at: new Date(NOW + 20 * H).toISOString(), pktTime: "1:00 AM", pktDate: "2026-01-06", remainingMs: 20 * H } };
  const responder = card({ ...base, role: "donor", failure: { reportedBy: "seeker", reportedAt: new Date(NOW).toISOString(), byMe: false, answeredAt: null } });
  assert.equal(m.buttonLabelKey(responder, "cant_proceed"), "lc2AgreeCantProceed");
  assert.equal(m.buttonLabelKey(responder, "i_have_donated"), "lc2DisagreeIHaveDonated");
  assert.equal(m.nextLineKey(responder), "lc2MoveFailureReply");
  assert.equal(m.countdown(responder, NOW).whatKey, "lc2CdReplyBy");
  assert.equal(m.failureLabelKey(responder), "lc2LabelFailureReportedWaitDonor");
  const reporter = card({ ...base, role: "seeker", failure: { reportedBy: "seeker", reportedAt: new Date(NOW).toISOString(), byMe: true, answeredAt: null } });
  assert.equal(m.nextLineKey(reporter), "lc2WaitFailureReply");
  assert.equal(m.countdown(reporter, NOW).whatKey, "lc2CdOtherRepliesBy");
  const seekerReply = card({ ...base, role: "seeker", failure: { reportedBy: "donor", reportedAt: new Date(NOW).toISOString(), byMe: false, answeredAt: null } });
  assert.equal(m.buttonLabelKey(seekerReply, "donation_didnt_happen"), "lc2AgreeDidntHappen");
  assert.equal(m.buttonLabelKey(seekerReply, "mark_complete"), "lc2DisagreeMarkComplete");
  assert.equal(m.isEndingAction("donation_didnt_happen"), true);
});

test("Needs Attention: buttons are statements; a sent statement changes the next line", () => {
  const na = card({ stage: "needs_attention", role: "seeker", deadline: null, allowedActions: [{ action: "mark_complete", enabled: true, reason: null }, { action: "donation_didnt_happen", enabled: true, reason: null }] });
  assert.equal(m.isStatementAction(na, "mark_complete"), true);
  assert.equal(m.buttonLabelKey(na, "mark_complete"), "lc2StmtHappenedSeeker");
  assert.equal(m.statementLabelKey("cant_proceed"), "lc2StmtNotHappenedDonor");
  assert.equal(m.nextLineKey(na), "lc2NeedsAttentionNote");
  const sent = { ...na, case: { status: "open", outcome: null, appeal: { deadline: null, canAppeal: false, mine: null }, myStatement: { kind: "happened", via: "mark_complete", details: "", at: null }, otherStatementGiven: false, restriction: null } };
  assert.equal(m.nextLineKey(sent), "lc2NeedsAttentionSent");
  assert.equal(m.disabledReasonKey({ action: "mark_complete", enabled: false, reason: "STATEMENT_GIVEN" }), "lc2WhyStatementGiven");
  assert.equal(m.isStatementAction(card({ stage: "donation_started" }), "mark_complete"), false);
});

test("Admin outcome: what it means per role, appeal days left, Find Another Donor for the seeker", () => {
  const caseInfo = (status, deadlineMs, canAppeal = true) => ({ status: "closed", outcome: { status, at: new Date(NOW).toISOString(), appealedFrom: null }, appeal: { deadline: new Date(deadlineMs).toISOString(), canAppeal, mine: null }, myStatement: null, otherStatementGiven: false, restriction: null });
  const seeker = card({ role: "seeker", stage: null, deadline: null, final: { status: "closed_unverified", at: null, by: "admin" }, case: caseInfo("closed_unverified", NOW + 7 * 24 * H) });
  assert.equal(m.outcomeMeaningKey(seeker), "lc2OutcomeUnverifiedSeeker");
  assert.equal(m.appealDaysLeft(seeker, NOW), 7);
  assert.equal(m.appealDaysLeft(seeker, NOW + 6.5 * 24 * H), 1);
  assert.equal(m.appealDaysLeft(seeker, NOW + 8 * 24 * H), null);
  assert.equal(m.addDonorOffer(seeker), "find");
  const donor = card({ role: "donor", stage: null, deadline: null, final: { status: "completed_admin_verified", at: null, by: "admin" }, case: caseInfo("completed_admin_verified", NOW + 24 * H, false) });
  assert.equal(m.outcomeMeaningKey(donor), "lc2OutcomeCompletedDonor");
  assert.equal(m.appealDaysLeft(donor, NOW), null);
  assert.equal(m.nextLineKey(donor), "lc2NextRestDonor");
});

test("every new failure, statement, outcome and appeal string exists in English and Urdu", () => {
  const keys = [
    "lc2ActDonationDidntHappen", "lc2ActIHaveDonated", "lc2AgreeDidntHappen", "lc2AgreeCantProceed", "lc2DisagreeMarkComplete", "lc2DisagreeIHaveDonated",
    "lc2LabelFailureReportedWaitDonor", "lc2LabelFailureReportedWaitSeeker", "lc2CdReplyBy", "lc2CdOtherRepliesBy", "lc2WaitFailureReply", "lc2MoveFailureReply",
    "lc2NeedsAttentionSent", "lc2StmtContext", "lc2StmtPrivacy", "lc2StmtWarning", "lc2StmtSend", "lc2StmtHappenedSeeker", "lc2StmtNotHappenedSeeker",
    "lc2StmtHappenedDonor", "lc2StmtNotHappenedDonor", "lc2OutcomeTitle", "lc2OutcomeMeaning", "lc2OutcomeCompletedSeeker", "lc2OutcomeCompletedDonor",
    "lc2OutcomeNotCompletedSeeker", "lc2OutcomeNotCompletedDonor", "lc2OutcomeUnverifiedSeeker", "lc2OutcomeUnverifiedDonor", "lc2AppealDaysLeft", "lc2AppealWarning",
    "lc2AppealSent", "lc2RestrictionTitle", "lc2RestrictionSeeker", "lc2RestrictionDonor", "lc2ErrSeekerRestricted", "lc2WhyStatementGiven",
  ];
  for (const k of keys) assert.ok(hasBoth(k), k);
});

// ---- The four remaining app items (owner approval 21 Dec 2026)
const base = { role: "seeker", stage: "pending", final: null, holdReasons: [], allowedActions: [], notes: "Bed 7", requestEdit: { version: 3, addressId: "a1" } };
const appt = { date: "2026-12-30", cutoff: "2026-12-29T19:00:00.000Z", chooseOpensAt: "2026-12-27T19:00:00.000Z", dateEnd: "2026-12-30T19:00:00.000Z", multiUnit: false };

test("RL-77 edit: only the seeker of a live card; the body carries what changed and the version", () => {
  assert.equal(m.canEditRequest(base), true);
  assert.equal(m.canEditRequest({ ...base, role: "donor" }), false);
  assert.equal(m.canEditRequest({ ...base, final: { status: "withdrawn", at: null, by: null } }), false);
  assert.equal(m.canEditRequest({ ...base, requestEdit: null }), false);
  assert.equal(m.editRequestBody(base, { notes: "Bed 7 ", addressId: "a1" }), null);
  assert.deepEqual(m.editRequestBody(base, { notes: "Ward 2", addressId: "a1" }), { notes: "Ward 2", version: 3 });
  assert.deepEqual(m.editRequestBody(base, { notes: "Bed 7", addressId: "a2" }), { addressId: "a2", version: 3 });
  assert.deepEqual(m.editRequestBody(base, { notes: "", addressId: "a2" }), { notes: "", addressId: "a2", version: 3 });
  for (const k of ["lc2EditRequest", "lc2EditHint", "lc2EditSave", "lc2EditSaving", "lc2EditSavedTitle", "lc2EditSavedBody", "lc2EditClosed"]) assert.ok(hasBoth(k), k);
  const screen = read("src/components/LifecycleLiveCard.tsx");
  assert.match(screen, /canEditRequest\(card\)/);
  assert.match(screen, /\/lifecycle\/edit\/\[cardId\]/);
  assert.match(read("app/lifecycle/edit/[cardId].tsx"), /requestsV2Api\.editRequest\(card\.requestId!, body\)/);
});

test("Appointment, Arrangement Confirmed: the cutoff note for both", () => {
  const c = { ...base, stage: "arrangement_confirmed", appointment: appt };
  assert.deepEqual(m.apptNotes(c, NOW), ["lc2ApptCutoffNoEffect"]);
  assert.deepEqual(m.apptNotes({ ...c, role: "donor" }, NOW), ["lc2ApptCutoffNoEffect"]);
  assert.deepEqual(m.apptNotes({ ...c, stage: "accepted" }, NOW), []);
  assert.deepEqual(m.apptNotes({ ...c, appointment: null }, NOW), []);
  assert.deepEqual(m.apptNotes({ ...c, final: { status: "completed_seeker_confirmed", at: null, by: null } }, NOW), []);
  assert.ok(hasBoth("lc2ApptCutoffNoEffect"));
  assert.match(translations, /lc2ApptCutoffNoEffect: "The cutoff does not affect a confirmed arrangement\. Agree the exact time in Chat\."/);
});

test("Start a request and Sort by Seekability are wired", () => {
  const home = read("src/screens/SeekerDashboard.tsx");
  assert.match(home, /<LifecycleStartRequest \/>/);
  assert.match(read("src/components/FilterSheet.tsx"), /testID="fs-sort-by"/);
  assert.match(read("app/guided-search.tsx"), /gs-method-step/);
  for (const k of ["lc2StartRequest", "lc2SortDistance", "lc2SortSeekability", "lc2SortSeekabilityHint"]) assert.ok(hasBoth(k), k);
});

test("the countdown is written in the app language, in PKT", () => {
  const at = Date.UTC(2026, 0, 6, 13, 5, 0); // 6 Jan 18:05 PKT
  const c = { role: "seeker", deadline: { kind: "t1", at: new Date(at).toISOString(), pktTime: "6:05 PM", pktDate: "2026-01-06", remainingMs: 1 } };
  assert.equal(m.countdown(c, NOW).when, "6 Jan, 6:05 PM");
  assert.equal(m.countdown(c, NOW, "ur").when, "6 جنوری، 18:05");
  assert.equal(m.countdown(c, NOW, "ur").left, "\u200F1 دن 9 گھنٹے");
  const cd = { role: "seeker", deadline: { ...c.deadline, kind: "cd", at: "2026-01-07T19:00:00Z", pktTime: "12:00 AM" } };
  assert.equal(m.countdown(cd, NOW).when, "7 Jan, 24:00", "the same words as the campaign screen");
  assert.equal(m.countdown(c, at - 30 * 60000, "ur").when, "18:05");
});

test("a donor's answer to a failure report is their next move", () => {
  const card = { role: "donor", holdReasons: [], allowedActions: [{ action: "i_have_donated", enabled: true, reason: null }], failure: { byMe: false } };
  assert.equal(m.primaryAction(card), "i_have_donated");
  assert.equal(m.primaryAction({ ...card, failure: null }), null);
});

// ---------------------------------------------------------------- the card as designed (board 02)
test("buttons: one main action, ending actions in red outline, Chat once it is open", () => {
  const acts = (...a) => a.map((action) => ({ action, enabled: true, reason: null }));
  const pending = m.cardButtons(card({ stage: "pending", allowedActions: acts("accept", "cant_help_now") }));
  assert.equal(pending[0].action, "accept");
  assert.equal(pending[0].kind, "primary");
  assert.equal(pending.find((b) => b.action === "cant_help_now").kind, "ending");
  assert.equal(pending.filter((b) => b.kind === "primary").length, 1);
});

test("the lead words of a line are split off; a line without them stays whole", () => {
  assert.deepEqual(m.splitLead("Your move: confirm the arrangement."), { lead: "Your move:", text: "confirm the arrangement." });
  assert.equal(m.splitLead("Thank you. The donation is complete.").lead, "");
});

test("a request is sent with 24 hours or 2 to 7 days; Unlimited comes only later (FD T1)", () => {
  assert.deepEqual(m.VALIDITY_CHOICES.map((c) => c.hours), [24, 48, 72, 96, 120, 144, 168]);
  assert.ok(m.VALIDITY_CHOICES.every((c) => !c.unlimited));
});

test("new request: more donors for one unit each get a card; a refusal says nothing was sent", () => {
  const flow = read("app/lifecycle/new.tsx");
  assert.match(flow, /askDonors\(ids\.slice\(1\), \(id, k\) => requestsV2Api\.addDonor\(data\.request\.id, id, k\)/);
  assert.match(flow, /testID="lc-refusal"[\s\S]*lc2NothingSent[\s\S]*lc2ShowOtherDonors/);
});

test("the donor is rated from a completed card, by the seeker", () => {
  const live = read("src/components/LifecycleLiveCard.tsx");
  assert.match(live, /requestsV2Api\.rateDonor\(card\.id/);
  assert.match(read("src/api/requests.ts"), /\/v2\/cards\/\$\{cardId\}\/rating/);
});

test("every final status says why it ended, for both roles, in both languages (K.3)", () => {
  const finals = JSON.parse(read("src/constants/requestLifecycleStatuses.json")).finals.map((f) => f.key);
  for (const status of finals)
    for (const role of ["seeker", "donor"])
      for (const by of ["seeker", "donor"]) {
        const key = m.nextLineKey(card({ role, stage: null, final: { status, at: null, by } }));
        assert.ok(key && hasBoth(key), `${status} for the ${role}: ${key}`);
      }
});
