// Run with: node --experimental-strip-types --test tests/chatPagination.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  CACHE_MESSAGE_LIMIT,
  appendConversationPage,
  compareMessages,
  isLocalMessage,
  mergeConversationFirstPage,
  messageCursor,
  messagesForCache,
  oldestPersisted,
  prependOlder,
  reconcileFirstPage,
} from "../src/utils/chatPagination.ts";

const hex = (n: number) => n.toString(16).padStart(24, "0");
const msg = (n: number, extra: Record<string, unknown> = {}) => ({
  _id: hex(n),
  createdAt: new Date(1_700_000_000_000 + n * 1000).toISOString(),
  ...extra,
});
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => msg(from + i));
const ids = (list: { _id: string }[]) => list.map((m) => parseInt(m._id, 16));

test("compareMessages orders by time and breaks ties by id", () => {
  const a = { _id: hex(1), createdAt: "2026-01-01T00:00:00.000Z" };
  const b = { _id: hex(2), createdAt: "2026-01-01T00:00:00.000Z" };
  assert.ok(compareMessages(a, b) < 0);
  assert.ok(compareMessages(b, a) > 0);
  assert.equal(compareMessages(a, a), 0);
});

test("messageCursor is '<ms>_<id>' of the anchor message", () => {
  const m = msg(5);
  assert.equal(messageCursor(m), `${Date.parse(m.createdAt)}_${m._id}`);
});

test("cold open (no cache): the server page becomes the thread", () => {
  const r = reconcileFirstPage([], range(76, 100), { serverHasMore: true });
  assert.deepEqual(ids(r.messages), ids(range(76, 100)));
  assert.equal(r.hasOlder, true);
});

test("cold open of a short thread reports no older messages", () => {
  const r = reconcileFirstPage([], range(1, 4), { serverHasMore: false });
  assert.equal(r.hasOlder, false);
});

test("reopen: new messages arrived while away -> cache stays contiguous, older cached rows kept", () => {
  const cached = range(71, 100); // 30 cached
  const server = range(79, 103); // 25 newest, 3 new
  const r = reconcileFirstPage(cached, server, {
    serverHasMore: true,
    cachedIds: new Set(cached.map((m) => m._id)),
    cacheHasOlder: true,
  });
  assert.deepEqual(ids(r.messages), ids(range(71, 103)));
  assert.equal(new Set(ids(r.messages)).size, r.messages.length, "no duplicates");
  assert.equal(r.hasOlder, true);
});

test("reopen after a long absence (gap): stale cache is dropped, server page wins", () => {
  const cached = range(1, 30);
  const server = range(500, 524);
  const r = reconcileFirstPage(cached, server, {
    serverHasMore: true,
    cachedIds: new Set(cached.map((m) => m._id)),
  });
  assert.deepEqual(ids(r.messages), ids(range(500, 524)));
  assert.equal(r.hasOlder, true);
});

test("a message deleted for me while away disappears from the cached window", () => {
  const cached = range(1, 10);
  const server = range(1, 10).filter((m) => m._id !== hex(5));
  const r = reconcileFirstPage(cached, server, {
    serverHasMore: false,
    cachedIds: new Set(cached.map((m) => m._id)),
  });
  assert.ok(!ids(r.messages).includes(5));
  assert.equal(r.messages.length, 9);
});

test("server state wins for ticks / reactions / tombstones on cached rows", () => {
  const cached = [msg(1), msg(2, { isRead: false })];
  const server = [msg(1), msg(2, { isRead: true, reactions: [{ userId: "u", emoji: "👍" }] })];
  const r = reconcileFirstPage(cached, server, { serverHasMore: false, cachedIds: new Set([hex(1), hex(2)]) });
  assert.equal((r.messages[1] as any).isRead, true);
  assert.equal((r.messages[1] as any).reactions.length, 1);
});

test("a stale cached message newer than the server window (deleted meanwhile) is removed", () => {
  const cached = [...range(1, 3), msg(4)];
  const server = range(1, 3);
  const r = reconcileFirstPage(cached, server, { serverHasMore: false, cachedIds: new Set(cached.map((m) => m._id)) });
  assert.deepEqual(ids(r.messages), [1, 2, 3]);
});

test("a message that arrived live (socket) after the screen opened is kept even if newer than the page", () => {
  const cached = range(1, 3);
  const live = msg(9); // not in cachedIds -> arrived over the socket
  const r = reconcileFirstPage([...cached, live], range(1, 3), {
    serverHasMore: false,
    cachedIds: new Set(cached.map((m) => m._id)),
  });
  assert.deepEqual(ids(r.messages), [1, 2, 3, 9]);
});

test("a live message that is also in the server page is not duplicated", () => {
  const r = reconcileFirstPage([msg(3)], range(1, 3), { serverHasMore: false });
  assert.deepEqual(ids(r.messages), [1, 2, 3]);
});

test("optimistic local messages survive a sync and stay last", () => {
  const local = { _id: "local-abc", createdAt: new Date(1_800_000_000_000).toISOString(), localStatus: "sending" };
  const r = reconcileFirstPage([local], range(1, 3), { serverHasMore: false });
  assert.equal(r.messages[r.messages.length - 1]._id, "local-abc");
  assert.equal(r.messages.length, 4);
  assert.ok(isLocalMessage(local));
});

test("server returns nothing (history deleted): stale cache cleared, live + local kept", () => {
  const cached = range(1, 3);
  const local = { _id: "local-x", createdAt: new Date().toISOString(), localStatus: "failed" };
  const r = reconcileFirstPage([...cached, local], [], { serverHasMore: false, cachedIds: new Set(cached.map((m) => m._id)) });
  assert.deepEqual(r.messages.map((m) => m._id), ["local-x"]);
  assert.equal(r.hasOlder, false);
});

test("prependOlder keeps chronological order, ignores duplicates, keeps locals last", () => {
  const local = { _id: "local-1", createdAt: new Date(1_900_000_000_000).toISOString(), localStatus: "sending" };
  const prev = [...range(26, 50), local];
  const older = range(1, 25);
  const next = prependOlder(prev, older);
  assert.deepEqual(ids(next.slice(0, -1)), ids(range(1, 50)));
  assert.equal(next[next.length - 1]._id, "local-1");
  // same page again (double request) changes nothing
  assert.equal(prependOlder(next, older), next);
  // overlapping page adds only the new rows
  const overlapped = prependOlder(prev, [...range(20, 25), ...range(26, 28)]);
  assert.deepEqual(ids(overlapped.slice(0, -1)), ids(range(20, 50)));
});

test("paging back through 80 messages in pages of 25 yields every message once, in order", () => {
  const all = range(1, 80);
  let shown = reconcileFirstPage([], all.slice(-25), { serverHasMore: true }).messages;
  while (shown.length < 80) {
    const anchor = oldestPersisted(shown)!;
    const cutoffIdx = all.findIndex((m) => m._id === anchor._id);
    const page = all.slice(Math.max(0, cutoffIdx - 25), cutoffIdx);
    shown = prependOlder(shown, page);
  }
  assert.deepEqual(ids(shown), ids(all));
});

test("messagesForCache stores only the newest confirmed messages (never optimistic ones)", () => {
  const local = { _id: "local-1", createdAt: new Date().toISOString(), localStatus: "sending" };
  const out = messagesForCache([...range(1, 50), local]);
  assert.equal(out.length, CACHE_MESSAGE_LIMIT);
  assert.equal(out[out.length - 1]._id, hex(50));
  assert.ok(!out.some(isLocalMessage));
});

// ---- Conversations -------------------------------------------------------------------
const conv = (n: number, at: number) => ({ otherUserId: hex(n), lastMessageAt: new Date(at).toISOString() });

test("first page replaces an empty list", () => {
  const page = [conv(3, 3000), conv(2, 2000)];
  const r = mergeConversationFirstPage([], page, true, false);
  assert.deepEqual(r.items, page);
  assert.equal(r.keptTail, false);
});

test("refresh keeps rows the user already scrolled to (below the page) and reports it", () => {
  const prev = [conv(5, 5000), conv(4, 4000), conv(3, 3000), conv(2, 2000), conv(1, 1000)];
  const page = [conv(5, 5000), conv(4, 4000), conv(3, 3000)]; // first page of 3
  const r = mergeConversationFirstPage(prev, page, true, false);
  assert.deepEqual(r.items.map((c) => c.otherUserId), [5, 4, 3, 2, 1].map(hex));
  assert.equal(r.keptTail, true);
});

test("a conversation that jumped to the top is not duplicated from the tail", () => {
  const prev = [conv(3, 3000), conv(2, 2000), conv(1, 1000)];
  const page = [conv(1, 9000), conv(3, 3000)]; // #1 got a new message
  const r = mergeConversationFirstPage(prev, page, true, false);
  assert.deepEqual(r.items.map((c) => c.otherUserId), [1, 3, 2].map(hex));
});

test("a row newer than the page's last row that the server no longer lists is dropped", () => {
  const prev = [conv(9, 9000), conv(3, 3000), conv(2, 2000)];
  const page = [conv(3, 3000)];
  const r = mergeConversationFirstPage(prev, page, true, false);
  assert.ok(!r.items.some((c) => c.otherUserId === hex(9)));
});

test("pull-to-refresh (replace) and a complete page both discard the old tail", () => {
  const prev = [conv(3, 3000), conv(2, 2000), conv(1, 1000)];
  const page = [conv(3, 3000)];
  assert.deepEqual(mergeConversationFirstPage(prev, page, true, true).items, page);
  assert.deepEqual(mergeConversationFirstPage(prev, page, false, false).items, page);
});

test("appendConversationPage skips rows already shown", () => {
  const prev = [conv(5, 5000), conv(4, 4000)];
  const next = appendConversationPage(prev, [conv(4, 4000), conv(3, 3000)]);
  assert.deepEqual(next.map((c) => c.otherUserId), [5, 4, 3].map(hex));
  assert.equal(appendConversationPage(next, [conv(3, 3000)]), next);
});
