// Run with:  node --experimental-strip-types --test tests/organizationWorkspace.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  accessDraftFrom,
  accessPayload,
  accessSummary,
  bankPages,
  can,
  daysUntil,
  permissionsAnywhere,
  pktToday,
  requestActions,
  requestMeta,
  roleLabelKey,
  suspensionKey,
  timeErrors,
  timeSteps,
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
import { activityView, agoView, alertView, bankAlert } from "../src/organizations/workspace.ts";

test("alerts map to text and the right action", () => {
  assert.equal(alertView({ code: "LICENCE_EXPIRING", data: { days: 9, renewalOpen: false } }).action, "renew");
  assert.equal(alertView({ code: "LICENCE_EXPIRING", data: { days: 9, renewalOpen: true } }).action, "openRenewal");
  assert.equal(alertView({ code: "STOCK_LOW", data: { empty: ["O-"], low: ["B+"] } }).vars.groups, "O-, B+");
  assert.equal(alertView({ code: "SUSPENDED", data: { reason: "owner_left" } }).textKey, "suspendedOwnerLeft");
  assert.equal(alertView({ code: "SUSPENDED", data: { reason: "licence_expired" } }).action, "renew");
  assert.equal(alertView({ code: "NEW_THING" }).textKey, "alertOther");
});

test("activity entries read with or without a name", () => {
  assert.equal(activityView({ type: "blood_request_held", actorName: "Ali", data: { number: "BB-2" } }).vars.number, "BB-2");
  assert.equal(activityView({ type: "licence_renewal_started", actorName: "", data: {} }).textKey, "actRenewalStartedAnon");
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

test("Pakistan date, and the stock alert and activity entries", () => {
  assert.equal(pktToday(Date.parse("2026-12-22T19:30:00Z")), "2026-12-23", "after 19:00 UTC it is the next day in Pakistan");
  const a = alertView({ code: "STOCK_EXPIRING", data: { units: 4 } });
  assert.equal(a.textKey, "alertStockExpiring");
  assert.equal(a.action, "stock");
  assert.equal(a.vars.n, 4);
  const v = activityView({ type: "blood_transferred", actorName: "Ali", data: { bloodGroup: "A+", units: 2, toBranch: "Johar" } });
  assert.equal(v.textKey, "actBloodTransferred");
  assert.equal(v.vars.branch, "Johar");
});

test("a role for each branch, or one role", () => {
  const branches = [{ id: "a", name: "Main" }, { id: "b", name: "North" }];
  const simple = accessDraftFrom({ role: "front_desk", branchIds: [] }, branches);
  assert.deepEqual(accessPayload(simple, false), { role: "front_desk", branchIds: [] });
  assert.equal(accessPayload(simple, true), null); // someone limited to branches has to name them
  // Switching to a role for each branch starts from what the person has now.
  assert.deepEqual(accessPayload({ ...simple, perBranch: true, branchRoles: { ...simple.branchRoles, b: "manager" } }, false), {
    branchRoles: [{ branchId: "a", role: "front_desk" }, { branchId: "b", role: "manager" }],
  });
  assert.deepEqual(accessPayload({ ...simple, perBranch: true, branchRoles: { a: "", b: "manager" } }, true), { branchRoles: [{ branchId: "b", role: "manager" }] });
  assert.equal(accessPayload({ ...simple, perBranch: true, branchRoles: { a: "" } }, false), null);
  assert.equal(accessPayload(accessDraftFrom(), false), null);
  const mixed = { role: "front_desk", branchIds: ["a", "b"], branchRoles: [{ branchId: "a", role: "manager" }, { branchId: "b", role: "front_desk" }] };
  assert.equal(accessDraftFrom(mixed, branches).perBranch, true);
  assert.equal(accessSummary(mixed, branches, "All", (r) => r), "Main: manager\nNorth: front_desk");
  assert.equal(accessSummary({ role: "manager", branchIds: ["b"] }, branches, "All", (r) => r), "manager · North");
});

test("request times step through the allowed range and can't contradict each other", () => {
  assert.deepEqual(timeSteps({ value: 25, min: 5, max: 60 }), [5, 10, 15, 20, 25, 30, 45, 60]);
  assert.deepEqual(timeSteps({ value: 0, min: 0, max: 7 }), [0, 5, 7]);
  assert.deepEqual(timeErrors({ holdMinutes: 60, maxHoldMinutes: 60, urgentAlertMinutes: 30, urgentCloseMinutes: 60 }), {});
  assert.deepEqual(timeErrors({ holdMinutes: 90, maxHoldMinutes: 60, urgentAlertMinutes: 60, urgentCloseMinutes: 60 }), { holdMinutes: "timeHoldTooLong", urgentAlertMinutes: "timeAlertTooLate" });
});

test("the bar of a blood bank shows the pages a role allows, at any branch", () => {
  assert.deepEqual(bankPages(["*"]), ["today", "requests", "stock", "messages", "more"]);
  assert.deepEqual(bankPages(["org.view", "inventory.view", "reservations.view"]), ["today", "requests", "stock", "more"]);
  const mixed = { permissions: ["org.view"], branchRoles: [{ permissions: ["inventory.view"] }, { permissions: ["reservations.view", "reservations.manage", "inventory.view"] }] };
  assert.deepEqual(permissionsAnywhere(mixed), ["inventory.view", "reservations.view", "reservations.manage"]);
  assert.deepEqual(permissionsAnywhere({ permissions: ["a"], branchRoles: [] }), ["a"]);
});

test("a blood bank's alerts say what happened and who can act", () => {
  const one = bankAlert({ code: "STOCK_LOW", data: { empty: [], low: ["B-"] } }, true);
  assert.deepEqual([one.titleKey, one.textKey, one.vars.group, one.action], ["attLowOne", "attGroupStock", "B-", "stock"]);
  assert.equal(bankAlert({ code: "STOCK_LOW", data: { empty: ["B-"], low: [] } }, true).titleKey, "attOutOne");
  const many = bankAlert({ code: "STOCK_LOW", data: { empty: ["B-"], low: ["O-", "A-"] } }, true);
  assert.deepEqual([many.titleKey, many.textKey, many.vars.n, many.vars.low], ["attLowMany", "attOutAndLow", 3, "O-, A-"]);
  assert.equal(bankAlert({ code: "LICENCE_EXPIRING", data: { days: 67 } }, true).textKey, "attRenewNow");
  assert.equal(bankAlert({ code: "LICENCE_EXPIRING", data: { days: 67 } }, false).textKey, "attAskToRenew");
  assert.equal(bankAlert({ code: "LICENCE_EXPIRED", data: { renewalOpen: true } }, true).textKey, "attRenewalSent");
  assert.equal(bankAlert({ code: "FROM_THE_FUTURE" }, true).titleKey, "alertOther");
});
