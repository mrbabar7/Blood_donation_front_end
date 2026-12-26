import AsyncStorage from "@react-native-async-storage/async-storage";
import type { LocalMessage } from "../chat/model";
import type { Conversation } from "../api/chats";

// Recent-messages cache so reopening a conversation paints instantly while the
// newest page is re-synced in the background (src/chat/useConversation.ts).
//
// Privacy / isolation
//  * One entry per (signed-in user, conversation): the key embeds the owner id AND the
//    stored entry repeats it, so a read for another account can never match.
//  * Cleared on logout / account switch (StoreProvider's SessionBridge -> clearChatCache).
//  * Only the newest CACHE_MESSAGE_LIMIT server-confirmed messages are kept (never
//    optimistic ones), for at most MAX_THREADS conversations (LRU), for at most
//    CACHE_MAX_AGE_MS. It lives in the app's sandboxed storage; it is NOT encrypted.
//  * Nothing global: no module-level state is shared across accounts without the owner id.
//
// Lifetime: an entry older than 7 days is ignored and deleted on read. Freshness is not
// the cache's job - the screen always re-syncs the newest page after painting from it.

// v1 entries (one per person, from earlier versions) are removed with the rest on sign-out.
const ALL_PREFIX = "chat_thread_v";
const KEY_PREFIX = "chat_thread_v2:";
export const CACHE_MESSAGE_LIMIT = 30;
export const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_THREADS = 20;
const WRITE_DELAY_MS = 500;

export type CachedThread = {
  v: 2;
  ownerId: string;
  key: string;
  savedAt: number;
  /** Newest first. */
  messages: LocalMessage[];
  /** Older history exists beyond the cached window. */
  hasOlder: boolean;
  conversation: Conversation;
};

export type ThreadSnapshot = Omit<CachedThread, "v" | "ownerId" | "key" | "savedAt">;

const memory = new Map<string, CachedThread>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
// Bumped by clearChatCache so a persist that was already queued cannot resurrect cleared data.
let epoch = 0;
let chain: Promise<void> = Promise.resolve();

const mapKey = (ownerId: string, chatKey: string) => `${ownerId}:${chatKey}`;
const storageKey = (ownerId: string, chatKey: string) => `${KEY_PREFIX}${mapKey(ownerId, chatKey)}`;

const isValid = (e: any, ownerId: string, chatKey: string, now: number): e is CachedThread =>
  !!e &&
  e.v === 2 &&
  e.ownerId === ownerId &&
  e.key === chatKey &&
  typeof e.savedAt === "number" &&
  now - e.savedAt <= CACHE_MAX_AGE_MS &&
  Array.isArray(e.messages) &&
  !!e.conversation;

/** Synchronous, in-memory only: lets a screen paint cached messages on its very first render. */
export function peekChatCache(ownerId: string, chatKey: string, now = Date.now()): CachedThread | null {
  const hit = memory.get(mapKey(ownerId, chatKey));
  return hit && isValid(hit, ownerId, chatKey, now) ? hit : null;
}

export async function readChatCache(ownerId: string, chatKey: string, now = Date.now()): Promise<CachedThread | null> {
  const mem = peekChatCache(ownerId, chatKey, now);
  if (mem) return mem;
  const startedEpoch = epoch;
  try {
    const raw = await AsyncStorage.getItem(storageKey(ownerId, chatKey));
    if (!raw || startedEpoch !== epoch) return null;
    const parsed = JSON.parse(raw);
    if (!isValid(parsed, ownerId, chatKey, now)) {
      void removeKeys([storageKey(ownerId, chatKey)]);
      return null;
    }
    memory.set(mapKey(ownerId, chatKey), parsed);
    return parsed;
  } catch {
    return null; // corrupted / unreadable -> behave as an empty cache
  }
}

function enqueue(job: () => Promise<void>): Promise<void> {
  chain = chain.then(job).catch(() => {
    // Best-effort: a full disk must never break chatting.
  });
  return chain;
}

async function removeKeys(keys: string[]) {
  await enqueue(async () => {
    if (keys.length > 0) await AsyncStorage.multiRemove(keys);
  });
}

async function persist(ownerId: string, chatKey: string, expectedEpoch: number) {
  await enqueue(async () => {
    if (expectedEpoch !== epoch) return;
    const entry = memory.get(mapKey(ownerId, chatKey));
    if (!entry) return;
    await AsyncStorage.setItem(storageKey(ownerId, chatKey), JSON.stringify(entry));
    // LRU cap: keep this owner's MAX_THREADS most recently saved conversations.
    const all = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(`${KEY_PREFIX}${ownerId}:`));
    if (all.length <= MAX_THREADS) return;
    const dated = await AsyncStorage.multiGet(all);
    const ranked = dated
      .map(([k, v]) => {
        try {
          return { k, at: (JSON.parse(v ?? "{}") as CachedThread).savedAt ?? 0 };
        } catch {
          return { k, at: 0 };
        }
      })
      .sort((a, b) => b.at - a.at);
    const evict = ranked.slice(MAX_THREADS).map((r) => r.k);
    if (evict.length) {
      await AsyncStorage.multiRemove(evict);
      for (const k of evict) memory.delete(k.slice(KEY_PREFIX.length));
    }
  });
}

/**
 * Updates the in-memory entry immediately and persists it shortly after (writes for one
 * conversation are coalesced, so a burst of ticks / reactions costs one disk write).
 */
export function writeChatCache(ownerId: string, chatKey: string, snapshot: ThreadSnapshot, now = Date.now()): void {
  const key = mapKey(ownerId, chatKey);
  memory.set(key, {
    v: 2,
    ownerId,
    key: chatKey,
    savedAt: now,
    messages: snapshot.messages.filter((m) => !m.local).slice(0, CACHE_MESSAGE_LIMIT),
    hasOlder: snapshot.hasOlder,
    conversation: snapshot.conversation,
  });
  const pending = timers.get(key);
  if (pending) clearTimeout(pending);
  const scheduledEpoch = epoch;
  timers.set(
    key,
    setTimeout(() => {
      timers.delete(key);
      void persist(ownerId, chatKey, scheduledEpoch);
    }, WRITE_DELAY_MS),
  );
}

/** A conversation was deleted / became unavailable: never show its old messages again. */
export async function removeChatCache(ownerId: string, chatKeys: string[]): Promise<void> {
  const keys: string[] = [];
  for (const id of chatKeys) {
    const k = mapKey(ownerId, id);
    memory.delete(k);
    const t = timers.get(k);
    if (t) {
      clearTimeout(t);
      timers.delete(k);
    }
    keys.push(storageKey(ownerId, id));
  }
  await removeKeys(keys);
}

/** Logout / account switch: drop every cached conversation, in memory and on disk. */
export async function clearChatCache(): Promise<void> {
  epoch++;
  memory.clear();
  timers.forEach((t) => clearTimeout(t));
  timers.clear();
  await enqueue(async () => {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(ALL_PREFIX));
    if (keys.length) await AsyncStorage.multiRemove(keys);
  });
}
