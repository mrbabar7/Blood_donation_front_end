// Run with:  node --experimental-strip-types --import ./tests/mocks/chat/register.mjs --test tests/notificationRoutingChat.test.ts
// Chat notifications go through the central router (fix P-3).
import test from "node:test";
import assert from "node:assert/strict";
import { onPresence, registerActiveChat, setChatBannerLive } from "../src/utils/chatPresence.ts";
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

test("a push names its conversation", () => {
  assert.deepEqual(parseChatNotificationPayload({ type: "chat_v2", key: `r_${RID}`, unread: "3" }), { key: `r_${RID}` });
  assert.deepEqual(parseChatNotificationPayload({ type: "chat_v2", key: `o_${RID}` }), { key: `o_${RID}` });
  assert.deepEqual(parseChatNotificationPayload({ type: "chat_list" }), { key: null });
});

test("notifications from earlier versions still open the right conversation", () => {
  assert.deepEqual(parseChatNotificationPayload({ type: "chat", chatRoomId: RID, senderId: PEER }), { key: `r_${RID}` });
  assert.deepEqual(parseChatNotificationPayload({ type: "chat_message", requestId: RID, notificationId: "c".repeat(24) }), { key: `r_${RID}`, notificationId: "c".repeat(24) });
  // FCM data values are strings: params arrives JSON-encoded.
  assert.deepEqual(parseChatNotificationPayload({ type: "chat", params: JSON.stringify({ requestId: RID }) }), { key: `r_${RID}` });
  assert.deepEqual(parseChatNotificationPayload({ type: "service_chat", link: `/conversation/${RID}` }), { key: `s_${RID}` });
  assert.deepEqual(parseChatNotificationPayload({ type: "service_chat", link: `/conversation/${RID}?as=org` }), { key: `o_${RID}` });
});

test("rejects non-chat and malformed payloads", () => {
  assert.equal(parseChatNotificationPayload(null), null);
  assert.equal(parseChatNotificationPayload({ type: "request_received", requestId: RID }), null);
  assert.equal(parseChatNotificationPayload({ type: "chat", chatRoomId: "../../admin" }), null);
  assert.equal(parseChatNotificationPayload({ type: "chat_v2", key: "r_../../admin" }), null);
  assert.equal(parseChatNotificationPayload({ type: "service_chat", link: "/conversation/../admin" }), null);
  assert.equal(parseChatNotificationPayload({ type: "chat" }), null);
});

test("chat taps are queued (never navigated directly) and de-duplicated across sources", () => {
  clearPendingNotificationTaps();
  assert.equal(enqueueChatTap({ type: "chat", chatRoomId: RID, senderId: PEER }, "push"), true);
  // Same tap again from the cold-start path / Firebase: swallowed.
  assert.equal(enqueueChatTap({ type: "chat", chatRoomId: RID, senderId: PEER }, "cold-start"), true);
  const tap: any = takeNextNotificationTap();
  assert.equal(tap.kind, "chat");
  assert.equal(tap.chat.key, `r_${RID}`);
  assert.equal(takeNextNotificationTap(), undefined);
  // Banner taps are explicit user actions: always queued.
  enqueueChatTap({ type: "chat", requestId: RID }, "banner");
  enqueueChatTap({ type: "chat", requestId: RID }, "banner");
  assert.equal((takeNextNotificationTap() as any).kind, "chat");
  assert.equal((takeNextNotificationTap() as any).kind, "chat");
  // Non-chat data is not claimed.
  assert.equal(enqueueChatTap({ type: "request_received" }, "push"), false);
});

test("a tap that the phone gives once is never taken for a repeat", () => {
  clearPendingNotificationTaps();
  const key = `r_${"e".repeat(24)}`;
  for (let i = 0; i < 2; i += 1) enqueueChatTap({ type: "chat_v2", key, once: true }, "push");
  assert.deepEqual([takeNextNotificationTap(), takeNextNotificationTap()].map((tap: any) => tap?.chat.key), [key, key]);
});

test("the phone's notifications know which chat is on screen and whether the app's banner works", () => {
  const told: [string, boolean][] = [];
  onPresence((...now) => told.push(now));
  setChatBannerLive(true);
  const first = registerActiveChat("r_1");
  const second = registerActiveChat("s_2");
  first(); // the screen below goes later and changes nothing
  assert.deepEqual(told.at(-1), ["s_2", true]);
  second();
  setChatBannerLive(false);
  assert.deepEqual(told, [["", false], ["", true], ["r_1", true], ["s_2", true], ["", true], ["", false]]);
});

test("request taps share the same queue", () => {
  clearPendingNotificationTaps();
  enqueueNotificationTap({ type: "request_received", role: "donor", engine: "v2", cardId: "d".repeat(24) }, "push");
  const tap: any = takeNextNotificationTap();
  assert.equal(tap.kind, "card");
  assert.equal(tap.card.cardId, "d".repeat(24));
});

test("live access check decides whether to open", () => {
  assert.equal(chatAccessOutcome({ status: 200 }), "open");
  assert.equal(chatAccessOutcome({ status: 403 }), "unavailable");
  assert.equal(chatAccessOutcome({ status: 404 }), "unavailable");
  assert.equal(chatAccessOutcome({ status: 500 }), "error");
  assert.equal(chatAccessOutcome(null), "error");
  assert.deepEqual(chatTarget(`r_${RID}`), { pathname: "/chat/[requestId]", params: { requestId: RID } });
  assert.deepEqual(chatTarget(`s_${RID}`), { pathname: "/conversation/[id]", params: { id: RID } });
  assert.deepEqual(chatTarget(`o_${RID}`), { pathname: "/conversation/[id]", params: { id: RID, as: "org" } });
});

test("nothing opens while the launch splash is still on screen", () => {
  assert.equal(isLaunchSettled("/"), false);
  assert.equal(isLaunchSettled(""), false);
  assert.equal(isLaunchSettled(null), false);
  assert.equal(isLaunchSettled("/home"), true);
  assert.equal(isLaunchSettled("/chat/" + RID), true);
});
