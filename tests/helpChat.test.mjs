// Help Chat messages: one copy of each through sending, failing, retrying, reloading and live events.
// Run: npx tsx --test tests/helpChat.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { agentOf, fromServer, mark, sending, stored } from "../src/chat/helpChat.ts";
import { applyReceipt, merge, mergeNewestPage, rowsOf, tickOf } from "../src/chat/model.ts";
import { isKnownRoute } from "../src/utils/notificationLinks.ts";
import { linkSide } from "../src/utils/notificationPlan.ts";

const T = Date.parse("2026-01-10T10:00:00Z");
const at = (min) => new Date(T + min * 60000).toISOString();
const server = (id, senderType, min, x = {}) => ({ _id: id, senderType, senderName: senderType === "user" ? "Hina" : "Sara", text: id, createdAt: at(min), readAt: null, ...x });
const thread = (...m) => m.map((x) => fromServer(x, "me"));

test("a message that failed stays, is retried under the same id and is stored once", () => {
  let list = merge([], [sending("Hello", "c1", "me", [], T)]);
  list = mark(list, "c1", "failed");
  assert.equal(tickOf(list[0]), "failed");
  // A reload that doesn't know it keeps it
  list = mergeNewestPage(list, [], false);
  assert.equal(list.length, 1);
  list = mark(list, "c1", "sending");
  list = stored(list, "c1", fromServer(server("m1", "user", 1, { clientId: "c1" }), "me"));
  assert.deepEqual(list.map((m) => [m.id, tickOf(m)]), [["m1", "sent"]]);
  assert.equal(mergeNewestPage(list, thread(server("m1", "user", 1, { clientId: "c1" })), false).length, 1);
});

test("a server that doesn't return the clientId still leaves one copy", () => {
  const list = stored([sending("Hello", "c1", "me", [], T)], "c1", fromServer(server("m1", "user", 1), "me"));
  assert.deepEqual(list.map((m) => m.id), ["m1"]);
});

test("a message is written after everything on screen, even with a phone clock that is behind", () => {
  const list = thread(server("m1", "admin", 5));
  assert.equal(merge(list, [sending("Hi", "c1", "me", list, T - 9e6)])[0].clientId, "c1");
});

test("a live reply that is also in the reload shows once, under the name of who wrote it", () => {
  let list = thread(server("m1", "user", 0));
  list = merge(list, thread(server("m2", "admin", 1)));
  list = mergeNewestPage(list, thread(server("m1", "user", 0), server("m2", "admin", 1)), false);
  assert.deepEqual(list.map((m) => m.id), ["m2", "m1"]);
  assert.equal(agentOf(list), "Sara");
  assert.equal(list[0].senderRole, "support");
  // A second team member starts a new run, with their own name above it
  const rows = rowsOf(merge(list, thread(server("m3", "admin", 2, { senderName: "Ali" }))), [], { hasMore: false });
  assert.deepEqual(rows.filter((r) => r.type === "message").map((r) => r.first), [true, true, true]);
});

test("ticks turn read for what the team has opened, not for later messages", () => {
  const list = applyReceipt(thread(server("m1", "user", 0), server("m2", "user", 9)).reverse(), "read", at(5));
  assert.deepEqual(list.map(tickOf), ["sent", "read"]);
});

test("a support notification opens the chat inside Help Center in any mode", () => {
  assert.ok(isKnownRoute("/help-center?chat=1"));
  assert.equal(linkSide("/help-center?chat=1"), "any");
});
