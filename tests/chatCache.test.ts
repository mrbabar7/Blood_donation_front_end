// Run with:
//   node --experimental-strip-types --import ./tests/mocks/chat/register.mjs --test tests/chatCache.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  CACHE_MAX_AGE_MS,
  clearChatCache,
  peekChatCache,
  readChatCache,
  removeChatCache,
  writeChatCache,
} from "../src/store/chatCache.ts";

const store: any = AsyncStorage;
const hex = (n: number) => n.toString(16).padStart(24, "0");
const msgs = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ _id: hex(from + i), createdAt: new Date(1_700_000_000_000 + (from + i) * 1000).toISOString() }));
const snap = (messages: any[], extra: Record<string, unknown> = {}) => ({
  messages,
  hasOlder: true,
  peer: { otherUserId: "peer1", otherName: "Ali", otherPhoto: "" },
  requestIds: ["r1"],
  activeRequestId: "r1",
  ...extra,
});
const settle = (ms = 650) => new Promise((r) => setTimeout(r, ms)); // > WRITE_DELAY_MS + chain

test("write is readable immediately from memory and persisted shortly after", async () => {
  await clearChatCache();
  writeChatCache("userA", "r1", snap(msgs(1, 5)));
  assert.equal(peekChatCache("userA", "r1")?.messages.length, 5);
  assert.equal(store.__mem.size, 0, "disk write is deferred");
  await settle();
  assert.equal(store.__mem.size, 1);
});

test("a burst of writes for one conversation costs a single disk write (coalesced)", async () => {
  await clearChatCache();
  let sets = 0;
  const orig = store.setItem;
  store.setItem = async (k: string, v: string) => {
    sets++;
    return orig(k, v);
  };
  for (let i = 1; i <= 10; i++) writeChatCache("userA", "r1", snap(msgs(1, i)));
  await settle();
  store.setItem = orig;
  assert.equal(sets, 1);
  assert.equal(JSON.parse(store.__mem.get("chat_thread_v1:userA:r1")).messages.length, 10);
});

test("only the newest 30 confirmed messages are stored, never optimistic ones", async () => {
  await clearChatCache();
  const local = { _id: "local-1", createdAt: new Date().toISOString(), localStatus: "sending" };
  writeChatCache("userA", "r1", snap([...msgs(1, 80), local]));
  const e = peekChatCache("userA", "r1")!;
  assert.equal(e.messages.length, 30);
  assert.equal(e.messages[0]._id, hex(51));
  assert.ok(!e.messages.some((m: any) => m._id === "local-1"));
});

test("another account can never read this account's cache (memory and disk)", async () => {
  await clearChatCache();
  writeChatCache("userA", "r1", snap(msgs(1, 3)));
  await settle();
  assert.equal(peekChatCache("userB", "r1"), null);
  assert.equal(await readChatCache("userB", "r1"), null);
  // a copied / tampered entry whose owner field does not match is rejected as well
  const raw = store.__mem.get("chat_thread_v1:userA:r1");
  store.__mem.set("chat_thread_v1:userB:r1", raw);
  assert.equal(await readChatCache("userB", "r1"), null);
});

test("two conversations of the same account stay separate (no cross-conversation leak)", async () => {
  await clearChatCache();
  writeChatCache("userA", "r1", snap(msgs(1, 3)));
  writeChatCache("userA", "r2", snap(msgs(100, 102), { requestIds: ["r2"], activeRequestId: "r2" }));
  assert.deepEqual(peekChatCache("userA", "r1")!.messages.map((m: any) => m._id), msgs(1, 3).map((m) => m._id));
  assert.deepEqual(peekChatCache("userA", "r2")!.messages.map((m: any) => m._id), msgs(100, 102).map((m) => m._id));
});

test("a cold start (empty memory) restores the entry from disk", async () => {
  await clearChatCache();
  writeChatCache("userA", "r1", snap(msgs(1, 4)));
  await settle();
  // simulate an app restart: keep disk, lose memory
  const disk = new Map(store.__mem);
  await clearChatCache(); // wipes memory AND disk
  assert.equal(store.__mem.size, 0);
  disk.forEach((v, k) => store.__mem.set(k, v));
  const hit = await readChatCache("userA", "r1");
  assert.equal(hit?.messages.length, 4);
  assert.equal(hit?.peer.otherName, "Ali");
});

test("entries older than 7 days are ignored and removed", async () => {
  await clearChatCache();
  const t0 = 1_700_000_000_000;
  writeChatCache("userA", "r1", snap(msgs(1, 3)), t0);
  await settle();
  const disk = new Map(store.__mem);
  await clearChatCache();
  disk.forEach((v, k) => store.__mem.set(k, v));
  assert.equal(await readChatCache("userA", "r1", t0 + CACHE_MAX_AGE_MS + 1), null);
  await settle(50);
  assert.equal(store.__mem.size, 0, "expired entry deleted from disk");
});

test("logout / account switch wipes memory, disk and pending writes", async () => {
  await clearChatCache();
  writeChatCache("userA", "r1", snap(msgs(1, 3)));
  await settle();
  writeChatCache("userA", "r2", snap(msgs(1, 3))); // still pending when the user logs out
  await clearChatCache();
  await settle();
  assert.equal(store.__mem.size, 0, "pending write must not resurrect data after logout");
  assert.equal(peekChatCache("userA", "r1"), null);
  assert.equal(peekChatCache("userA", "r2"), null);
});

test("removeChatCache forgets a deleted conversation", async () => {
  await clearChatCache();
  writeChatCache("userA", "r1", snap(msgs(1, 3)));
  writeChatCache("userA", "r2", snap(msgs(1, 3)));
  await settle();
  await removeChatCache("userA", ["r1"]);
  assert.equal(peekChatCache("userA", "r1"), null);
  assert.equal(await readChatCache("userA", "r1"), null);
  assert.ok(peekChatCache("userA", "r2"));
  assert.equal(store.__mem.has("chat_thread_v1:userA:r1"), false);
});

test("at most 20 conversations are kept per account (least recently saved evicted)", async () => {
  await clearChatCache();
  for (let i = 1; i <= 23; i++) {
    writeChatCache("userA", `r${i}`, snap(msgs(1, 2)), 1_700_000_000_000 + i);
    await settle(560);
  }
  const keys = [...store.__mem.keys()].filter((k: string) => k.startsWith("chat_thread_v1:userA:"));
  assert.equal(keys.length, 20);
  assert.ok(!keys.includes("chat_thread_v1:userA:r1"));
  assert.ok(keys.includes("chat_thread_v1:userA:r23"));
});

test("corrupted storage behaves like an empty cache", async () => {
  await clearChatCache();
  store.__mem.set("chat_thread_v1:userA:r9", "{not json");
  assert.equal(await readChatCache("userA", "r9"), null);
});
