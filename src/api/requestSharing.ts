// Request sharing for passive GET refreshes (no React / axios imports, so it
// runs under plain Node in tests/requestSharing.test.ts).
//
// Problem it solves: several parts of the app ask for the SAME list at the same
// moment - the tab bar badge counts, the dashboard stats strip, the Requests
// tab and the side drawer all call /seeker/my-requests (or the donor
// equivalents) on mount, focus and every socket event. Each used to start its
// own full request.
//
// Rules that keep the data correct:
//   * A caller joins an existing request only if it started under the SAME
//     data version. The version is bumped (`bumpDataVersion`) whenever the app
//     sends a mutation (POST/PUT/PATCH/DELETE), whenever a request-related
//     socket event arrives, and when the account changes - so nobody ever
//     receives a response that was started before a change they know about.
//   * A finished request is reused for `graceMs` (default 1 s) so refreshes
//     triggered by one burst of events (tab counts + dashboard + requests tab)
//     collapse into a single call.
//   * `fresh: true` (pull-to-refresh, explicit Retry) never joins anything.
//   * Failures are never cached: a rejected request is dropped immediately.

type Entry = { promise: Promise<unknown>; version: number; settledAt: number | null };

const entries = new Map<string, Entry>();
let dataVersion = 0;

export const DEFAULT_GRACE_MS = 1000;

export function getDataVersion(): number {
  return dataVersion;
}

/** Something changed server-side (or may have): nothing started earlier may be reused. */
export function bumpDataVersion(): void {
  dataVersion++;
  entries.clear();
}

export type ShareOptions = { fresh?: boolean; graceMs?: number; now?: () => number };

export function shareRequest<T = any>(key: string, start: () => Promise<T>, opts: ShareOptions = {}): Promise<T> {
  const now = opts.now ?? Date.now;
  const grace = opts.graceMs ?? DEFAULT_GRACE_MS;
  const existing = entries.get(key);
  if (!opts.fresh && existing && existing.version === dataVersion) {
    const live = existing.settledAt === null || now() - existing.settledAt <= grace;
    if (live) return existing.promise as Promise<T>;
  }
  const version = dataVersion;
  const entry: Entry = { promise: undefined as unknown as Promise<unknown>, version, settledAt: null };
  const promise = start().then(
    (value) => {
      entry.settledAt = now();
      return value;
    },
    (err) => {
      // Never reuse a failure.
      if (entries.get(key) === entry) entries.delete(key);
      throw err;
    },
  );
  entry.promise = promise;
  entries.set(key, entry);
  return promise;
}

// Socket events after which any earlier list response may be out of date.
export const DATA_CHANGING_EVENTS = new Set([
  "blood_request_status_updated",
  "new_blood_request_received",
  "donor_marked_donated",
  "chat_history_deleted",
  "notifications_read",
  // The conversation list (Chats tab, tab badge, message banner) changes on these.
  "chat_message",
  "chat_deleted",
  "chat_message_deleted",
  "new_notification_received",
]);

export function onServerEvent(event: string): void {
  if (DATA_CHANGING_EVENTS.has(event)) bumpDataVersion();
}

const MUTATING = new Set(["post", "put", "patch", "delete"]);
export function onRequestSent(method?: string): void {
  if (method && MUTATING.has(method.toLowerCase())) bumpDataVersion();
}

// Session-long cache for rarely-changing PUBLIC data (the region list). Never
// holds user data, so it needs no account isolation. Failures are not cached.
const ttlEntries = new Map<string, { value: Promise<unknown>; at: number }>();
export function ttlCached<T = any>(key: string, ttlMs: number, start: () => Promise<T>, now: () => number = Date.now): Promise<T> {
  const hit = ttlEntries.get(key);
  if (hit && now() - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = start().catch((err) => {
    if (ttlEntries.get(key)?.value === value) ttlEntries.delete(key);
    throw err;
  });
  ttlEntries.set(key, { value, at: now() });
  return value;
}

export function resetRequestSharing(): void {
  entries.clear();
  dataVersion++;
}
