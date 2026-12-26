// Grouped chat notifications on Android: one per conversation, updated in place, with a
// summary that holds them together, and removed once the conversation is read anywhere.
// The server sends data-only pushes ("chat_v2", "chat_read"); this draws them, also when
// the app is closed. iOS and older app versions get ordinary notifications instead.
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { chatsApi } from "../api/chats";
import { chatTextIn, type ChatT } from "../i18n/chatTranslations";
import { CHAT_CHANNEL, CHAT_KEY, CHAT_SUMMARY_ID, buildChatNotification, buildChatSummary, notificationIdFor, parseChatPush, shownChats, type ShownChat } from "../chat/notificationModel";
import { isActiveChat, isBannerChannelLive } from "../utils/chatPresence";
import { enqueueChatTap, type TapSource } from "../utils/notificationRouting";
import { getAccessToken } from "./sessionStorage";

let notifee: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const mod = require("@notifee/react-native");
  notifee = mod.default ?? mod;
} catch {
  notifee = null; // Expo Go or a preview: nothing to draw
}
const usable = () => !!notifee && Platform.OS === "android";

/** This version of the app draws chat notifications itself (User.chatPushVersion). */
export const chatPushVersion = () => (usable() ? 2 : undefined);

const PRESS = 1;
const READ_KEY = "chat_notifications_read";

// Conversations read here, and up to when: a push that was on its way then stays silent
async function readUpTo(): Promise<Record<string, number>> {
  try {
    return JSON.parse((await AsyncStorage.getItem(READ_KEY)) || "{}") || {};
  } catch {
    return {};
  }
}
async function rememberRead(key: string, at: number) {
  const all = await readUpTo();
  const newest = Object.entries({ ...all, [key]: Math.max(at, all[key] ?? 0) })
    .sort((a, b) => b[1] - a[1])
    .slice(0, 50);
  await AsyncStorage.setItem(READ_KEY, JSON.stringify(Object.fromEntries(newest)));
}

const displayed = async () => shownChats(await notifee.getDisplayedNotifications());

async function refreshSummary(t: ChatT) {
  const summary = buildChatSummary(await displayed(), t);
  if (summary) await notifee.displayNotification(summary);
  else await notifee.cancelNotification(CHAT_SUMMARY_ID);
}

// One change at a time, so two pushes at once can't draw over each other
let queue: Promise<unknown> = Promise.resolve();
const inTurn = <T>(job: () => Promise<T>): Promise<T | void> => {
  const run = queue.then(job).catch((err) => console.warn("[chat] notification failed", err?.message ?? err));
  queue = run;
  return run;
};

let lastLang: "en" | "ur" = "en";
const textOf = (lang: "en" | "ur"): ChatT => (key, vars) => chatTextIn(lang, key, vars);

async function show(data: any, background: boolean) {
  const push = parseChatPush(data);
  if (!push) return;
  // Signed out on this phone: a push that was still on its way shows nothing
  if (!(await getAccessToken())) return;
  chatsApi.delivered(push.key).catch(() => {});
  if (!background && (isActiveChat(push.key) || isBannerChannelLive())) return;
  await inTurn(async () => {
    const before = (await displayed()).find((n) => n.key === push.key);
    if (before && before.at > push.at) return;
    if (((await readUpTo())[push.key] ?? 0) >= push.at) return;
    lastLang = push.lang;
    const t = textOf(push.lang);
    await notifee.createChannel({ id: CHAT_CHANNEL, name: t("chatChannel"), importance: 4, sound: "default", vibration: true, visibility: 0 });
    const notification = buildChatNotification(push, t);
    try {
      await notifee.displayNotification(notification);
    } catch {
      // A photo that can't be loaded must not cost the notification
      await notifee.displayNotification(buildChatNotification({ ...push, photo: null }, t));
    }
    await refreshSummary(t);
  });
}

/** Removes the notification of a conversation that was read, up to `at` (server time). */
export async function cancelChatNotification(key: string, at: number): Promise<void> {
  if (!usable() || !CHAT_KEY.test(key)) return;
  await inTurn(async () => {
    if (at) await rememberRead(key, at);
    await notifee.cancelNotification(notificationIdFor(key));
    await refreshSummary(textOf(lastLang));
  });
}

/** The chat notifications on this phone now. */
export const shownChatNotifications = (): Promise<ShownChat[]> => (usable() ? displayed().catch(() => []) : Promise.resolve([]));

/** Removes those among `before` that are no longer unread, for a "read" push that never arrived. */
export async function keepChatNotifications(before: ShownChat[], unreadKeys: string[]): Promise<void> {
  // An organization's inbox isn't part of the person's own unread list
  const read = before.filter((n) => n.key[0] !== "o" && !unreadKeys.includes(n.key));
  if (read.length) await removeAll(read);
}

async function removeAll(old: ShownChat[]) {
  await inTurn(async () => {
    // One that was updated since stays
    const stale = (await displayed()).filter((n) => old.some((o) => o.key === n.key && o.at >= n.at));
    if (!stale.length) return;
    for (const n of stale) await notifee.cancelNotification(notificationIdFor(n.key));
    await refreshSummary(textOf(lastLang));
  });
}
/** Signed out: this account's conversations leave the notification area. */
export const clearChatNotifications = async () => removeAll(await shownChatNotifications());

/** A push from FCM. True when it was about a chat. */
export async function handleChatDataMessage(data: any, { background = false } = {}): Promise<boolean> {
  if (data?.type !== "chat_v2" && data?.type !== "chat_read") return false;
  if (!usable()) return true;
  if (data.type === "chat_read") await cancelChatNotification(String(data.key || ""), Number(data.at) || 0);
  else await show(data, background);
  return true;
}

/** A tap on a chat notification: NotificationRouter opens the conversation when the app is ready. */
export function handleChatNotificationTap(notification: any, source: TapSource): boolean {
  const data = notification?.data;
  if (data?.type === "chat_summary") return enqueueChatTap({ type: "chat_list" }, source);
  return data?.type === "chat_v2" && enqueueChatTap(data, source);
}
export const handleChatNotifeeEvent = (event: { type: number; detail: any }): boolean => event?.type === PRESS && handleChatNotificationTap(event.detail?.notification, "push");
