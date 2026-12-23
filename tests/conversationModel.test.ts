// Run with:  node --experimental-strip-types --test tests/conversationModel.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  applyReceipt,
  contextRoute,
  mergeMessages,
  newClientId,
  previewOf,
  reportReasonKey,
  senderRoleKey,
  tickState,
  timeline,
  writeBlockKey,
  // @ts-ignore TS5097: node runs the .ts file directly
} from "../src/chat/conversationModel.ts";

const msg = (over: Record<string, unknown> = {}) =>
  ({
    id: "a1",
    conversationId: "c1",
    clientId: "x1",
    side: "user",
    senderId: "u1",
    senderName: "Ali",
    senderRole: "requester",
    branchName: "",
    type: "text",
    text: "hello",
    image: null,
    location: null,
    createdAt: "2026-12-22T10:00:00.000Z",
    deliveredAt: null,
    readAt: null,
    withdrawn: false,
    ...over,
  }) as any;

test("client ids are unique and url-safe", () => {
  const ids = new Set(Array.from({ length: 500 }, () => newClientId()));
  assert.equal(ids.size, 500);
  for (const id of ids) assert.match(id, /^[a-z0-9-]{8,64}$/);
});

test("a server copy replaces the pending one with the same clientId, never doubling it", () => {
  const local = msg({ id: "local-x1", local: "sending" });
  const server = msg({ id: "s1" });
  const merged = mergeMessages([local], [server]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, "s1");
  assert.equal(merged[0].local, undefined);
  // A late local copy never hides the stored one.
  assert.equal(mergeMessages(merged, [local])[0].id, "s1");
});

test("the same clientId from another sender stays a separate message", () => {
  const mine = msg({ id: "s1", senderId: "u1" });
  const theirs = msg({ id: "s2", senderId: "staff1", side: "org", text: "spoof" });
  const merged = mergeMessages([mine], [theirs]);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((m) => m.id === "s1")!.text, "hello");
});

test("newer copies keep read and delivered marks and apply withdrawal", () => {
  const read = msg({ id: "s1", readAt: "2026-12-22T10:01:00.000Z", deliveredAt: "2026-12-22T10:00:30.000Z" });
  const withdrawn = msg({ id: "s1", text: "", withdrawn: true, type: "withdrawn" });
  const out = mergeMessages([read], [withdrawn]);
  assert.equal(out.length, 1);
  assert.equal(out[0].withdrawn, true);
  assert.equal(out[0].readAt, "2026-12-22T10:01:00.000Z");
});

test("messages sort newest first", () => {
  const out = mergeMessages([], [msg({ id: "1", clientId: "a", createdAt: "2026-12-22T09:00:00Z" }), msg({ id: "2", clientId: "b", createdAt: "2026-12-22T11:00:00Z" })]);
  assert.deepEqual(out.map((m) => m.id), ["2", "1"]);
});

test("read receipts mark only my side's messages sent up to that time", () => {
  const list = [
    msg({ id: "1", clientId: "a", createdAt: "2026-12-22T10:00:00Z" }),
    msg({ id: "2", clientId: "b", createdAt: "2026-12-22T10:05:00Z" }),
    msg({ id: "3", clientId: "c", side: "org", senderId: "s", createdAt: "2026-12-22T10:01:00Z" }),
    msg({ id: "4", clientId: "d", local: "sending", createdAt: "2026-12-22T10:00:00Z" }),
  ];
  const out = applyReceipt(list, "user", "read", "2026-12-22T10:02:00Z");
  assert.ok(out[0].readAt && out[0].deliveredAt);
  assert.equal(out[1].readAt, null);
  assert.equal(out[2].readAt, null);
  assert.equal(out[3].readAt, null);
  assert.equal(tickState(out[0]), "read");
  assert.equal(tickState(out[1]), "sent");
  assert.equal(tickState(out[3]), "sending");
  assert.equal(tickState(applyReceipt(list, "user", "delivered", "2026-12-22T10:06:00Z")[1]), "delivered");
});

test("timeline merges status lines with messages and adds a day line after each day", () => {
  const items = timeline(
    [msg({ id: "2", clientId: "b", createdAt: "2026-12-22T10:00:00Z" }), msg({ id: "1", clientId: "a", createdAt: "2026-12-21T10:00:00Z" })],
    [{ status: "pending", at: "2026-12-21T09:00:00Z", by: "" }, { status: "confirmed", at: "2026-12-22T09:00:00Z", by: "Sara" }],
  );
  assert.deepEqual(
    items.map((i) => i.type),
    ["message", "event", "day", "message", "event", "day"],
  );
  const ev = items[1] as any;
  assert.equal(ev.status, "confirmed");
  assert.equal(ev.at, "2026-12-22T09:00:00Z");
  assert.equal((items[2] as any).day, "2026-12-22");
  const keys = items.map((i) => i.key);
  assert.equal(new Set(keys).size, keys.length);
});

test("while older messages remain, older status lines wait", () => {
  const items = timeline([msg({ createdAt: "2026-12-22T10:00:00Z" })], [{ status: "pending", at: "2026-12-20T09:00:00Z", by: "" }], { hasMore: true });
  assert.equal(items.filter((i) => i.type === "event").length, 0);
});

test("day lines use Pakistan time", () => {
  // 20:00 UTC on the 21st is 01:00 on the 22nd in Pakistan.
  const items = timeline([msg({ createdAt: "2026-12-21T20:00:00Z" })], []);
  assert.equal((items[1] as any).day, "2026-12-22");
});

test("text keys fall back safely", () => {
  assert.equal(writeBlockKey("CLOSED_BY_PLATFORM"), "convBlock_CLOSED_BY_PLATFORM");
  assert.equal(writeBlockKey("SOMETHING_NEW"), "convBlock_CLOSED");
  assert.equal(writeBlockKey(null), null);
  assert.equal(senderRoleKey("dispatcher"), "roleDispatcher");
  assert.equal(senderRoleKey("unknown"), "convRoleStaff");
  assert.equal(reportReasonKey("scam"), "convReport_scam");
  assert.equal(reportReasonKey("<script>"), "convReport_other");
  assert.deepEqual(previewOf(null), { key: "convNoMessages", text: "" });
  assert.deepEqual(previewOf({ type: "image", text: "", side: "org" }), { key: "convPreviewPhoto", text: "" });
  assert.deepEqual(previewOf({ type: "text", text: "Hi", side: "org" }), { key: null, text: "Hi" });
});

test("context links map to app screens and reject anything else", () => {
  const id = "a".repeat(24);
  assert.deepEqual(contextRoute(`/organization/dispatch/${id}?id=${"b".repeat(24)}`), {
    pathname: "/organization/dispatch/[orgId]",
    params: { orgId: id, id: "b".repeat(24) },
  });
  assert.deepEqual(contextRoute(`/hospital-request/${id}`), { pathname: "/hospital-request/[id]", params: { id } });
  assert.deepEqual(contextRoute("/reservations"), { pathname: "/(tabs)/requests", params: {} });
  assert.equal(contextRoute("https://evil.example/x"), null);
  assert.equal(contextRoute("/organization/team/abc"), null);
});
