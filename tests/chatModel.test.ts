// Run with:  node --experimental-strip-types --import ./tests/mocks/chat/register.mjs --test tests/chatModel.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { addPage, applyMessage, applyReceipt, canDeleteForEveryone, canEdit, merge, mergeNewestPage, olderCursor, orderRows, previewOf, reactionChips, rowsOf, tickOf } from "../src/chat/model.ts";

const T0 = Date.parse("2026-12-22T10:00:00.000Z");
const iso = (min: number) => new Date(T0 + min * 60000).toISOString();
const msg = (id: string, min: number, over: Record<string, unknown> = {}) =>
  ({ id, key: "r_1", clientId: null, senderId: "u1", senderName: "Ali", senderRole: null, from: "me", type: "text", text: id, image: null, location: null, replyTo: null, reactions: [], createdAt: iso(min), deliveredAt: null, readAt: null, editedAt: null, ...over }) as any;
const ids = (l: any[]) => l.map((m) => m.id);

test("a sent message replaces its local copy, and a retry or a late local copy never doubles it", () => {
  const local = msg("local-x", 1, { clientId: "x", local: "sending" });
  const merged = merge([local], [msg("s1", 1, { clientId: "x" })]);
  assert.deepEqual(ids(merged), ["s1"]);
  assert.equal(merged[0].local, undefined);
  assert.deepEqual(ids(merge(merged, [local, msg("s1", 1, { clientId: "x" })])), ["s1"]);
  // The same client id from somebody else is another message
  assert.equal(merge(merged, [msg("s2", 2, { clientId: "x", senderId: "u2" })]).length, 2);
});

test("newest first, and an older copy never takes back a tick, an edit or a deletion", () => {
  const list = merge([], [msg("a", 1, { readAt: iso(3), deliveredAt: iso(2), text: "new", editedAt: iso(4) }), msg("b", 2)]);
  assert.deepEqual(ids(list), ["b", "a"]);
  const late = merge(list, [msg("a", 1, { text: "old" })]).find((m) => m.id === "a")!;
  assert.deepEqual([late.text, late.readAt, late.editedAt], ["new", iso(3), iso(4)]);
  const gone = merge(list, [msg("a", 1, { type: "deleted", text: "" })]);
  assert.equal(merge(gone, [msg("a", 1, { text: "old" })]).find((m) => m.id === "a")!.type, "deleted");
});

test("deleting a message for everyone also empties the replies that quote it", () => {
  const reply = msg("r", 2, { replyTo: { id: "a", senderId: "u1", senderName: "Ali", side: null, type: "text", text: "secret" } });
  const list = merge([msg("a", 1), reply], [msg("a", 1, { type: "deleted", text: "" })]);
  assert.deepEqual(list.find((m) => m.id === "r")!.replyTo, { id: "a", deleted: true });
});

test("the newest page removes what was cleared or hidden elsewhere, keeps older pages, unsent and just-arrived messages", () => {
  const list = [msg("local", 9, { clientId: "z", local: "failed" }), msg("new", 8), msg("d", 5), msg("c", 4), msg("b", 3), msg("a", 1)];
  const out = mergeNewestPage(list, [msg("b", 3), msg("d", 5)], true); // c was deleted for me on another phone
  assert.deepEqual(ids(out), ["local", "new", "d", "b", "a"]);
  // Everything was cleared on another device
  assert.deepEqual(ids(mergeNewestPage(list, [], false)), ["local"]);
});

test("ticks follow receipts up to their time, on my messages only", () => {
  const list = merge([], [msg("a", 1), msg("b", 5), msg("t", 1, { senderId: "u2", from: "them" })]);
  const read = applyReceipt(list, "read", iso(2));
  assert.deepEqual(read.map((m) => [m.id, tickOf(m)]), [["b", "sent"], ["a", "read"], ["t", "sent"]].sort((x, y) => (x[0] === "b" ? -1 : y[0] === "b" ? 1 : read.findIndex((m) => m.id === x[0]) - read.findIndex((m) => m.id === y[0]))));
  assert.equal(tickOf(applyReceipt(read, "delivered", iso(9)).find((m) => m.id === "b")!), "delivered");
  assert.equal(tickOf(applyReceipt(read, "delivered", iso(9)).find((m) => m.id === "a")!), "read", "read stays read");
});

test("edit and delete for everyone are offered only while the server allows them", () => {
  const m = msg("a", 0, { editableUntil: iso(15), deletableUntil: iso(60) });
  assert.equal(canEdit(m, true, T0 + 14 * 60000), true);
  assert.equal(canEdit(m, true, T0 + 16 * 60000), false);
  assert.equal(canEdit(m, false, T0), false, "a closed chat");
  assert.equal(canEdit({ ...m, from: "team" }, true, T0), false, "a colleague's message");
  assert.equal(canEdit({ ...m, type: "location" }, true, T0), false);
  assert.equal(canDeleteForEveryone(m, T0 + 59 * 60000), true);
  assert.equal(canDeleteForEveryone(m, T0 + 61 * 60000), false);
  assert.equal(canDeleteForEveryone({ ...m, from: "them" }, T0), false);
});

test("rows: day lines, request steps in place, one unread line, and runs of one sender", () => {
  const list = merge([], [msg("a", 0), msg("b", 1), msg("c", 2, { senderId: "u2", from: "them" }), msg("d", 24 * 60)]);
  const steps = [{ status: "accepted", at: iso(-10) }, { status: "seeker_selected", at: iso(1.5) }];
  const rows = rowsOf(list, steps, { hasMore: false, unread: { id: "c", count: 2 } });
  assert.deepEqual(rows.map((r: any) => r.message?.id ?? r.status ?? r.type + (r.day ?? "")), ["d", "day2026-12-23", "c", "unread", "seeker_selected", "b", "a", "accepted", "day2026-12-22"]);
  const run = Object.fromEntries(rows.filter((r) => r.type === "message").map((r: any) => [r.message.id, [r.first, r.last]]));
  assert.deepEqual([run.a, run.b], [[true, false], [false, true]]);
  // A step older than what is loaded waits, so it isn't shown in the wrong place
  assert.ok(!rowsOf(list, steps, { hasMore: true }).some((r: any) => r.status === "accepted"));
  assert.equal(new Set(rows.map((r) => r.key)).size, rows.length, "unique keys");
});

test("the cursor for older messages skips unsent ones", () => {
  assert.equal(olderCursor([msg("b", 2), msg("a", 1)]), `${T0 + 60000}_a`);
  assert.equal(olderCursor([msg("local", 1, { local: "failed" })]), null);
});

test("reactions become one chip per emoji", () => {
  const reactions = [{ userId: "u1", emoji: "👍", name: "Ali" }, { userId: "u2", emoji: "🙏", name: "Sana" }, { userId: "u3", emoji: "🙏", name: "Omar" }];
  assert.deepEqual(reactionChips({ reactions }, "u1"), [{ emoji: "🙏", count: 2, mine: false }, { emoji: "👍", count: 1, mine: true }]);
});

test("previews name photos, locations and deleted messages", () => {
  assert.deepEqual([previewOf({ type: "image", text: "" }).key, previewOf({ type: "image", text: "Report" }).text, previewOf({ type: "location", text: "" }).key, previewOf({ type: "deleted", text: "x" }).text], ["chatPhoto", "Report", "chatLocation", ""]);
});

const row = (key: string, min: number, pinned = false, unread = 0) => ({ key, at: iso(min), unread, state: { pinned, archived: false, mutedUntil: null }, last: { id: `${key}0`, at: iso(min) } }) as any;
test("the list: pinned first, then newest; a live message moves its chat up and counts once", () => {
  const rows = orderRows([row("a", 1), row("b", 5), row("p", 0, true)]);
  assert.deepEqual(rows.map((r) => r.key), ["p", "b", "a"]);
  const m = msg("m1", 9, { from: "them", senderId: "u2" });
  const next = applyMessage(rows, "a", m, false)!;
  assert.deepEqual(next.map((r) => [r.key, r.unread]), [["p", 0], ["a", 1], ["b", 0]]);
  assert.equal(applyMessage(next, "a", m, false), next, "the same message again changes nothing");
  assert.equal(applyMessage(rows, "a", m, true)![1].unread, 0, "a chat that is on screen has nothing unread");
  assert.equal(applyMessage(rows, "zz", m, false), null);
  assert.deepEqual(addPage(rows, [row("b", 5), row("c", 0)]).map((r) => r.key), ["p", "a", "b", "c"], "no chat twice");
});
