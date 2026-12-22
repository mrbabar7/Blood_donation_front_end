// Run with:  node --experimental-strip-types --test tests/organizationWorkspace.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  can,
  daysUntil,
  lotExpiryView,
  lotPayload,
  emptyLotForm,
  pktToday,
  groupTotal,
  requestActions,
  requestMeta,
  roleLabelKey,
  suspensionKey,
  // @ts-ignore TS5097: node runs the .ts file directly
} from "../src/organizations/workspace.ts";

test("owner can do everything, others only what their role lists", () => {
  assert.equal(can({ permissions: ["*"] }, "ownership.transfer"), true);
  assert.equal(can({ permissions: ["inventory.view"] }, "licence.renew"), false);
  assert.equal(can(null, "org.view"), false);
});

test("role and suspension text keys", () => {
  assert.equal(roleLabelKey("manager"), "roleManager");
  assert.equal(roleLabelKey("weird"), "roleFrontDesk");
  assert.equal(suspensionKey("licence_expired"), "suspendedLicence");
  assert.equal(suspensionKey("owner_left"), "suspendedOwnerLeft");
  assert.equal(suspensionKey("admin"), "suspendedByTeam");
});

test("request status pills depend on who is looking", () => {
  assert.equal(requestMeta("awaiting_acceptance", true).labelKey, "reqAwaitingYou");
  assert.equal(requestMeta("awaiting_acceptance", false).labelKey, "reqAwaitingNewOwner");
  assert.equal(requestMeta("approved").kind, "ok");
  assert.equal(requestMeta("something").labelKey, "reqCancelled");
});

test("actions mirror the server rules", () => {
  const draft = { type: "licence_renewal", status: "draft" };
  assert.deepEqual(requestActions(draft, { canRenew: true, startedIt: true }), { edit: true, submit: true, cancel: true, accept: false, decline: false, uploadAsTarget: false });
  assert.equal(requestActions(draft, { canRenew: false }).submit, false);
  const incoming = { type: "ownership_transfer", status: "awaiting_acceptance", youAreNewOwner: true };
  const a = requestActions(incoming);
  assert.equal(a.accept && a.decline && a.uploadAsTarget, true);
  assert.equal(a.cancel, false, "the new owner declines instead of cancelling");
  const platform = { type: "ownership_transfer", status: "awaiting_acceptance", startedByPlatform: true };
  assert.equal(requestActions(platform, { isOwner: true }).cancel, false);
  assert.equal(requestActions({ type: "licence_renewal", status: "approved" }, { isOwner: true }).cancel, false);
  assert.deepEqual(requestActions(null).accept, false);
});

test("daysUntil counts whole days", () => {
  const now = Date.parse("2026-12-22T15:00:00Z");
  assert.equal(daysUntil("2026-12-22", now), 0);
  assert.equal(daysUntil("2027-01-21", now), 30);
  assert.equal(daysUntil("2026-12-20", now), -2);
  assert.equal(daysUntil("", now), null);
});

// @ts-ignore TS5097: node runs the .ts file directly
import { activityView, agoView, alertView } from "../src/organizations/workspace.ts";

test("alerts map to text and the right action", () => {
  assert.equal(alertView({ code: "LICENCE_EXPIRING", data: { days: 9, renewalOpen: false } }).action, "renew");
  assert.equal(alertView({ code: "LICENCE_EXPIRING", data: { days: 9, renewalOpen: true } }).action, "openRenewal");
  assert.deepEqual(alertView({ code: "RESERVATIONS_WAITING", data: { count: 3, minutes: 185 } }).vars, { n: 3, h: 3 });
  assert.equal(alertView({ code: "STOCK_LOW", data: { empty: ["O-"], low: ["B+"] } }).vars.groups, "O-, B+");
  assert.equal(alertView({ code: "SUSPENDED", data: { reason: "owner_left" } }).textKey, "suspendedOwnerLeft");
  assert.equal(alertView({ code: "SUSPENDED", data: { reason: "licence_expired" } }).action, "renew");
  assert.equal(alertView({ code: "NEW_THING" }).textKey, "alertOther");
});

test("activity entries read with or without a name", () => {
  assert.equal(activityView({ type: "reservation_confirmed", actorName: "Ali", data: { bloodGroup: "B+" } }).textKey, "actReservationConfirmed");
  assert.equal(activityView({ type: "reservation_confirmed", actorName: "", data: {} }).textKey, "actReservationConfirmedAnon");
  assert.equal(activityView({ type: "organization_suspended", data: { reason: "licence_expired" } }).textKey, "actOrgSuspendedLicence");
  assert.equal(activityView({ type: "brand_new" }).textKey, "actOther");
});

test("ago", () => {
  const now = Date.parse("2026-12-22T12:00:00Z");
  assert.deepEqual(agoView("2026-12-22T11:59:40Z", now), { key: "agoJustNow", n: 0 });
  assert.deepEqual(agoView("2026-12-22T11:15:00Z", now), { key: "agoMinutes", n: 45 });
  assert.deepEqual(agoView("2026-12-22T07:00:00Z", now), { key: "agoHours", n: 5 });
  assert.deepEqual(agoView("2026-12-19T12:00:00Z", now), { key: "agoDays", n: 3 });
  assert.equal(agoView(null, now), null);
});

// @ts-ignore TS5097: node runs the .ts file directly
import { branchSummary } from "../src/organizations/workspace.ts";

test("branch summary", () => {
  const list = [{ id: "a", name: "Main" }, { id: "b", name: "Gulberg" }];
  assert.equal(branchSummary([], list, "All"), "All");
  assert.equal(branchSummary(["b", "a"], list, "All"), "Gulberg, Main");
  assert.equal(branchSummary(["gone"], list, "All"), "All");
});

// @ts-ignore TS5097: node runs the .ts file directly
import { branchFormFrom, branchPayload } from "../src/organizations/workspace.ts";

test("branch form round trip", () => {
  const f = branchFormFrom({ name: "Gulberg", address: { province: "Punjab", city: "Lahore", fullAddress: "9 Main" }, openMinutes: 540, closeMinutes: 1260, operatingDays: ["Mon"] });
  assert.equal(f.opensAt, "09:00");
  assert.equal(f.city, "Lahore");
  const { payload, errors } = branchPayload({ ...f, phone: " 042 1 " }, ["phone", "open24h", "opensAt", "closesAt", "operatingDays"]);
  assert.deepEqual(errors, {});
  assert.deepEqual(payload, { phone: "042 1", open24h: false, operatingDays: ["Mon"], openMinutes: 540, closeMinutes: 1260 });
  const bad = branchPayload({ ...f, opensAt: "25:00" }, ["opensAt", "closesAt"]);
  assert.equal(bad.errors.openMinutes, "invalidTime");
  const allDay = branchPayload({ ...f, open24h: true }, ["open24h", "opensAt", "closesAt"]);
  assert.deepEqual(allDay.payload, { open24h: true });
});

test("batch expiry reads as expired, tomorrow or in n days, urgent within 3 days", () => {
  assert.deepEqual(lotExpiryView(0), { key: "lotExpired", n: 0, urgent: true });
  assert.deepEqual(lotExpiryView(1), { key: "lotExpiresToday", n: 1, urgent: true });
  assert.equal(lotExpiryView(3).urgent, true);
  assert.deepEqual(lotExpiryView(10), { key: "lotExpiresIn", n: 10, urgent: false });
});

test("a new batch is checked like the server checks it", () => {
  const today = "2026-12-22";
  const ok = { ...emptyLotForm(), bloodGroup: "O+", component: "red_cells", units: "4", collectedOn: "20/12/2026", expiresOn: "25/01/2027", reference: " B-1 " };
  const r = lotPayload(ok, today);
  assert.deepEqual(r.errors, {});
  assert.equal(r.payload.collectedOn, "2026-12-20");
  assert.equal(r.payload.expiresOn, "2027-01-25");
  assert.equal(r.payload.units, 4);
  assert.equal(r.payload.reference, "B-1");
  assert.deepEqual(Object.keys(lotPayload(emptyLotForm(), today).errors).sort(), ["bloodGroup", "collectedOn", "expiresOn", "units"]);
  assert.equal(lotPayload({ ...ok, units: "201" }, today).errors.units, "unitsRange");
  assert.equal(lotPayload({ ...ok, collectedOn: "23/12/2026" }, today).errors.collectedOn, "collectedFuture");
  assert.equal(lotPayload({ ...ok, expiresOn: "22/12/2026" }, today).errors.expiresOn, "alreadyExpired");
  assert.equal(lotPayload({ ...ok, component: "platelets" }, today).errors.expiresOn, "shelfLifeTooLong");
  assert.equal(lotPayload({ ...ok, component: "platelets", expiresOn: "27/12/2026" }, today).errors.expiresOn, undefined);
  assert.equal(lotPayload({ ...ok, expiresOn: "31/02/2027" }, today).errors.expiresOn, "invalidDate");
});

test("Pakistan date, totals, and the inventory alert and activity entries", () => {
  assert.equal(pktToday(Date.parse("2026-12-22T19:30:00Z")), "2026-12-23", "after 19:00 UTC it is the next day in Pakistan");
  assert.equal(groupTotal({ whole_blood: 2, red_cells: 3, plasma: 0 }), 5);
  const a = alertView({ code: "STOCK_EXPIRING", data: { units: 4 } });
  assert.equal(a.textKey, "alertStockExpiring");
  assert.equal(a.action, "stock");
  assert.equal(a.vars.n, 4);
  const v = activityView({ type: "inventory_transferred", actorName: "Ali", data: { bloodGroup: "A+", units: 2, toBranch: "Johar" } });
  assert.equal(v.textKey, "actInventoryTransferred");
  assert.equal(v.vars.branch, "Johar");
});

// @ts-ignore TS5097: node runs the .ts file directly
import { holdLeftView, reservationHistoryKey, reservationMeta } from "../src/organizations/workspace.ts";

test("reservation pills, hold time left and history lines", () => {
  assert.equal(reservationMeta("pending").labelKey, "resPending");
  assert.equal(reservationMeta("confirmed").kind, "ok");
  assert.equal(reservationMeta("no_show").kind, "neutral");
  const now = Date.parse("2026-12-22T10:00:00Z");
  assert.deepEqual(holdLeftView("2026-12-22T10:30:00Z", now), { key: "holdMinutesLeft", n: 30 });
  assert.deepEqual(holdLeftView("2026-12-22T15:10:00Z", now), { key: "holdHoursLeft", n: 5 });
  assert.deepEqual(holdLeftView("2026-12-22T09:00:00Z", now), { key: "holdEnded", n: 0 });
  assert.equal(holdLeftView(null, now), null);
  assert.equal(reservationHistoryKey({ status: "expired", by: "system", note: "hold_ended" }), "histHoldEnded");
  assert.equal(reservationHistoryKey({ status: "expired", by: "system", note: "not_answered" }), "histNotAnswered");
  assert.equal(reservationHistoryKey({ status: "cancelled", by: "seeker" }), "histCancelledSeeker");
  assert.equal(reservationHistoryKey({ status: "cancelled", by: "system" }), "histCancelledClosed");
  assert.equal(reservationHistoryKey({ status: "fulfilled", by: "staff" }), "histFulfilled");
});
