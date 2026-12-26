import * as Notifications from "expo-notifications";
import { userApi, NotificationPrefs } from "../api/user";

// The person's notification settings and the phone's permission, read once and shared by
// every in-app banner, so a burst of events never turns into a burst of requests.
const TTL_MS = 30_000;

export type NotificationGate = { at: number; prefs: NotificationPrefs | null; osDenied: boolean };

let cached: NotificationGate | null = null;
let loading: Promise<NotificationGate> | null = null;
let epoch = 0;

/** Forget what was read: settings changed, the app came back, or another account signed in. */
export function resetNotificationGate() {
  cached = null;
  loading = null;
  epoch += 1;
}

// Fails open: when the settings can't be read the user is in the app and a banner is
// harmless; the server still decides what gets pushed.
export function loadNotificationGate(): Promise<NotificationGate> {
  if (cached && Date.now() - cached.at < TTL_MS) return Promise.resolve(cached);
  if (loading) return loading;
  const mine = epoch;
  const run = (async () => {
    const [prefs, osDenied] = await Promise.all([
      userApi.getPreferences().then((res) => res.data.notificationPrefs ?? null).catch(() => null),
      Notifications.getPermissionsAsync().then((p) => p.status === "denied").catch(() => false),
    ]);
    const gate = { at: Date.now(), prefs, osDenied };
    if (mine === epoch) {
      cached = gate;
      loading = null;
    }
    return gate;
  })();
  loading = run;
  return run;
}
