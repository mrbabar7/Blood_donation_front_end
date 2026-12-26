// Run with:  node --experimental-strip-types --import ./tests/mocks/chat/register.mjs --test tests/chatNotifications.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { buildChatNotification, buildChatSummary, notificationIdFor, parseChatPush, shownChats } from "../src/chat/notificationModel.ts";
import { chatTextIn } from "../src/i18n/chatTranslations.ts";

const KEY = `r_${"a".repeat(24)}`;
const t = (k: string, v?: any) => chatTextIn("en", k, v);
const push = (over: any = {}) => ({ type: "chat_v2", key: KEY, name: "Sana", photo: "https://x/y.jpg", lines: JSON.stringify([{ k: "text", t: "Hello", at: 1000 }, { k: "image", t: "", at: 2000 }]), unread: "7", at: "2000", alert: "1", lang: "en", ...over });

test("a push becomes one notification of its conversation, with the last lines and the count", () => {
  const n: any = buildChatNotification(parseChatPush(push())!, t);
  assert.equal(n.id, notificationIdFor(KEY));
  assert.equal(n.title, "Sana");
  assert.equal(n.body, "📷 Photo");
  assert.equal(n.subtitle, "7 new messages");
  assert.deepEqual(n.android.style.messages.map((m: any) => m.text), ["Hello", "📷 Photo"]);
  assert.equal(n.android.groupId, "chats");
  assert.equal(n.android.visibility, 0, "text is hidden on a private lock screen");
  // The next push of the same chat has the same id, so it replaces this one
  assert.equal(buildChatNotification(parseChatPush(push({ unread: "8" }))!, t).id, n.id);
  assert.equal((buildChatNotification(parseChatPush(push({ alert: "0" }))!, t) as any).android.onlyAlertOnce, true);
});

test("hidden previews and service chats never show message text", () => {
  const hidden: any = buildChatNotification(parseChatPush(push({ lines: JSON.stringify([{ k: "hidden", t: "", at: 1 }]) }))!, t);
  assert.equal(hidden.body, "New message");
  const service: any = buildChatNotification(parseChatPush(push({ lines: JSON.stringify([{ k: "service", t: "O+ blood", at: 1 }]) }))!, t);
  assert.equal(service.body, "New message about O+ blood");
});

test("a broken or foreign push is ignored", () => {
  for (const bad of [null, {}, push({ type: "chat" }), push({ key: "r_x" }), push({ lines: "{" }), push({ lines: "[]" })]) assert.equal(parseChatPush(bad as any), null);
  assert.equal(parseChatPush(push({ photo: "file:///etc/passwd" }))!.photo, null);
});

test("several chats share one summary; none left means no summary", () => {
  const shown = shownChats([
    { notification: { data: { type: "chat_v2", key: KEY, at: "5", unread: "2" } } },
    { notification: { data: { type: "chat_v2", key: `s_${"b".repeat(24)}`, at: "6", unread: "1" } } },
    { notification: { data: { type: "INCOMING_CALL" } } },
    { notification: {} },
  ]);
  assert.equal(shown.length, 2);
  assert.equal(buildChatSummary(shown, t)!.body, "3 new messages in 2 chats");
  assert.equal(buildChatSummary([], t), null);
});
