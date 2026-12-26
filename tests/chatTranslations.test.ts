// Run with:  node --experimental-strip-types --import ./tests/mocks/chat/register.mjs --test tests/chatTranslations.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { chatText, chatTextIn } from "../src/i18n/chatTranslations.ts";

const { en, ur } = chatText as { en: Record<string, string>; ur: Record<string, string> };
const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test("English and Urdu have the same texts with the same placeholders", () => {
  assert.deepEqual(Object.keys(ur).sort(), Object.keys(en).sort());
  for (const k of Object.keys(en)) assert.deepEqual(holes(ur[k]), holes(en[k]), k);
  for (const k of Object.keys(ur)) if (!/^chatUnitsTotal$/.test(k)) assert.match(ur[k], /[\u0600-\u06FF]|^\{/, k);
});

test("every text the chat screens name exists", () => {
  const dir = "src/components/chat/";
  const files = [...readdirSync(dir).map((f) => dir + f), "app/(tabs)/chats.tsx", "src/chat/context.ts", "src/chat/model.ts", "src/chat/notificationModel.ts", "src/components/ChatMessageBanner.tsx"];
  for (const f of files)
    for (const [, key] of readFileSync(f, "utf8").matchAll(/"((?:chat|sg)[A-Z][A-Za-z0-9]*(?:_[a-z_]+)?)"/g)) assert.ok(key in en || chatTextIn("en", key) !== key, `${f}: ${key}`);
});
