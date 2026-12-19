// Run with: node --experimental-strip-types --import ./tests/mocks/chat/register.mjs --test tests/requestPaging.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  applyFirstPage, applyMorePage, failMore, initialRequestList, markOthersStale, sortedRows, startMore, transformRows, upsertLive,
  type RowRules,
} from "../src/utils/requestPaging.ts";
import { isAcceptedFamily, seekerTabFor, donorTabFor } from "../src/utils/requestLifecycle.ts";
import { patchRequestStatus } from "../src/utils/requestListState.ts";

const hex = (n: number) => n.toString(16).padStart(24, "0");
const T0 = 1_700_000_000_000;
const row = (n: number, status: string, extra: Record<string, unknown> = {}) => ({ _id: hex(n), status, createdAt: new Date(T0 + n * 1000).toISOString(), ...extra });
const ids = (l: { _id: string }[]) => l.map((r) => parseInt(r._id, 16));

const seeker: RowRules = { tabOf: (r) => seekerTabFor(r.status), rankOf: (r) => (isAcceptedFamily(r.status) ? 0 : 1), accept: (r) => r.status !== "cancelled_by_seeker" };
const donor: RowRules = { tabOf: (r) => donorTabFor(r.status) };
const SEEKER_TABS = ["active", "history"];
const DONOR_TABS = ["waiting", "accepted", "history"];
const inTab = (s: any, tab: string, rules: RowRules) => sortedRows(s).filter((r) => rules.tabOf(r) === tab);

test("first page: 10 rows, cursor and counts stored, other tab untouched", () => {
  const page = Array.from({ length: 10 }, (_, i) => row(30 - i, "completed"));
  const s = applyFirstPage(initialRequestList(SEEKER_TABS), { tab: "history", rows: page, hasMore: true, nextCursor: "1.c", counts: { active: 3, history: 25 }, startedAt: 1 }, seeker);
  assert.equal(sortedRows(s).length, 10);
  assert.deepEqual([s.tabs.history.loaded, s.tabs.history.hasMore, s.tabs.history.cursor], [true, true, "1.c"]);
  assert.equal(s.tabs.active.loaded, false);
  assert.deepEqual(s.counts, { active: 3, history: 25 });
});

test("older pages append without duplicates and advance only their own tab's cursor", () => {
  let s = applyFirstPage(initialRequestList(DONOR_TABS), { tab: "history", rows: [row(30, "expired"), row(29, "expired")], hasMore: true, nextCursor: "c1", startedAt: 1 }, donor);
  s = applyFirstPage(s, { tab: "waiting", rows: [row(40, "pending")], hasMore: true, nextCursor: "w1", startedAt: 1 }, donor);
  s = startMore(s, "history");
  s = applyMorePage(s, { tab: "history", rows: [row(29, "expired"), row(28, "completed")], hasMore: false, nextCursor: null, fromCursor: "c1" }, donor);
  assert.deepEqual(ids(inTab(s, "history", donor)), [30, 29, 28]);
  assert.deepEqual([s.tabs.history.hasMore, s.tabs.history.cursor, s.tabs.history.loadingMore], [false, null, false]);
  assert.deepEqual([s.tabs.waiting.hasMore, s.tabs.waiting.cursor], [true, "w1"]); // independent
});

test("an older page that was requested before a refresh replaced the tab is discarded (no gap)", () => {
  let s = applyFirstPage(initialRequestList(DONOR_TABS), { tab: "history", rows: [row(30, "expired")], hasMore: true, nextCursor: "c1", startedAt: 1 }, donor);
  s = startMore(s, "history");
  s = applyFirstPage(s, { tab: "history", rows: [row(31, "expired")], hasMore: true, nextCursor: "c9", startedAt: 2, replace: true }, donor);
  s = applyMorePage(s, { tab: "history", rows: [row(5, "expired")], hasMore: false, nextCursor: null, fromCursor: "c1" }, donor);
  assert.deepEqual(ids(inTab(s, "history", donor)), [31]);
  assert.equal(s.tabs.history.cursor, "c9");
  assert.equal(s.tabs.history.loadingMore, false);
});

test("a failed older page keeps the list, offers retry, and a retry clears the failure", () => {
  let s = applyFirstPage(initialRequestList(DONOR_TABS), { tab: "history", rows: [row(30, "expired")], hasMore: true, nextCursor: "c1", startedAt: 1 }, donor);
  s = failMore(startMore(s, "history"), "history");
  assert.deepEqual([sortedRows(s).length, s.tabs.history.moreFailed, s.tabs.history.loadingMore, s.tabs.history.hasMore], [1, true, false, true]);
  assert.equal(startMore(s, "history").tabs.history.moreFailed, false);
});

test("a background refresh keeps pages already scrolled through and their cursor", () => {
  let s = applyFirstPage(initialRequestList(DONOR_TABS), { tab: "history", rows: Array.from({ length: 10 }, (_, i) => row(40 - i, "expired")), hasMore: true, nextCursor: "c1", startedAt: 1 }, donor);
  s = applyMorePage(s, { tab: "history", rows: Array.from({ length: 10 }, (_, i) => row(30 - i, "expired")), hasMore: true, nextCursor: "c2", fromCursor: "c1" }, donor);
  s = applyFirstPage(s, { tab: "history", rows: [row(41, "expired"), ...Array.from({ length: 9 }, (_, i) => row(40 - i, "expired"))], hasMore: true, nextCursor: "cX", startedAt: 5 }, donor);
  assert.equal(inTab(s, "history", donor).length, 21);
  assert.equal(s.tabs.history.cursor, "c2");
});

test("pull-to-refresh (replace) starts the tab over from page 1", () => {
  let s = applyFirstPage(initialRequestList(DONOR_TABS), { tab: "history", rows: Array.from({ length: 10 }, (_, i) => row(40 - i, "expired")), hasMore: true, nextCursor: "c1", startedAt: 1 }, donor);
  s = applyMorePage(s, { tab: "history", rows: Array.from({ length: 10 }, (_, i) => row(30 - i, "expired")), hasMore: true, nextCursor: "c2", fromCursor: "c1" }, donor);
  s = applyFirstPage(s, { tab: "history", rows: Array.from({ length: 10 }, (_, i) => row(40 - i, "expired")), hasMore: true, nextCursor: "c1", startedAt: 9, replace: true }, donor);
  assert.equal(inTab(s, "history", donor).length, 10);
  assert.equal(s.tabs.history.cursor, "c1");
});

test("status update moves the card to the right tab: no duplicate, no stale copy", () => {
  let s = applyFirstPage(initialRequestList(DONOR_TABS), { tab: "waiting", rows: [row(3, "pending"), row(2, "pending")], hasMore: false, nextCursor: null, counts: { waiting: 2, accepted: 0, history: 4 }, startedAt: 1 }, donor);
  s = transformRows(s, (rows) => patchRequestStatus(rows, { requestId: hex(3), status: "accepted" }), 10, donor);
  assert.deepEqual(ids(inTab(s, "waiting", donor)), [2]);
  assert.deepEqual(ids(inTab(s, "accepted", donor)), [3]);
  assert.equal(sortedRows(s).filter((r) => r._id === hex(3)).length, 1);
  assert.deepEqual(s.counts, { waiting: 1, accepted: 1, history: 4 }); // tab totals follow
});

test("a status change delivered by a refresh removes the ghost from the old tab", () => {
  // The donor accepted request 3 on another device; this device still shows it as pending.
  let s = applyFirstPage(initialRequestList(DONOR_TABS), { tab: "waiting", rows: [row(3, "pending"), row(2, "pending")], hasMore: false, nextCursor: null, startedAt: 1 }, donor);
  s = applyFirstPage(s, { tab: "waiting", rows: [row(2, "pending")], hasMore: false, nextCursor: null, startedAt: 5 }, donor);
  assert.deepEqual(ids(sortedRows(s)), [2]);
});

test("a ghost is only removed where the page actually covers (rows below the page stay)", () => {
  const page = Array.from({ length: 10 }, (_, i) => row(40 - i, "expired"));
  let s = applyFirstPage(initialRequestList(DONOR_TABS), { tab: "history", rows: page, hasMore: true, nextCursor: "c1", startedAt: 1 }, donor);
  s = applyMorePage(s, { tab: "history", rows: [row(20, "expired")], hasMore: true, nextCursor: "c2", fromCursor: "c1" }, donor);
  s = applyFirstPage(s, { tab: "history", rows: page, hasMore: true, nextCursor: "c1", startedAt: 5 }, donor);
  assert.ok(ids(sortedRows(s)).includes(20));
});

test("a request that arrived live while a refresh was in flight is not wiped by the older snapshot", () => {
  let s = applyFirstPage(initialRequestList(DONOR_TABS), { tab: "waiting", rows: [row(2, "pending")], hasMore: false, nextCursor: null, startedAt: 1 }, donor);
  s = upsertLive(s, row(9, "pending"), 100, donor); // socket, at t=100
  s = applyFirstPage(s, { tab: "waiting", rows: [row(2, "pending")], hasMore: false, nextCursor: null, startedAt: 50 }, donor); // request sent at t=50
  assert.deepEqual(ids(sortedRows(s)), [9, 2]);
  // ...but once a later refresh (sent after it) no longer lists it, it goes
  s = applyFirstPage(s, { tab: "waiting", rows: [row(2, "pending")], hasMore: false, nextCursor: null, startedAt: 200 }, donor);
  assert.deepEqual(ids(sortedRows(s)), [2]);
});

test("a live status change is not overwritten by an older snapshot of the same row", () => {
  let s = applyFirstPage(initialRequestList(DONOR_TABS), { tab: "waiting", rows: [row(2, "pending")], hasMore: false, nextCursor: null, startedAt: 1 }, donor);
  s = transformRows(s, (rows) => patchRequestStatus(rows, { requestId: hex(2), status: "accepted" }), 100, donor);
  s = applyFirstPage(s, { tab: "waiting", rows: [row(2, "pending")], hasMore: false, nextCursor: null, startedAt: 50 }, donor);
  assert.equal(s.rows[hex(2)].status, "accepted");
});

test("a live duplicate (socket + refetch both deliver a request) is stored once", () => {
  let s = initialRequestList(DONOR_TABS);
  s = upsertLive(s, row(5, "pending"), 1, donor);
  s = upsertLive(s, row(5, "pending"), 2, donor);
  s = applyFirstPage(s, { tab: "waiting", rows: [row(5, "pending")], hasMore: false, nextCursor: null, startedAt: 3 }, donor);
  assert.equal(sortedRows(s).length, 1);
});

test("removed rows (Dismiss) stay gone through an in-flight page, then the server decides", () => {
  let s = applyFirstPage(initialRequestList(DONOR_TABS), { tab: "history", rows: [row(5, "expired"), row(4, "expired")], hasMore: false, nextCursor: null, counts: { waiting: 0, accepted: 0, history: 2 }, startedAt: 1 }, donor);
  s = transformRows(s, (rows) => rows.filter((r) => r._id !== hex(5)), 100, donor);
  assert.equal(s.counts!.history, 1);
  const stale = applyFirstPage(s, { tab: "history", rows: [row(5, "expired"), row(4, "expired")], hasMore: false, nextCursor: null, startedAt: 50 }, donor); // sent before the dismiss
  assert.deepEqual(ids(sortedRows(stale)), [4]);
  const failedDismiss = applyFirstPage(s, { tab: "history", rows: [row(5, "expired"), row(4, "expired")], hasMore: false, nextCursor: null, startedAt: 200 }, donor); // sent after: the server still lists it
  assert.deepEqual(ids(sortedRows(failedDismiss)), [5, 4]);
  const later = applyMorePage(s, { tab: "history", rows: [row(5, "expired")], hasMore: false, nextCursor: null, fromCursor: null }, donor);
  assert.deepEqual(ids(sortedRows(later)), [4]);
});

test("seeker: the legacy cancelled_by_seeker value is never shown", () => {
  const s = applyFirstPage(initialRequestList(SEEKER_TABS), { tab: "history", rows: [row(3, "completed"), row(2, "cancelled_by_seeker")], hasMore: false, nextCursor: null, startedAt: 1 }, seeker);
  assert.deepEqual(ids(sortedRows(s)), [3]);
});

test("seeker Active: 'in progress' rows are covered before 'waiting' rows, and a partial page keeps the rest", () => {
  const inProgress = Array.from({ length: 4 }, (_, i) => row(20 - i, "locked"));
  const waiting = [row(30, "pending"), row(29, "pending")];
  let s = applyFirstPage(initialRequestList(SEEKER_TABS), { tab: "active", rows: [...inProgress, ...waiting.slice(0, 1)], hasMore: true, nextCursor: "1.x", startedAt: 1 }, seeker);
  s = applyMorePage(s, { tab: "active", rows: [waiting[1]], hasMore: false, nextCursor: null, fromCursor: "1.x" }, seeker);
  // refresh: same first page. Row 29 (rank 1, older than the page's last row) must survive.
  s = applyFirstPage(s, { tab: "active", rows: [...inProgress, waiting[0]], hasMore: true, nextCursor: "1.x", startedAt: 9 }, seeker);
  assert.ok(ids(sortedRows(s)).includes(29));
  // a locked request that was released elsewhere is covered by that page and disappears from Active
  s = applyFirstPage(s, { tab: "active", rows: [...inProgress.slice(1), waiting[0]], hasMore: true, nextCursor: "1.x", startedAt: 20 }, seeker);
  assert.ok(!ids(sortedRows(s)).includes(20));
});

test("tabs refresh lazily: others are marked stale and cleared by their own first page", () => {
  let s = applyFirstPage(initialRequestList(SEEKER_TABS), { tab: "active", rows: [row(3, "locked")], hasMore: false, nextCursor: null, startedAt: 1 }, seeker);
  s = applyFirstPage(s, { tab: "history", rows: [row(2, "completed")], hasMore: false, nextCursor: null, startedAt: 1 }, seeker);
  s = markOthersStale(s, "active");
  assert.deepEqual([s.tabs.active.stale, s.tabs.history.stale], [false, true]);
  s = applyFirstPage(s, { tab: "history", rows: [row(2, "completed")], hasMore: false, nextCursor: null, startedAt: 5 }, seeker);
  assert.equal(s.tabs.history.stale, false);
});

test("a tab that was never loaded is not marked stale", () => {
  const s = markOthersStale(initialRequestList(SEEKER_TABS), "active");
  assert.equal(s.tabs.history.stale, false);
});
