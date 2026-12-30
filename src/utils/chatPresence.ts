// ---------------------------------------------------------------------------
// Chat presence — two tiny pieces of shared, non-React state that the chat
// notification code needs and that no single screen/context owns:
//
//  1. WHICH CONVERSATION IS ON SCREEN right now (if any), by its key ("r_<card>",
//     "s_<service conversation>", "o_<...>"). src/chat/useConversation.ts registers it
//     while the screen is FOCUSED. The in-app banner, the Chats list and the phone's
//     own notifications ask "is this message for the conversation the user is looking at?".
//
//  2. WHETHER THE IN-APP BANNER CHANNEL IS LIVE (socket connected, app in the
//     foreground, user signed in). The foreground push handler uses it to avoid
//     a duplicate alert: when the custom banner will show, the OS presentation
//     is suppressed; when it cannot (socket down), the OS banner is allowed so
//     the user is never left without any alert.
// ---------------------------------------------------------------------------

let activeChat: { token: symbol; key: string } | null = null;

// The native chat notifications are told of every change (services/chatPush.ts).
let presenceListener: ((activeKey: string, bannerLive: boolean) => void) | null = null;
let chatBannerLive = false;
const tellPresence = () => presenceListener?.(activeChat?.key ?? "", chatBannerLive);
export function onPresence(listener: (activeKey: string, bannerLive: boolean) => void) {
  presenceListener = listener;
  tellPresence();
}
/** The chat banner host: whether new messages reach it. Being on screen is checked natively. */
export function setChatBannerLive(live: boolean) {
  chatBannerLive = live;
  tellPresence();
}

/**
 * Marks a conversation as the one on screen. Returns the unregister function. A newer
 * registration replaces an older one, and a stale unregister never clears it.
 */
export function registerActiveChat(key: string): () => void {
  const token = Symbol("active-chat");
  activeChat = { token, key };
  tellPresence();
  return () => {
    if (activeChat?.token !== token) return;
    activeChat = null;
    tellPresence();
  };
}

/** True when this is the conversation currently on screen. */
export const isActiveChat = (key: string | null | undefined): boolean => !!key && activeChat?.key === key;

// One per in-app banner: chat messages, and every other notification.
export type BannerChannel = "chat" | "notice";
const bannerChannels = new Map<BannerChannel, () => boolean>();

/** Called by a banner host: reports whether it can currently show banners. */
export function registerBannerChannel(probe: () => boolean, channel: BannerChannel = "chat"): () => void {
  bannerChannels.set(channel, probe);
  return () => {
    if (bannerChannels.get(channel) === probe) bannerChannels.delete(channel);
  };
}

export function isBannerChannelLive(channel: BannerChannel = "chat"): boolean {
  const probe = bannerChannels.get(channel);
  if (!probe) return false;
  try {
    return !!probe();
  } catch {
    return false;
  }
}
