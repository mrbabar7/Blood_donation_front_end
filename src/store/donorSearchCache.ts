import AsyncStorage from "@react-native-async-storage/async-storage";
import { cacheDisposition } from "./donorSearchLogic";

// Persisted FIRST page of recent donor searches (stale-while-revalidate, see
// donorSearchLogic.ts for the freshness windows). Only plain serializable data
// is stored - never sockets, timers, loading flags or abort handles - and it
// is dropped on logout / account change.
//
// AsyncStorage (already a dependency, works in Expo Go and dev builds) rather
// than MMKV: this is one small JSON blob read once per search, so MMKV's
// synchronous speed-up would not be measurable, while it would add a native
// module that cannot run in Expo Go.

const STORAGE_KEY = "donor_search_first_page_v1";
const MAX_ENTRIES = 3;

export type CachedFirstPage = {
  items: any[];
  nextCursor: string | null;
  hasMore: boolean;
  savedAt: number;
};

type Blob = { v: 1; ownerId: string; entries: Record<string, CachedFirstPage> };

const isEntry = (e: any): e is CachedFirstPage =>
  !!e &&
  Array.isArray(e.items) &&
  typeof e.savedAt === "number" &&
  typeof e.hasMore === "boolean" &&
  (e.nextCursor === null || typeof e.nextCursor === "string");

async function readBlob(): Promise<Blob | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.v !== 1 || typeof parsed.ownerId !== "string" || typeof parsed.entries !== "object") {
      return null;
    }
    return parsed as Blob;
  } catch {
    return null; // corrupted / unreadable -> behave as an empty cache
  }
}

// Phone numbers are only revealed once a request is accepted - never write
// them to unencrypted storage. They are re-fetched by the revalidation.
const sanitize = (items: any[]) => items.map((d) => (d && d.mobileNumber ? { ...d, mobileNumber: null } : d));

export async function readCachedFirstPage(ownerId: string, queryKey: string): Promise<CachedFirstPage | null> {
  const blob = await readBlob();
  if (!blob || blob.ownerId !== ownerId) return null;
  const entry = blob.entries[queryKey];
  if (!isEntry(entry) || cacheDisposition(entry.savedAt) === "expired") return null;
  return entry;
}

// Writes are chained so two quick searches can't interleave their
// read-modify-write and drop each other's entry.
let writeChain: Promise<void> = Promise.resolve();

export function writeCachedFirstPage(ownerId: string, queryKey: string, entry: CachedFirstPage): Promise<void> {
  writeChain = writeChain
    .then(async () => {
      const existing = await readBlob();
      const entries = existing && existing.ownerId === ownerId ? existing.entries : {};
      entries[queryKey] = { ...entry, items: sanitize(entry.items) };
      const newest = Object.entries(entries)
        .filter(([, e]) => isEntry(e))
        .sort((a, b) => b[1].savedAt - a[1].savedAt)
        .slice(0, MAX_ENTRIES);
      const blob: Blob = { v: 1, ownerId, entries: Object.fromEntries(newest) };
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(blob));
    })
    .catch(() => {
      // Cache is best-effort: a full disk must never break searching.
    });
  return writeChain;
}

export async function clearDonorSearchCache(): Promise<void> {
  writeChain = writeChain.then(() => AsyncStorage.removeItem(STORAGE_KEY).catch(() => {}));
  await writeChain;
}
