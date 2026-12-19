import AsyncStorage from "@react-native-async-storage/async-storage";
import { messagesForCache } from "../utils/chatPagination";

// Recent-messages cache so reopening a conversation paints instantly while the
// newest page is re-synced in the background (app/chat/[requestId].tsx).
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

const KEY_PREFIX = "chat_thread_v1:";
export const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_THREADS = 20;
const WRITE_DELAY_MS = 500;

export type CachedPeer = { otherUserId: string | null; otherName: string | null; otherPhoto: string };

export type CachedThread = {
  v: 1;
  ownerId: string;
  requestId: string;
  savedAt: number;
  messages: any[];
  /** Older history exists beyond the cached window. */
  hasOlder: boolean;
  peer: CachedPeer;
  requestIds: string[];
  activeRequestId: string;
};

export type ThreadSnapshot = Omit<CachedThread, "v" | "ownerId" | "requestId" | "savedAt">;

const memory = new Map<string, CachedThread>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
// Bumped by clearChatCache so a persist that was already queued cannot resurrect cleared data.
let epoch = 0;
let chain: Promise<void> = Promise.resolve();

const mapKey = (ownerId: string, requestId: string) => `${ownerId}:${requestId}`;
const storageKey = (ownerId: string, requestId: string) => `${KEY_PREFIX}${mapKey(ownerId, requestId)}`;

const isValid = (e: any, ownerId: string, requestId: string, now: number): e is CachedThread =>
  !!e &&
  e.v === 1 &&
  e.ownerId === ownerId &&
  e.requestId === requestId &&
  typeof e.savedAt === "number" &&
  now - e.savedAt <= CACHE_MAX_AGE_MS &&
  Array.isArray(e.messages) &&
  !!e.peer;

/** Synchronous, in-memory only: lets a screen paint cached messages on its very first render. */
export function peekChatCache(ownerId: string, requestId: string, now = Date.now()): CachedThread | null {
  const hit = memory.get(mapKey(ownerId, requestId));
  return hit && isValid(hit, ownerId, requestId, now) ? hit : null;
}

export async function readChatCache(ownerId: string, requestId: string, now = Date.now()): Promise<CachedThread | null> {
  const mem = peekChatCache(ownerId, requestId, now);
  if (mem) return mem;
  const startedEpoch = epoch;
  try {
    const raw = await AsyncStorage.getItem(storageKey(ownerId, requestId));
    if (!raw || startedEpoch !== epoch) return null;
    const parsed = JSON.parse(raw);
    if (!isValid(parsed, ownerId, requestId, now)) {
      void removeKeys([storageKey(ownerId, requestId)]);
      return null;
    }
    memory.set(mapKey(ownerId, requestId), parsed);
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

async function persist(ownerId: string, requestId: string, expectedEpoch: number) {
  await enqueue(async () => {
    if (expectedEpoch !== epoch) return;
    const entry = memory.get(mapKey(ownerId, requestId));
    if (!entry) return;
    await AsyncStorage.setItem(storageKey(ownerId, requestId), JSON.stringify(entry));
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
export function writeChatCache(ownerId: string, requestId: string, snapshot: ThreadSnapshot, now = Date.now()): void {
  const key = mapKey(ownerId, requestId);
  memory.set(key, {
    v: 1,
    ownerId,
    requestId,
    savedAt: now,
    messages: messagesForCache(snapshot.messages),
    hasOlder: snapshot.hasOlder,
    peer: snapshot.peer,
    requestIds: snapshot.requestIds,
    activeRequestId: snapshot.activeRequestId,
  });
  const pending = timers.get(key);
  if (pending) clearTimeout(pending);
  const scheduledEpoch = epoch;
  timers.set(
    key,
    setTimeout(() => {
      timers.delete(key);
      void persist(ownerId, requestId, scheduledEpoch);
    }, WRITE_DELAY_MS),
  );
}

/** A conversation was deleted / became unavailable: never show its old messages again. */
export async function removeChatCache(ownerId: string, requestIds: string[]): Promise<void> {
  const keys: string[] = [];
  for (const id of requestIds) {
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
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(KEY_PREFIX));
    if (keys.length) await AsyncStorage.multiRemove(keys);
  });
}
