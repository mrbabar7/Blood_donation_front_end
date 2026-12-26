// Live location sharing. It starts only from the "share live" choice in a chat, belongs to
// one message, and sends this phone's position while the app is open. Leaving the chat
// doesn't stop it; Stop, the end time, a block or the end of the request does.
import * as Location from "expo-location";
import { useSyncExternalStore } from "react";
import { chatsApi } from "../api/chats";

const EVERY_MS = 8000;
const EVERY_M = 15;
// The server refused for good: the share is over
const FINAL = [401, 403, 404, 409, 410];

export type LiveShare = { key: string; messageId: string; until: number };
let shares: LiveShare[] = [];
let watch: Location.LocationSubscription | null = null;
let starting = false;
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const listeners = new Set<() => void>();

function set(next: LiveShare[]) {
  shares = next;
  if (!shares.length) {
    watch?.remove();
    watch = null;
  }
  listeners.forEach((l) => l());
}

/** This phone stops sending. The server ends the share itself, on Stop or at its time. */
export function endLiveShare(messageId: string) {
  const timer = timers.get(messageId);
  if (timer) clearTimeout(timer);
  timers.delete(messageId);
  if (shares.some((s) => s.messageId === messageId)) set(shares.filter((s) => s.messageId !== messageId));
}

/** Signed out, or another account: nothing of this one continues. */
export function endAllLiveShares() {
  timers.forEach(clearTimeout);
  timers.clear();
  set([]);
}

function send(at: { latitude: number; longitude: number }) {
  for (const s of shares) {
    if (Date.now() >= s.until) endLiveShare(s.messageId);
    else
      chatsApi.moveLive(s.key, s.messageId, at).catch((err) => {
        if (FINAL.includes(err?.response?.status)) endLiveShare(s.messageId);
      });
  }
}

export async function startLiveShare(share: LiveShare) {
  endLiveShare(share.messageId);
  // setTimeout can't hold more than about 24 days; a share is 8 hours at most
  timers.set(share.messageId, setTimeout(() => endLiveShare(share.messageId), Math.max(0, share.until - Date.now())));
  set([...shares, share]);
  if (watch || starting) return;
  starting = true;
  try {
    const started = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: EVERY_MS, distanceInterval: EVERY_M }, (p) =>
      send({ latitude: p.coords.latitude, longitude: p.coords.longitude }),
    );
    if (shares.length) watch = started;
    else started.remove();
  } catch {
    // Location was switched off since: the message keeps the last position until its end time
    endAllLiveShares();
  } finally {
    starting = false;
  }
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
/** The shares this phone is sending now. */
export const useLiveShares = () => useSyncExternalStore(subscribe, () => shares, () => shares);
