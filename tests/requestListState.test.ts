import test from "node:test";
import assert from "node:assert/strict";
import { visibleSeekerRequests, mergeHistoryPage, patchRequestStatus } from "../src/utils/requestListState.ts";
import { ACTIVE_STATUSES, seekerActionsFor } from "../src/utils/requestLifecycle.ts";

const row = (id: string, status: string, extra: any = {}) => ({ _id: id, status, ...extra });

test("a freshly notified request survives the list filter and keeps its Pending status", () => {
  const out = visibleSeekerRequests([row("a", "pending"), row("b", "cancelled_by_seeker")]);
  assert.deepEqual(out.map((r) => r._id), ["a"]);
});

test("every other status (all open + all closed) stays visible; null/undefined gives an empty list", () => {
  const statuses = [...ACTIVE_STATUSES, "expired", "released", "rejected", "completed", "auto_released", "reported", "donor_unable"];
  const out = visibleSeekerRequests(statuses.map((s, i) => row(String(i), s)));
  assert.equal(out.length, statuses.length);
  assert.deepEqual(visibleSeekerRequests(undefined), []);
  assert.deepEqual(visibleSeekerRequests(null), []);
});

test("history page merge: appends older rows, drops duplicates, never touches open rows or order", () => {
  const prev = [row("1", "accepted"), row("2", "locked"), row("3", "completed")];
  const merged = mergeHistoryPage(prev, [row("3", "completed"), row("4", "expired"), row("5", "released")]);
  assert.deepEqual(merged.map((r) => r._id), ["1", "2", "3", "4", "5"]);
  assert.equal(merged[0], prev[0]);              // same object: open rows are not recreated
  assert.deepEqual(mergeHistoryPage(prev, []), prev);
});

test("pagination never makes an open request or its actions disappear", () => {
  let list = [row("open1", "accepted"), row("open2", "locked"), row("h1", "completed")];
  for (let page = 0; page < 5; page++) {
    list = mergeHistoryPage(list, [row(`h${page + 2}`, "expired"), row("h1", "completed")]);
  }
  const open = list.filter((r) => ACTIVE_STATUSES.includes(r.status));
  assert.deepEqual(open.map((r) => r._id), ["open1", "open2"]);
  assert.equal(seekerActionsFor("accepted").lock, true);
  assert.equal(new Set(list.map((r) => r._id)).size, list.length); // no duplicates
});

test("socket status patch: only the matching row changes; others are the same objects", () => {
  const prev = [row("a", "pending", { expiresAt: "E1" }), row("b", "accepted")];
  const next = patchRequestStatus(prev, { requestId: "a", status: "accepted", expiresAt: undefined, lockedAt: "L" });
  assert.equal(next[0].status, "accepted");
  assert.equal(next[0].expiresAt, "E1");        // missing payload field keeps the old value
  assert.equal(next[0].lockedAt, "L");
  assert.equal(next[1], prev[1]);
});

test("socket patch for an unknown / already-removed request is a no-op; patch is idempotent", () => {
  const prev = [row("a", "locked")];
  assert.deepEqual(patchRequestStatus(prev, { requestId: "zzz", status: "released" }), prev);
  const p = { requestId: "a", status: "released", releasedAt: "T" };
  assert.deepEqual(patchRequestStatus(patchRequestStatus(prev, p), p), patchRequestStatus(prev, p));
});

test("a socket burst keeps the newest status (applied in arrival order, no row lost)", () => {
  let list = [row("a", "accepted"), row("b", "locked")];
  for (const s of ["locked", "on_hold", "locked", "donation_started"]) list = patchRequestStatus(list, { requestId: "a", status: s });
  assert.equal(list.find((r) => r._id === "a")!.status, "donation_started");
  assert.equal(list.length, 2);
});
