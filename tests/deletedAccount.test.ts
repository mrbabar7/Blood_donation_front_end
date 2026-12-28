// Someone whose account was deleted, as the app shows them: a neutral name in both
// languages, a clear notice in the conversation, and delete-account texts that are true.
// Run with:  node --experimental-strip-types --import ./tests/mocks/chat/register.mjs --test tests/deletedAccount.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { endedElsewhere } from "../src/utils/sessionEnd.ts";
import { readFileSync } from "node:fs";
import { DELETED_ACCOUNT, isDeletedAccount, shownName } from "../src/utils/deletedAccount.ts";
import { chatText, chatTextIn } from "../src/i18n/chatTranslations.ts";
import { translations } from "../src/i18n/translations.ts";
import { organizationText } from "../src/i18n/organizationTranslations.ts";
import { writeBlockKey } from "../src/chat/conversationModel.ts";
import { nextLineText } from "../src/utils/lifecycleCardModel.ts";

const NOTICE = "This user has deleted their account. You can still view your previous conversation, but you can no longer message or call this user.";
const read = (f: string) => readFileSync(f, "utf8");

test("the server's name is shown in the app's language; every other name stays as it is", () => {
  assert.equal(shownName(DELETED_ACCOUNT, translations.ur.deletedAccount), "حذف شدہ اکاؤنٹ");
  assert.equal(shownName(DELETED_ACCOUNT, translations.en.deletedAccount), "Deleted account");
  assert.equal(shownName("Bilal", translations.ur.deletedAccount), "Bilal");
  assert.equal(isDeletedAccount(""), false);
  assert.equal(isDeletedAccount(null), false);
});

test("the conversation says the account was deleted, for a person and for an organization's staff", () => {
  assert.equal(chatText.en.chatAccountDeleted, NOTICE);
  assert.match(chatText.ur.chatAccountDeleted, /حذف/);
  assert.equal(writeBlockKey("ACCOUNT_DELETED"), "convBlock_ACCOUNT_DELETED");
  assert.equal(organizationText.en.convBlock_ACCOUNT_DELETED, NOTICE);
  assert.equal(organizationText.ur.convBlock_ACCOUNT_DELETED, chatText.ur.chatAccountDeleted);
  assert.equal(chatTextIn("ur", "deletedAccount"), translations.ur.deletedAccount);
  assert.match(read("src/components/chat/ConversationScreen.tsx"), /ACCOUNT_DELETED: t\("chatAccountDeleted"\)/);
});

test("a request with a deleted person names them neutrally in Urdu too", () => {
  const card: any = { role: "donor", method: "simple", stage: "accepted", final: null, holdReasons: [], label: null, allowedActions: [], seeker: { id: "s", name: DELETED_ACCOUNT, deleted: true }, donor: { id: "d" } };
  const t = (k: string) => (k === "deletedAccount" ? "حذف شدہ اکاؤنٹ" : "{name}");
  assert.equal(nextLineText(card, t, "ur"), "حذف شدہ اکاؤنٹ");
});

test("nobody can be called back once their account is gone", () => {
  const s = read("src/screens/CallHistory.tsx");
  assert.match(s, /const canCall = .*!c\.otherDeleted/);
  assert.match(s, /canCall=\{canCall\(/, "the row");
  assert.match(s, /canCall\(open\)/, "the details");
});

test("the delete-account texts say that the messages stay with the other person", () => {
  for (const [lang, chats, stay] of [["en", /messages/i, /stay with/], ["ur", /پیغامات/, /پاس رہ/]] as const) {
    const texts = translations[lang];
    for (const k of ["deleteAccountShortBody", "deleteAccountBulletChats"] as const) {
      assert.match(texts[k], chats, `${lang} ${k}`);
      assert.match(texts[k], stay, `${lang} ${k}`);
    }
  }
  assert.doesNotMatch(translations.en.deleteAccountShortBody, /removes[^.]*chats/);
  assert.match(read("src/components/DeleteAccountModal.tsx"), /deleteAccountBulletChats/);
});

test("a phone signs out at once when the session was ended somewhere else, not by its own doing", () => {
  for (const reason of ["account_closed", "admin_ban", "password_changed"]) assert.equal(endedElsewhere(reason), true, reason);
  for (const reason of ["logout", "account_deleted", undefined, null]) assert.equal(endedElsewhere(reason), false, String(reason));
});
