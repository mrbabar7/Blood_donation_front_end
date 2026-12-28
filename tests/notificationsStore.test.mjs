// Run with: node --experimental-strip-types --import ./tests/mocks/store/register.mjs --test tests/notificationsStore.test.mjs
// Real notificationsSlice reducers (RTK stand-in), covering pagination + the server-backed unread badge.
import test from "node:test";
import assert from "node:assert/strict";
import reducer, * as A from "../src/store/notificationsSlice.ts";

const hex = (n) => n.toString(16).padStart(24, "0");
const T0 = 1_700_000_000_000;
const n = (i, isRead = false, requestId) => ({ _id: hex(i), message: "m" + i, isRead, createdAt: new Date(T0 + i * 1000).toISOString(), ...(requestId ? { data: { requestId } } : {}) });
const desc = (from, to, readFn = () => false) => Array.from({ length: to - from + 1 }, (_, k) => n(to - k, readFn(to - k)));
const run = (state, ...actions) => actions.reduce((s, a) => reducer(s, a), state);
const sel = (s) => ({ notifications: s });
const badge = (s) => A.selectUnreadCount(sel(s));
const ids = (s) => s.items.map((x) => parseInt(x._id, 16));

const first = (items, extra = {}) => A.notificationsLoaded({ items, hasMore: true, nextCursor: "c1", unreadCount: 40, ...extra });

test("first page: 15 rows, server unread total drives the badge (not the 15 loaded rows)", () => {
  const s = run(undefined, first(desc(31, 45)));
  assert.equal(s.items.length, 15);
  assert.equal(s.status, "loaded");
  assert.equal(s.hasMore, true);
  assert.equal(badge(s), 40);
});

test("older pages append without duplicates and update the cursor", () => {
  let s = run(undefined, first(desc(31, 45)));
  s = run(s, A.notificationsMoreStarted(), A.notificationsMoreLoaded({ items: desc(16, 31), hasMore: true, nextCursor: "c2", fromCursor: "c1" }));
  assert.equal(s.items.length, 30); // 15 + 16 rows, one overlap (31) skipped
  assert.equal(new Set(ids(s)).size, 30);
  assert.equal(s.nextCursor, "c2");
  assert.equal(s.loadingMore, false);
});

test("an older page that was requested before a reset refresh is discarded (no gap)", () => {
  let s = run(undefined, first(desc(31, 45)));
  s = run(s, A.notificationsMoreStarted());
  s = run(s, A.notificationsLoaded({ items: desc(36, 50), hasMore: true, nextCursor: "c9", unreadCount: 40, replace: true }));
  s = run(s, A.notificationsMoreLoaded({ items: desc(16, 31), hasMore: true, nextCursor: "c2", fromCursor: "c1" }));
  assert.equal(s.items.length, 15);
  assert.equal(s.nextCursor, "c9");
});

test("a background refresh keeps scrolled pages and their cursor", () => {
  let s = run(undefined, first(desc(31, 45)));
  s = run(s, A.notificationsMoreLoaded({ items: desc(16, 30), hasMore: true, nextCursor: "c2", fromCursor: "c1" }));
  s = run(s, A.notificationsLoaded({ items: [n(46), ...desc(33, 45)], hasMore: true, nextCursor: "cX", unreadCount: 41 }));
  assert.equal(s.items.length, 31);
  assert.equal(s.nextCursor, "c2");
  assert.equal(s.items[0]._id, hex(46));
  assert.equal(badge(s), 41);
});

test("a new notification arriving over the socket raises the badge once, even if delivered twice", () => {
  let s = run(undefined, first(desc(31, 45)));
  s = run(s, A.notificationReceived(n(46)), A.notificationReceived(n(46)));
  assert.equal(s.items.length, 16);
  assert.equal(badge(s), 41);
});

test("reading a loaded notification lowers the badge once (tap + HTTP + socket echo)", () => {
  let s = run(undefined, first(desc(31, 45)));
  s = run(s, A.notificationsMarkedRead([hex(45)]), A.notificationsMarkedRead([hex(45)]));
  assert.equal(badge(s), 39);
  assert.equal(s.items[0].isRead, true);
});

test("reading an UNLOADED older notification (server socket event) lowers the badge once", () => {
  let s = run(undefined, first(desc(31, 45)));
  s = run(s, A.notificationsMarkedRead([hex(3)]), A.notificationsMarkedRead([hex(3)]));
  assert.equal(badge(s), 39);
});

test("opening a request clears its notifications and the badge follows", () => {
  const items = [n(45, false, "R1"), n(44, false, "R2"), n(43, false, "R1")];
  let s = run(undefined, A.notificationsLoaded({ items, hasMore: false, nextCursor: null, unreadCount: 3 }));
  s = run(s, A.notificationsReadForRequest("R1"));
  assert.equal(badge(s), 1);
  assert.deepEqual(s.items.map((x) => x.isRead), [true, false, true]);
});

test("mark all read clears every unread, including those on pages that are not loaded", () => {
  let s = run(undefined, first(desc(31, 45)));
  s = run(s, A.notificationsAllMarkedRead());
  assert.equal(badge(s), 0);
  assert.ok(s.items.every((x) => x.isRead));
  // a refresh that was already in flight and still reports the old count must not undo a read just made
  s = run(s, A.notificationsLoaded({ items: desc(31, 45), hasMore: true, nextCursor: "c1", unreadCount: 40 }));
  assert.ok(s.items.every((x) => x.isRead));
});

test("deleting an unread notification lowers the badge; a read one does not", () => {
  let s = run(undefined, A.notificationsLoaded({ items: [n(3), n(2, true), n(1)], hasMore: false, nextCursor: null, unreadCount: 2 }));
  s = run(s, A.notificationRemoved(hex(3)));
  assert.equal(badge(s), 1);
  s = run(s, A.notificationRemoved(hex(2)));
  assert.equal(badge(s), 1);
});

test("a deleted notification never comes back from a late older page", () => {
  let s = run(undefined, first(desc(31, 45)));
  s = run(s, A.notificationRemoved(hex(45)));
  s = run(s, A.notificationsMoreLoaded({ items: [n(45), ...desc(16, 30)], hasMore: false, nextCursor: null, fromCursor: "c1" }));
  assert.ok(!ids(s).includes(45));
  assert.equal(s.hasMore, false);
});

test("a failed delete puts rows back and restores the badge", () => {
  let s = run(undefined, A.notificationsLoaded({ items: [n(3), n(2)], hasMore: false, nextCursor: null, unreadCount: 2 }));
  const gone = s.items.filter((x) => x._id === hex(3));
  s = run(s, A.notificationsRemovedMany([hex(3)]));
  assert.equal(badge(s), 1);
  s = run(s, A.notificationsRestored(gone));
  assert.equal(badge(s), 2);
  assert.deepEqual(ids(s), [3, 2]);
});

test("delete all (confirmed) empties the list, zeroes the badge and stops paging", () => {
  let s = run(undefined, first(desc(31, 45)));
  s = run(s, A.notificationsAllDeleted());
  assert.deepEqual([s.items.length, badge(s), s.hasMore, s.nextCursor], [0, 0, false, null]);
});

test("a failed older page offers retry without touching the list; retry then succeeds", () => {
  let s = run(undefined, first(desc(31, 45)));
  s = run(s, A.notificationsMoreStarted(), A.notificationsMoreFailed());
  assert.deepEqual([s.items.length, s.loadingMore, s.moreFailed, s.hasMore], [15, false, true, true]);
  s = run(s, A.notificationsMoreStarted());
  assert.equal(s.moreFailed, false);
});

test("an older backend (no unread total, no pagination) falls back to counting loaded rows", () => {
  const s = run(undefined, A.notificationsLoaded({ items: [n(3), n(2, true), n(1)], hasMore: false, nextCursor: null }));
  assert.equal(badge(s), 2);
});

test("sign-out clears everything, including paging state", () => {
  let s = run(undefined, first(desc(31, 45)));
  s = run(s, A.notificationsCleared());
  assert.deepEqual([s.items.length, s.status, s.hasMore, s.unreadTotal], [0, "idle", false, null]);
});

test("opening a request card marks its lifecycle notifications as read, and no others", () => {
  const row = (i, cardId) => ({ ...n(i), title: "T", data: { engine: "v2", event: "accepted", cardId } });
  const s = run(undefined, first([row(3, "c1"), row(2, "c2"), n(1, false, "c1")], { unreadCount: 3 }), A.notificationsReadForRequest("c1"));
  assert.deepEqual(s.items.map((x) => x.isRead), [true, false, true]);
  assert.equal(badge(s), 1);
});

test("inbox kinds: lifecycle rows go by what happened, not by words in the text", async () => {
  const { notificationKind, isRequestKind } = await import("../src/utils/notificationKind.ts");
  const kind = (event) => notificationKind({ message: "x", data: { engine: "v2", event } });
  assert.equal(kind("arrangement_confirmed"), "accepted");
  assert.equal(kind("rem_t3"), "attention");
  assert.equal(kind("withdrawn"), "request");
  assert.equal(kind("eligible_again"), "eligibility");
  for (const e of ["accepted", "pending_decision", "campaign_ended"]) assert.ok(isRequestKind(kind(e)));
  assert.equal(notificationKind({ message: "New hero", link: "/heroes" }), "community");
  assert.equal(notificationKind({ message: "Urgent need", link: "/requests/1" }), "emergency");
  // Account messages mention emergencies and requests, but there is nothing to answer
  const live = { message: "Your donor profile is live. People who urgently need blood can now find and contact you.", link: "/(tabs)/profile" };
  const verified = { message: "Your account is verified and ready. Find donors or post an emergency request.", link: "/(tabs)/home" };
  assert.deepEqual([live, verified].map(notificationKind), ["info", "info"]);
});
