// Run with:  node --experimental-strip-types --import ./tests/mocks/chat/register.mjs --test tests/notificationBanner.test.mjs
// Which events interrupt the user while the app is open, and in which order.
import test from "node:test";
import assert from "node:assert/strict";
import { addWaiting, dropRead, dropSubject, isOnScreen, NOTICE_WAIT_MS, prefsAllow, subjectOf, takeNext, toNotice } from "../src/utils/notificationBanner.ts";
import { freeBannerSlot, takeBannerSlot } from "../src/utils/bannerSlot.ts";

const id = (n) => String(n).padStart(24, "a");
const ev = (n, over = {}) => ({
  _id: id(n), title: "T", message: "M", priority: "high", pushCategory: "status",
  ...over, data: { engine: "v2", event: "accepted", cardId: id(n), role: "seeker", ...over.data },
});

test("only high and normal events are shown; quiet, unknown and read ones stay in the inbox", () => {
  assert.equal(toNotice(ev(1), 0).high, true);
  assert.equal(toNotice(ev(1, { priority: "normal" }), 0).high, false);
  for (const over of [{ priority: "quiet" }, { priority: undefined }, { isRead: true }]) assert.equal(toNotice(ev(1, over), 0), null);
});

test("the action fits the event and the target", () => {
  assert.equal(toNotice(ev(1, { data: { event: "request_received" } }), 0).action, "respond");
  assert.equal(toNotice(ev(1), 0).action, "view");
  const donor = toNotice({ _id: id(2), title: "T", message: "M", priority: "normal", link: "/donor/x", data: { type: "donor_available" } }, 0);
  assert.deepEqual([donor.action, donor.link], ["donor", "/donor/x"]);
  assert.equal(toNotice({ _id: id(2), message: "M", priority: "high", data: {} }, 0), null, "nothing to open");
});

test("the notification settings are respected", () => {
  assert.equal(prefsAllow(ev(1), { statusChanges: false }), false);
  assert.equal(prefsAllow(ev(1), { newRequests: false }), true);
  assert.equal(prefsAllow(ev(1, { pushCategory: "requests" }), { newRequests: false }), false);
  assert.equal(prefsAllow(ev(1), null), true);
});

test("one banner per request: the newest event replaces the older one", () => {
  const a = toNotice(ev(1, { data: { cardId: id(7) } }), 0);
  const b = toNotice(ev(2, { data: { cardId: id(7) } }), 1);
  assert.deepEqual(addWaiting([a], b).map((n) => n.id), [b.id]);
  assert.equal(dropSubject([b], subjectOf(ev(3, { priority: "quiet", data: { cardId: id(7) } }))).length, 0);
  assert.equal(dropRead([a], [a.id]).length, 0);
});

test("high ones wait in order, ordinary ones never queue up behind them", () => {
  const [a, b, c, e] = [1, 2, 3, 4].map((n) => toNotice(ev(n), n));
  const low = toNotice(ev(9, { priority: "normal" }), 9);
  const queue = [a, b, c, e].reduce(addWaiting, []);
  assert.deepEqual(queue.map((n) => n.id), [b.id, c.id, e.id]);
  assert.deepEqual(addWaiting(queue, low), queue);
  assert.deepEqual(addWaiting([low], a), [a]);
});

test("an event that waited too long is not shown any more", () => {
  const [a, b] = [toNotice(ev(1), 0), toNotice(ev(2), NOTICE_WAIT_MS)];
  const { next, rest } = takeNext([a, b], NOTICE_WAIT_MS + 1);
  assert.equal(next.id, b.id);
  assert.equal(rest.length, 0);
});

test("nothing is shown over the screen that already has the request", () => {
  const n = toNotice(ev(1), 0);
  assert.equal(isOnScreen(n, `/lifecycle/card/${id(1)}`), true);
  assert.equal(isOnScreen(n, `/lifecycle/card/${id(2)}`), false);
  const camp = toNotice(ev(1, { data: { screen: "Campaign", requestId: id(5) } }), 0);
  assert.equal(isOnScreen(camp, `/lifecycle/campaign/${id(5)}`), true);
  assert.equal(isOnScreen(camp, "/home"), false);
});

test("chat and notification banners take turns", () => {
  const log = [];
  assert.equal(takeBannerSlot("notice", () => {}), true);
  assert.equal(takeBannerSlot("chat", () => log.push(takeBannerSlot("chat", () => {}))), false);
  freeBannerSlot("notice");
  assert.deepEqual(log, [true]);
  assert.equal(takeBannerSlot("notice", () => log.push("notice")), false);
  freeBannerSlot("chat");
  assert.deepEqual(log, [true, "notice"]);
});
