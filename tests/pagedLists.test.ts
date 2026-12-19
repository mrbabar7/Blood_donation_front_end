// Run with: node --experimental-strip-types --import ./tests/mocks/chat/register.mjs --test tests/pagedLists.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { appendCallsPage, mergeCallsFirstPage, upsertCalls } from "../src/utils/callHistoryPaging.ts";
import { appendNotificationsPage, mergeNotificationsFirstPage, newlyReadCount, reconcileServerUnread } from "../src/utils/notificationsPaging.ts";

const hex = (n: number) => n.toString(16).padStart(24, "0");
const T0 = 1_700_000_000_000;
const call = (n: number, extra: Record<string, unknown> = {}) => ({
  _id: hex(n), requestId: hex(1), otherUserId: hex(2), otherName: "Ali", direction: "incoming", status: "completed",
  missed: false, durationSeconds: 5, createdAt: new Date(T0 + n * 1000).toISOString(), updatedAt: new Date(T0 + n * 1000).toISOString(), ...extra,
}) as any;
const calls = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => call(to - i)); // newest first
const ids = (l: { _id: string }[]) => l.map((x) => parseInt(x._id, 16));

// ---- calls ----------------------------------------------------------------------------------
test("calls: newer updatedAt wins in both directions (live push vs fetch crossing paths)", () => {
  const live = call(5, { status: "missed", missed: true, updatedAt: new Date(T0 + 99_000).toISOString() });
  const stale = call(5, { status: "ringing" });
  assert.equal(upsertCalls([live], [stale])[0].status, "missed");
  assert.equal(upsertCalls([stale], [live])[0].status, "missed");
});

test("calls: a brand-new live call goes on top; the list stays newest first", () => {
  const out = upsertCalls(calls(1, 5), [call(9)]);
  assert.deepEqual(ids(out), [9, 5, 4, 3, 2, 1]);
});

test("calls: a live row older than everything loaded is left for paging while more pages exist", () => {
  const loaded = calls(10, 14);
  assert.deepEqual(ids(upsertCalls(loaded, [call(2)], { ignoreOlderThanLoaded: true })), [14, 13, 12, 11, 10]);
  assert.deepEqual(ids(upsertCalls(loaded, [call(2)])), [14, 13, 12, 11, 10, 2]);
});

test("calls: first page of 12 on an empty list", () => {
  const r = mergeCallsFirstPage([], calls(19, 30), true, false);
  assert.equal(r.items.length, 12);
  assert.equal(r.keptTail, false);
});

test("calls: refresh keeps pages already scrolled, updates the head, and reports the kept tail", () => {
  const prev = calls(1, 30); // 30 rows loaded (3 pages)
  const page = [call(31), ...calls(20, 30).slice(0, 11)]; // fresh first page: a new call + newest 11
  const r = mergeCallsFirstPage(prev, page, true, false);
  assert.equal(r.keptTail, true);
  assert.deepEqual(ids(r.items), [31, ...Array.from({ length: 30 }, (_, i) => 30 - i)]);
});

test("calls: a live row that landed while the refresh was in flight is not lost", () => {
  const prev = [call(40), ...calls(20, 30)];
  const page = calls(19, 30); // snapshot taken before call 40 existed
  const r = mergeCallsFirstPage(prev, page, true, false);
  assert.equal(r.items[0]._id, hex(40));
});

test("calls: pull-to-refresh (replace) starts over from the page", () => {
  const r = mergeCallsFirstPage(calls(1, 30), calls(19, 30), true, true);
  assert.equal(r.items.length, 12);
  assert.equal(r.keptTail, false);
});

test("calls: when the server says there is nothing older, stale tail rows are dropped", () => {
  const prev = calls(1, 8);
  const page = calls(5, 8);
  const r = mergeCallsFirstPage(prev, page, false, false);
  assert.deepEqual(ids(r.items), [8, 7, 6, 5]);
});

test("calls: appending an older page de-duplicates and skips ids deleted this session", () => {
  const prev = calls(20, 30);
  const older = calls(8, 20); // overlaps on 20
  const out = appendCallsPage(prev, older, (id) => id === hex(15));
  assert.equal(new Set(ids(out)).size, out.length);
  assert.ok(!ids(out).includes(15));
  assert.deepEqual(ids(out).slice(0, 3), [30, 29, 28]);
  assert.equal(appendCallsPage(out, older, (id) => id === hex(15)), out);
});

test("calls: paging 30 calls in pages of 12 shows each exactly once, in order", () => {
  const all = calls(1, 30);
  let shown = mergeCallsFirstPage([], all.slice(0, 12), true, false).items;
  while (shown.length < 30) shown = appendCallsPage(shown, all.slice(shown.length, shown.length + 12));
  assert.deepEqual(ids(shown), ids(all));
});

// ---- notifications --------------------------------------------------------------------------
const notif = (n: number, isRead = false) => ({ _id: hex(n), message: "m" + n, isRead, createdAt: new Date(T0 + n * 1000).toISOString() });
const notifs = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => notif(to - i));

test("notifications: refresh keeps scrolled pages below the new first page", () => {
  const prev = notifs(1, 45);
  const page = [notif(46), ...notifs(32, 45).slice(0, 14)];
  const r = mergeNotificationsFirstPage(prev, page, true, false);
  assert.equal(r.keptTail, true);
  assert.deepEqual(ids(r.items), Array.from({ length: 46 }, (_, i) => 46 - i));
});

test("notifications: reset refresh and 'no more pages' discard the old tail", () => {
  assert.equal(mergeNotificationsFirstPage(notifs(1, 45), notifs(31, 45), true, true).items.length, 15);
  assert.equal(mergeNotificationsFirstPage(notifs(1, 10), notifs(6, 10), false, false).items.length, 5);
});

test("notifications: an older page never re-adds a notification deleted this session", () => {
  const out = appendNotificationsPage(notifs(31, 45), notifs(16, 30), (id) => id === hex(20));
  assert.ok(!ids(out).includes(20));
  assert.equal(out.length, 15 + 14);
});

test("unread badge: reading an unloaded older notification (socket from another device) lowers it once", () => {
  const loaded = notifs(31, 45);
  const readIds: Record<string, true> = {};
  assert.equal(newlyReadCount(loaded, readIds, [hex(5)]), 1); // not loaded -> was unread
  readIds[hex(5)] = true;
  assert.equal(newlyReadCount(loaded, readIds, [hex(5)]), 0); // echo of the same read
});

test("unread badge: loaded rows count only if still unread, and duplicates in one batch count once", () => {
  const loaded = [notif(3, true), notif(2, false)];
  assert.equal(newlyReadCount(loaded, {}, [hex(3)]), 0);
  assert.equal(newlyReadCount(loaded, {}, [hex(2), hex(2)]), 1);
});

test("unread badge: the server total ignores reads the server has not seen yet", () => {
  const page = [notif(3, false), notif(2, false), notif(1, true)];
  assert.equal(reconcileServerUnread(7, page, {}), 7);
  assert.equal(reconcileServerUnread(7, page, { [hex(3)]: true }), 6);
  assert.equal(reconcileServerUnread(0, page, { [hex(3)]: true }), 0);
});
