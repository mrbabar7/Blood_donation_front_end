// The app's side of its chat notifications. On Android the native part draws them, one per
// conversation, without waiting for JavaScript (modules/incoming-calls/chats.ts). This tells it
// what is on screen and what was read, and hands taps to NotificationRouter.
import ChatNotifications, { type ShownChats } from "../../modules/incoming-calls/chats";
import { onPresence } from "../utils/chatPresence";
import { enqueueChatTap, type TapSource } from "../utils/notificationRouting";

onPresence((active, bannerLive) => ChatNotifications.screen(active, bannerLive));

function openTapped(source: TapSource) {
  const key = ChatNotifications.takeOpened();
  // `once`: the native part gives each tap once, so a second one is a real one
  if (key !== null) enqueueChatTap({ ...(key ? { type: "chat_v2", key } : { type: "chat_list" }), once: true }, source);
}
ChatNotifications.onOpened(() => openTapped("push"));
openTapped("cold-start"); // the tap that started the app; it waits for sign-in and the first screen

/** Removes the notification of a conversation that was read, up to `at` (server time). */
export const cancelChatNotification = (key: string, at: number) => { if (at) ChatNotifications.read(key, at); };

/** The chat notifications on this phone now. */
export const shownChatNotifications = () => ChatNotifications.shown();

/** Removes those among `before` that are no longer unread, for a "read" push that never arrived. */
export function keepChatNotifications(before: ShownChats, unreadKeys: string[]) {
  // An organization's inbox isn't part of the person's own unread list
  const read = Object.entries(before).filter(([key]) => key[0] !== "o" && !unreadKeys.includes(key));
  if (read.length) ChatNotifications.drop(Object.fromEntries(read));
}

/** Signed out: this account's conversations leave the notification area. */
export const clearChatNotifications = () => ChatNotifications.clear();
