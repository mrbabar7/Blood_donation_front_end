import * as Notifications from "expo-notifications";
import { isActiveChat, isBannerChannelLive } from "../utils/chatPresence";

// ---------------------------------------------------------------------------
// Foreground push presentation.
//
// expo-notifications asks this handler what to do with a push that arrives
// WHILE THE APP IS OPEN. Until now none was registered, so the OS presented
// nothing in that case (and nothing replaced it) — which is why a chat message
// outside the open conversation produced no visible alert at all.
//
// Policy (this only ever runs for foreground delivery; background / killed
// delivery is presented by the OS exactly as before, and a tap still goes
// through the existing response listener in SocketContext -> deep link):
//
//   chat push, conversation on screen   -> nothing (the thread shows it)
//   chat push, in-app banner is live    -> nothing from the OS; the custom
//                                          banner (components/ChatMessageBanner)
//                                          is driven by the socket's
//                                          "chat_message" event for the SAME
//                                          message, so the user gets ONE alert
//   chat push, socket is down           -> let the OS show its banner, so a
//                                          dropped connection never means no
//                                          alert at all
//   request / availability push         -> the same rule, with the notification
//                                          banner (LifecycleNotificationBanner)
//                                          driven by "new_notification_received"
//   any other notification type         -> nothing: it is in the inbox and other
//                                          code owns its in-app UI.
//
// Sound is intentionally never played from here for the suppressed cases: the
// custom banner is silent, so nothing can double-ring, and the OS-presented
// fallback uses the notification channel's own sound, which already honours
// the device's silent / Do-Not-Disturb settings.
// ---------------------------------------------------------------------------

const HIDDEN: Notifications.NotificationBehavior = {
  shouldShowBanner: false,
  shouldShowList: false,
  shouldPlaySound: false,
  shouldSetBadge: false,
};

const SHOWN: Notifications.NotificationBehavior = {
  shouldShowBanner: true,
  shouldShowList: true,
  shouldPlaySound: true,
  shouldSetBadge: false,
};

let configured = false;

/** Registers the foreground handler once. Safe to call repeatedly / at import time. */
export function configureForegroundNotifications() {
  if (configured) return;
  configured = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async (notification) => {
        const data: any = notification?.request?.content?.data;
        if (data?.engine === "v2" || data?.type === "donor_available") return isBannerChannelLive("notice") ? HIDDEN : SHOWN;
        if (data?.type !== "chat") return HIDDEN;

        // Chat push payload (backend chatPushService): chatRoomId === requestId.
        if (
          isActiveChat({
            requestId: data.chatRoomId ? String(data.chatRoomId) : null,
            otherUserId: data.senderId ? String(data.senderId) : null,
          })
        ) {
          return HIDDEN;
        }
        return isBannerChannelLive() ? HIDDEN : SHOWN;
      },
    });
  } catch {
    // Native module unavailable (e.g. a JS-only preview) — nothing to configure.
    configured = false;
  }
}
