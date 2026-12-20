// Run with:  node --experimental-strip-types --import ./tests/mocks/chat/register.mjs --test tests/notificationRoutingChat.test.ts
// Chat notifications go through the central router (fix P-3).
import test from "node:test";
import assert from "node:assert/strict";
import {
  parseChatNotificationPayload,
  chatAccessOutcome,
  enqueueChatTap,
  enqueueNotificationTap,
  takeNextNotificationTap,
  clearPendingNotificationTaps,
  isLaunchSettled,
  chatTarget,
} from "../src/utils/notificationRouting.ts";

const RID = "a".repeat(24);
const PEER = "b".repeat(24);

test("parses the current server chat push and the v2 shape", () => {
  assert.deepEqual(parseChatNotificationPayload({ type: "chat", chatRoomId: RID, senderId: PEER }), { requestId: RID, peerUserId: PEER });
  assert.deepEqual(parseChatNotificationPayload({ type: "chat_message", requestId: RID, peerUserId: PEER, notificationId: "c".repeat(24) }), {
    requestId: RID,
    peerUserId: PEER,
    notificationId: "c".repeat(24),
  });
  // FCM data values are strings: params arrives JSON-encoded.
  assert.deepEqual(parseChatNotificationPayload({ type: "chat", params: JSON.stringify({ requestId: RID }) }), { requestId: RID });
});

test("rejects non-chat and malformed payloads", () => {
  assert.equal(parseChatNotificationPayload(null), null);
  assert.equal(parseChatNotificationPayload({ type: "request_received", requestId: RID }), null);
  assert.equal(parseChatNotificationPayload({ type: "chat", chatRoomId: "../../admin" }), null);
  assert.equal(parseChatNotificationPayload({ type: "chat" }), null);
  // A malformed sender id is dropped, not trusted.
  assert.deepEqual(parseChatNotificationPayload({ type: "chat", chatRoomId: RID, senderId: "x" }), { requestId: RID });
});

test("chat taps are queued (never navigated directly) and de-duplicated across sources", () => {
  clearPendingNotificationTaps();
  assert.equal(enqueueChatTap({ type: "chat", chatRoomId: RID, senderId: PEER }, "push"), true);
  // Same tap again from the cold-start path / Firebase: swallowed.
  assert.equal(enqueueChatTap({ type: "chat", chatRoomId: RID, senderId: PEER }, "cold-start"), true);
  const tap: any = takeNextNotificationTap();
  assert.equal(tap.kind, "chat");
  assert.equal(tap.chat.requestId, RID);
  assert.equal(takeNextNotificationTap(), undefined);
  // Banner taps are explicit user actions: always queued.
  enqueueChatTap({ type: "chat", requestId: RID }, "banner");
  enqueueChatTap({ type: "chat", requestId: RID }, "banner");
  assert.equal((takeNextNotificationTap() as any).kind, "chat");
  assert.equal((takeNextNotificationTap() as any).kind, "chat");
  // Non-chat data is not claimed.
  assert.equal(enqueueChatTap({ type: "request_received" }, "push"), false);
});

test("request taps share the same queue and keep their shape", () => {
  clearPendingNotificationTaps();
  enqueueNotificationTap({ type: "request_received", role: "donor", requestType: "direct", requestId: "d".repeat(24) }, "push");
  const tap: any = takeNextNotificationTap();
  assert.equal(tap.kind, "request");
  assert.equal(tap.payload.type, "request_received");
});

test("live access check decides whether to open", () => {
  assert.equal(chatAccessOutcome({ status: 200 }), "open");
  assert.equal(chatAccessOutcome({ status: 403 }), "unavailable");
  assert.equal(chatAccessOutcome({ status: 404 }), "unavailable");
  assert.equal(chatAccessOutcome({ status: 500 }), "error");
  assert.equal(chatAccessOutcome(null), "error");
  assert.deepEqual(chatTarget(RID), { pathname: "/chat/[requestId]", params: { requestId: RID } });
});

test("nothing opens while the launch splash is still on screen", () => {
  assert.equal(isLaunchSettled("/"), false);
  assert.equal(isLaunchSettled(""), false);
  assert.equal(isLaunchSettled(null), false);
  assert.equal(isLaunchSettled("/home"), true);
  assert.equal(isLaunchSettled("/chat/" + RID), true);
});
