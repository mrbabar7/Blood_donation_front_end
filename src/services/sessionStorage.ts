// The ONE place that reads/writes auth credentials in expo-secure-store
// (Keychain on iOS, Keystore-backed on Android). Everything — AuthContext and the
// API client's refresh logic — goes through here, so
// there is a single token-storage mechanism.
//
// What is stored (never a password):
//   access token   short-lived JWT, sent as Bearer
//   refresh token  opaque secret; renews the access token until the server-side
//                  session reaches its absolute 30-day limit (or is revoked)
//   session expiry informational copy of the server's absolute expiry; the
//                  backend remains authoritative
//   user           the small cached profile the app already kept
import * as SecureStore from "expo-secure-store";

export const TOKEN_KEY = "blood_donation_token";
export const REFRESH_KEY = "blood_donation_refresh_token";
export const SESSION_EXPIRY_KEY = "blood_donation_session_expires_at";
export const USER_KEY = "blood_donation_user";
// "0" = the user un-ticked "Keep me signed in": the session lasts until the
// app is closed, and the stored login is dropped on the next cold start.
export const KEEP_KEY = "blood_donation_keep_signed_in";
// When a file picker or the camera was opened. See `whilePicking`.
export const PICKING_KEY = "blood_donation_picking_since";
// A Keychain/Keystore read can fail (locked device, corrupted entry, restore
// onto a new phone). Treat that as "nothing stored" rather than crashing.
async function safeGet(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}
async function safeDelete(key: string) {
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {}
}

// ---- in-memory ACCESS-token cache --------------------------------------------
// Every authenticated request used to await a Keystore/Keychain read in the
// axios request interceptor (a native bridge call + decryption per request).
// The access token is now read once and kept in memory.
//
// Correctness rules:
//   * This module is the ONLY writer of TOKEN_KEY, and every write/clear below
//     updates the cache, so login, refresh, logout and account switches stay in sync.
//   * `cacheGen` is bumped by every write/clear. A SecureStore read that was
//     started before a write finishes AFTER it must not overwrite the newer
//     value, so its result is dropped when the generation moved.
//   * Only the access token is cached. The refresh token ROTATES on every use
//     and replaying a stale one revokes the whole session, so it is always
//     read from SecureStore (it is only needed on a refresh, which is rare).
//   * Even if the cached access token were ever stale, the worst case is one
//     401 -> the normal refresh path, never a wrong login.
let accessCache: string | null | undefined; // undefined = not read yet
let accessRead: Promise<string | null> | null = null;
let cacheGen = 0;

async function readAccessFromStore(): Promise<string | null> {
  const gen = cacheGen;
  let value: string | null;
  try {
    value = await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    // A failed read (locked device, corrupted entry) is treated as "nothing
    // stored" for THIS call but never cached, so the next call tries again
    // exactly like before the cache existed.
    return null;
  }
  // A write/clear landed while we were reading: the cache already holds the truth.
  if (gen !== cacheGen) return accessCache === undefined ? value : accessCache;
  accessCache = value;
  return value;
}

export function getAccessToken(): Promise<string | null> {
  if (accessCache !== undefined) return Promise.resolve(accessCache);
  // Share one read between concurrent callers (startup fires several at once).
  if (!accessRead) {
    accessRead = readAccessFromStore().finally(() => {
      accessRead = null;
    });
  }
  return accessRead;
}

// Bypasses the cache and re-syncs it from SecureStore. Used where the answer
// decides whether a session is renewed (the 401 handler), so that decision is
// always made against what is really stored.
export async function getAccessTokenFresh(): Promise<string | null> {
  return readAccessFromStore();
}

// Starts the cache read early (called at import time from app/_layout.tsx) so
// it overlaps with font loading instead of waiting behind it. Never throws.
export function warmSessionCache(): void {
  void getAccessToken().catch(() => {});
}

export const getRefreshToken = () => safeGet(REFRESH_KEY);
export const getKeepSignedIn = () => safeGet(KEEP_KEY);

/**
 * How long the stored session still has, by this phone's clock. Zero or less: it is over.
 * Null: not known. Only ever used to close the app earlier, never to let anyone in.
 */
export async function getSessionTimeLeft(now: number = Date.now()): Promise<number | null> {
  const at = Date.parse((await safeGet(SESSION_EXPIRY_KEY)) ?? "");
  return Number.isNaN(at) ? null : at - now;
}

export async function getStoredUser<T = any>(): Promise<T | null> {
  const raw = await safeGet(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function saveTokens(t: { access: string; refresh?: string | null; sessionExpiresAt?: string | null }) {
  cacheGen++; // invalidate any read that is already in flight
  await SecureStore.setItemAsync(TOKEN_KEY, t.access);
  accessCache = t.access; // only after the write succeeded: cache never claims more than is stored
  cacheGen++;
  if (t.refresh) await SecureStore.setItemAsync(REFRESH_KEY, t.refresh);
  else if (t.refresh === null) await safeDelete(REFRESH_KEY);
  if (t.sessionExpiresAt) await SecureStore.setItemAsync(SESSION_EXPIRY_KEY, t.sessionExpiresAt);
  else if (t.sessionExpiresAt === null) await safeDelete(SESSION_EXPIRY_KEY);
}

export async function clearTokens() {
  cacheGen++; // invalidate any read that is already in flight
  accessCache = null; // signed out from this instant: no request may reuse the old token
  await Promise.all([safeDelete(TOKEN_KEY), safeDelete(REFRESH_KEY), safeDelete(SESSION_EXPIRY_KEY)]);
  cacheGen++;
}

// ---- cached profile + "keep me signed in" ----------------------------------
export async function saveUser(user: unknown) {
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
}
export const clearUser = () => safeDelete(USER_KEY);
export async function setKeepSignedIn(keep: boolean) {
  await SecureStore.setItemAsync(KEEP_KEY, keep ? "1" : "0");
}
export const clearKeepSignedIn = () => safeDelete(KEEP_KEY);

// ---- leaving the app for a moment to pick a file ----------------------------
// Android may close this app while the camera or the file picker is in front of
// it. With "Keep me signed in" off, coming back would then look like a new start
// and end the session in the middle of a form. The time the picker was opened is
// kept while it is open, so that one return shortly afterwards is recognised.
export const PICKING_LIMIT_MS = 10 * 60 * 1000;

export async function whilePicking<T>(open: () => Promise<T>): Promise<T> {
  if ((await getKeepSignedIn()) !== "0") return open();
  try {
    await SecureStore.setItemAsync(PICKING_KEY, String(Date.now()));
  } catch {} // the picker still opens
  try {
    return await open();
  } finally {
    await safeDelete(PICKING_KEY);
  }
}

/** Whether this start is a return from a picker. True at most once for each time one was opened. */
export async function returnedFromPicker(now: number = Date.now()): Promise<boolean> {
  const since = Number(await safeGet(PICKING_KEY));
  if (!since) return false;
  await safeDelete(PICKING_KEY);
  return now >= since && now - since <= PICKING_LIMIT_MS;
}

// Wipes every stored credential (used when a session ends or can no longer be trusted).
export async function clearAllCredentials() {
  await Promise.all([clearTokens(), clearUser(), safeDelete(PICKING_KEY)]);
}
