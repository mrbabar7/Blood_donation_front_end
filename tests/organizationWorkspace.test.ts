// Run with:  node --experimental-strip-types --test tests/organizationWorkspace.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  can,
  daysUntil,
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
