// Run with:  node --experimental-strip-types --test tests/requestLifecycle.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  ACCEPTED_FAMILY,
  ACTIVE_STATUSES,
  CLOSED_STATUSES,
  STATUS_BADGE,
  badgeFor,
  donorActionsFor,
  donorTabFor,
  formatCountdown,
  formatExactDateTime,
  isAcceptedFamily,
  isActiveStatus,
  needsEscalation,
  needsRenotifyLabel,
  NUDGE_COOLDOWN_MS,
  nudgeRemainingSec,
  seekerActionsFor,
  seekerTabFor,
} from "../src/utils/requestLifecycle.ts";

const ALL = [...ACTIVE_STATUSES, ...CLOSED_STATUSES];

test("every status is either active or closed, and has a badge", () => {
  assert.equal(new Set(ALL).size, ALL.length, "no status is in both groups");
  for (const s of ALL) assert.ok(STATUS_BADGE[s], `badge for ${s}`);
  assert.equal(badgeFor("nonsense").label, "lcStPending", "unknown falls back safely");
});

test("seeker: Accepted shows Message + Lock + Release", () => {
  const a = seekerActionsFor("accepted");
  assert.deepEqual([a.message, a.lock, a.release], [true, true, true]);
  assert.equal(a.markComplete, false);
  assert.equal(a.agree, false);
});

test("seeker: Mark Complete and Yes, Agree are gated by the lifecycle", () => {
  assert.equal(seekerActionsFor("donation_started").agree, true);
  assert.equal(seekerActionsFor("donation_started").markComplete, false, "not before Yes, Agree");
  assert.equal(seekerActionsFor("donation_agreed").markComplete, true);
  assert.equal(seekerActionsFor("donation_agreed").agree, false);
  for (const s of ["pending", "accepted", "locked", "on_hold", "completed", "expired", "released"]) {
    assert.equal(seekerActionsFor(s).markComplete, false, s);
  }
});

test("seeker: Lock only from Accepted; Release not once the donation is under way", () => {
  assert.equal(seekerActionsFor("locked").lock, false);
  assert.equal(seekerActionsFor("locked").release, true);
  assert.equal(seekerActionsFor("on_hold").release, true);
  assert.equal(seekerActionsFor("donation_started").release, false);
  assert.equal(seekerActionsFor("donation_agreed").release, false);
  assert.equal(seekerActionsFor("released").lock, false);
});

test("donor: Donation Started only when Locked; hidden / disabled otherwise", () => {
  assert.equal(donorActionsFor("locked").startDonation, true);
  assert.equal(donorActionsFor("on_hold").startDonation, false, "disabled while On Hold");
  assert.equal(donorActionsFor("accepted").startDonation, false);
});

test("donor: 'I have donated blood' is hidden until the seeker agreed", () => {
  for (const s of ["accepted", "locked", "on_hold", "donation_started"]) {
    assert.equal(donorActionsFor(s).iHaveDonated, false, s);
  }
  assert.equal(donorActionsFor("donation_agreed").iHaveDonated, true);
  assert.equal(donorActionsFor("donation_agreed", "2026-10-20T00:00:00Z").iHaveDonated, false, "no double submit");
});

test("donor: can't-donate is available before the start, hidden once Donation Started succeeded", () => {
  assert.equal(donorActionsFor("accepted").cannotDonate, false);
  for (const s of ["locked", "on_hold", "donation_agreed"]) {
    assert.equal(donorActionsFor(s).cannotDonate, true, s);
  }
  // hidden immediately after Donation Started, and while the seeker's answer is Not Yet
  assert.equal(donorActionsFor("donation_started").cannotDonate, false);
  assert.equal(donorActionsFor("seeker_not_yet").cannotDonate, false);
  assert.equal(donorActionsFor("donation_agreed", "2026-10-20T00:00:00Z").cannotDonate, false);
});

test("donor: after Donation Started / Not Yet the start button never comes back", () => {
  assert.equal(donorActionsFor("locked").startDonation, true);
  assert.equal(donorActionsFor("donation_started").startDonation, false);
  assert.equal(donorActionsFor("seeker_not_yet").startDonation, false);
  assert.equal(donorActionsFor("donation_started").message, true, "Chat with Seeker stays");
  assert.equal(donorActionsFor("seeker_not_yet").message, true, "Chat with Seeker stays");
});

test("donor: reminder only while the seeker said Not Yet", () => {
  assert.equal(donorActionsFor("seeker_not_yet").nudgeSeeker, true);
  for (const s of ["accepted", "locked", "on_hold", "donation_started", "donation_agreed", "expired"]) {
    assert.equal(donorActionsFor(s).nudgeSeeker, false, s);
  }
  assert.equal(donorActionsFor("seeker_not_yet").iHaveDonated, false, "completion stays gated");
});

test("seeker: Not Yet keeps Yes, Agree / Not Yet / Message / Report, never Lock or Release", () => {
  const a = seekerActionsFor("seeker_not_yet");
  assert.deepEqual([a.agree, a.notYet, a.message, a.report], [true, true, true, true]);
  assert.deepEqual([a.lock, a.release, a.markComplete], [false, false, false]);
});

test("seeker_not_yet is active, in the accepted family, has a badge, donor tab = accepted", () => {
  assert.ok(ACTIVE_STATUSES.includes("seeker_not_yet"));
  assert.ok(ACCEPTED_FAMILY.includes("seeker_not_yet"));
  assert.ok(STATUS_BADGE.seeker_not_yet);
  assert.equal(donorTabFor("seeker_not_yet"), "accepted");
  assert.equal(seekerTabFor("seeker_not_yet"), "active");
  assert.equal(needsRenotifyLabel("seeker_not_yet"), false);
});

test("reminder cooldown is measured on the server clock and capped at 10 minutes", () => {
  const last = "2026-10-20T10:00:00.000Z";
  const t0 = Date.parse(last);
  assert.equal(NUDGE_COOLDOWN_MS, 10 * 60 * 1000);
  assert.equal(nudgeRemainingSec(null), 0);
  assert.equal(nudgeRemainingSec("garbage"), 0);
  assert.equal(nudgeRemainingSec(last, 0, t0), 600);
  assert.equal(nudgeRemainingSec(last, 0, t0 + 4 * 60 * 1000), 360);
  assert.equal(nudgeRemainingSec(last, 0, t0 + 10 * 60 * 1000), 0);
  assert.equal(nudgeRemainingSec(last, 0, t0 + 11 * 60 * 1000), 0);
  // device clock 5 min SLOW, server ahead by 5 min: the offset corrects it
  assert.equal(nudgeRemainingSec(last, 5 * 60 * 1000, t0 - 5 * 60 * 1000 + 4 * 60 * 1000), 360);
  // a device clock set far into the past can never show more than the 10 minute window
  assert.equal(nudgeRemainingSec(last, 0, t0 - 3 * 3600 * 1000), 600);
  assert.equal(formatCountdown(545), "9:05");
  assert.equal(formatCountdown(0), "0:00");
  assert.equal(formatCountdown(-3), "0:00");
});

test("escalation guidance starts from the second Not Yet only", () => {
  assert.equal(needsEscalation("seeker_not_yet", 1), false);
  assert.equal(needsEscalation("seeker_not_yet", 2), true);
  assert.equal(needsEscalation("seeker_not_yet", 5), true);
  assert.equal(needsEscalation("seeker_not_yet", undefined), false);
  assert.equal(needsEscalation("donation_started", 3), false);
});

test("grouping: Active vs History, Waiting / In progress / History", () => {
  assert.equal(seekerTabFor("pending"), "active");
  assert.equal(seekerTabFor("on_hold"), "active");
  assert.equal(seekerTabFor("expired"), "history");
  assert.equal(seekerTabFor("auto_released"), "history");
  assert.equal(donorTabFor("pending"), "waiting");
  assert.equal(donorTabFor("locked"), "accepted");
  assert.equal(donorTabFor("expired"), "history", "expired leaves the donor's active lists");
  assert.equal(donorTabFor("completed"), "history");
});

test("closed statuses return to Notify / Re-notify; open ones do not", () => {
  for (const s of ["expired", "released", "auto_released", "donor_unable", "reported"]) {
    assert.equal(needsRenotifyLabel(s), true, s);
    assert.equal(isActiveStatus(s), false, s);
  }
  for (const s of ACTIVE_STATUSES) assert.equal(needsRenotifyLabel(s), false, s);
  assert.equal(needsRenotifyLabel("completed"), false);
  assert.equal(needsRenotifyLabel(null), false);
});

test("accepted family = chat / contact visible", () => {
  assert.deepEqual([...ACCEPTED_FAMILY], ["accepted", "locked", "on_hold", "donation_started", "seeker_not_yet", "donation_agreed"]);
  assert.equal(isAcceptedFamily("pending"), false);
  assert.equal(isAcceptedFamily("completed"), false);
});

test("exact expiry date/time, in the app's locale convention, never a countdown", () => {
  const iso = "2026-10-20T00:00:00.000Z";
  const en = formatExactDateTime(iso, "en");
  assert.match(en, /2026/);
  assert.match(en, /Oct|Nov|Sep/); // timezone-shifted day is still the same month family
  assert.doesNotMatch(en, /hour|minute|left|remaining/i);
  assert.equal(formatExactDateTime(null, "en"), "");
  assert.equal(formatExactDateTime("not a date", "en"), "");
  assert.notEqual(formatExactDateTime(iso, "ur"), "", "Urdu locale renders too");
});

test("exact format matches the product example in en-US", () => {
  const d = new Date(2026, 9, 20, 0, 0, 0); // local time Oct 20, 2026 12:00 AM
  assert.equal(formatExactDateTime(d, "en"), "Oct 20, 2026, 12:00 AM");
});
