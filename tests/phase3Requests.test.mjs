// Phase 3 regression tests that run the REAL app modules (no re-implementation):
//   notification routing / deep links, request status groups + action gating, en/ur parity.
// Run: node --experimental-strip-types --import ./tests/mocks/verify/register.mjs --test tests/phase3Requests.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  parseNotificationPayload,
  resolveRouteTarget,
  NOTIFICATION_ROUTE_MAP,
} from "../src/utils/notificationRouting.ts";
import {
  ACTIVE_STATUSES,
  ACCEPTED_FAMILY,
  CLOSED_STATUSES,
  seekerActionsFor,
  donorActionsFor,
  seekerTabFor,
  donorTabFor,
  badgeFor,
  STATUS_BADGE,
} from "../src/utils/requestLifecycle.ts";
import { translations } from "../src/i18n/translations.ts";

const ID = "64b7f0c2a1b2c3d4e5f60718";
const ID2 = "64b7f0c2a1b2c3d4e5f60719";

// ---- 1. a freshly notified request lands in the seeker's ACTIVE group and is cancellable ------
test("a pending (just notified) request is Active for the seeker and Waiting for the donor", () => {
  assert.equal(seekerTabFor("pending"), "active");
  assert.equal(donorTabFor("pending"), "waiting");
  assert.ok(ACTIVE_STATUSES.includes("pending"));
});

test("every status is either Active or Closed, never both, never neither", () => {
  const all = Object.keys(STATUS_BADGE);
  for (const s of all) {
    const a = ACTIVE_STATUSES.includes(s);
    const c = CLOSED_STATUSES.includes(s);
    assert.ok(a !== c, `${s} must be in exactly one group`);
  }
  assert.equal(all.length, ACTIVE_STATUSES.length + CLOSED_STATUSES.length);
});

test("every status has a badge with a label that exists in English and Urdu", () => {
  for (const s of Object.keys(STATUS_BADGE)) {
    const { label } = badgeFor(s);
    assert.ok(translations.en[label], `en missing ${label}`);
    assert.ok(translations.ur[label], `ur missing ${label}`);
  }
});

// ---- 2. Message / Lock / Release (spec B) and agreement gate (spec E) -------------------------
test("Accepted: Message + Lock + Release are all offered", () => {
  const a = seekerActionsFor("accepted");
  assert.deepEqual([a.message, a.lock, a.release], [true, true, true]);
  assert.equal(a.markComplete, false);
});

test("Locked / On hold: Message + Release, but no second Lock", () => {
  for (const s of ["locked", "on_hold"]) {
    const a = seekerActionsFor(s);
    assert.equal(a.lock, false, s);
    assert.equal(a.release, true, s);
    assert.equal(a.message, true, s);
  }
});

test("Pending offers no Message / Lock / Release (nothing accepted yet)", () => {
  const a = seekerActionsFor("pending");
  assert.deepEqual([a.message, a.lock, a.release, a.agree, a.markComplete], [false, false, false, false, false]);
});

test("Donation Started shows Yes, Agree and Message; Mark Complete only after agreement", () => {
  const started = seekerActionsFor("donation_started");
  assert.equal(started.agree, true);
  assert.equal(started.message, true);
  assert.equal(started.markComplete, false);
  assert.equal(seekerActionsFor("donation_agreed").markComplete, true);
  for (const s of ACTIVE_STATUSES.filter((x) => x !== "donation_agreed")) {
    assert.equal(seekerActionsFor(s).markComplete, false, `${s} must not allow completion`);
  }
});

test("donor: 'I have donated blood' is hidden until the seeker agreed, and after it was pressed", () => {
  for (const s of ACTIVE_STATUSES.filter((x) => x !== "donation_agreed")) {
    assert.equal(donorActionsFor(s).iHaveDonated, false, s);
  }
  assert.equal(donorActionsFor("donation_agreed").iHaveDonated, true);
  assert.equal(donorActionsFor("donation_agreed", "2026-10-26T10:00:00Z").iHaveDonated, false);
});

test("donor: Donation Started only from Locked (On hold is disabled)", () => {
  assert.equal(donorActionsFor("locked").startDonation, true);
  for (const s of ["on_hold", "accepted", "pending", "donation_started", "donation_agreed"]) {
    assert.equal(donorActionsFor(s).startDonation, false, s);
  }
});

test("seeker Report is offered only once a donor is locked / engaged", () => {
  for (const s of ["locked", "donation_started", "seeker_not_yet", "donation_agreed"]) assert.equal(seekerActionsFor(s).report, true, s);
  for (const s of ["pending", "accepted", "on_hold", "released", "expired"]) assert.equal(seekerActionsFor(s).report, false, s);
});

test("accepted family has chat; closed statuses never offer actions", () => {
  for (const s of ACCEPTED_FAMILY) assert.equal(seekerActionsFor(s).message, true, s);
  for (const s of CLOSED_STATUSES) {
    const a = seekerActionsFor(s);
    assert.ok(!a.lock && !a.release && !a.agree && !a.markComplete, `${s} must offer no action`);
  }
});

// ---- 3. notification deep links (validated ids, exact request, safe on stale) ----------------
const SEEKER_TYPES = Object.entries(NOTIFICATION_ROUTE_MAP).filter(([, v]) => v.roles.includes("seeker")).map(([k]) => k);
const DONOR_TYPES = Object.entries(NOTIFICATION_ROUTE_MAP).filter(([, v]) => v.roles.includes("donor")).map(([k]) => k);

test("every mapped notification type parses for its intended role and keeps the exact request id", () => {
  for (const t of SEEKER_TYPES) {
    const p = parseNotificationPayload({ type: t, role: "seeker", requestType: "direct", requestId: ID });
    assert.ok(p, `seeker ${t}`);
    assert.equal(p.requestId, ID);
  }
  for (const t of DONOR_TYPES) {
    const p = parseNotificationPayload({ type: t, role: "donor", requestType: "direct", requestId: ID });
    assert.ok(p, `donor ${t}`);
  }
});

test("wrong role, bad ids and unknown types are rejected (nothing is opened)", () => {
  assert.equal(parseNotificationPayload({ type: "donor_locked", role: "seeker", requestType: "direct", requestId: ID }), null);
  assert.equal(parseNotificationPayload({ type: "donor_locked", role: "donor", requestType: "direct", requestId: "../etc/passwd" }), null);
  assert.equal(parseNotificationPayload({ type: "donor_locked", role: "donor", requestType: "direct", requestId: "123" }), null);
  assert.equal(parseNotificationPayload({ type: "nope", role: "donor", requestType: "direct", requestId: ID }), null);
  assert.equal(parseNotificationPayload({ type: "donor_locked", role: "donor", requestType: "weird", requestId: ID }), null);
  assert.equal(parseNotificationPayload({ type: "donor_locked", role: "donor", requestType: "direct", requestId: ID, notificationId: "zzz" }), null);
  assert.equal(parseNotificationPayload(null), null);
  assert.equal(parseNotificationPayload("text"), null);
});

test("deep link opens the Requests tab on the exact request and the tab it is in NOW", () => {
  const p = parseNotificationPayload({ type: "request_accepted", role: "seeker", requestType: "direct", requestId: ID });
  const open = resolveRouteTarget(p, { requestId: ID, role: "seeker", requestType: "direct", status: "locked" });
  assert.equal(open.pathname, "/(tabs)/requests");
  assert.equal(open.params.focus, ID);
  assert.equal(open.params.tab, "active");
  const closed = resolveRouteTarget(p, { requestId: ID, role: "seeker", requestType: "direct", status: "released" });
  assert.equal(closed.params.tab, "history");
  const donor = parseNotificationPayload({ type: "donor_locked", role: "donor", requestType: "direct", requestId: ID2 });
  const d = resolveRouteTarget(donor, { requestId: ID2, role: "donor", requestType: "direct", status: "locked" });
  assert.equal(d.params.focus, ID2);
  assert.equal(d.params.tab, "accepted");
});

test("stale / deleted request: falls back to the plain Requests list, never a broken screen", () => {
  const p = parseNotificationPayload({ type: "request_expired", role: "seeker", requestType: "direct", requestId: ID });
  const t = resolveRouteTarget(p, null);
  assert.equal(t.pathname, "/(tabs)/requests");
  assert.equal(t.params.focus, undefined);
});

// ---- 4. English / Urdu parity ----------------------------------------------------------------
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
