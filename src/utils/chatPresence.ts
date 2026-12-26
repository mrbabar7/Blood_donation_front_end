// ---------------------------------------------------------------------------
// Chat presence — two tiny pieces of shared, non-React state that the chat
// notification code needs and that no single screen/context owns:
//
//  1. WHICH CONVERSATION IS ON SCREEN right now (if any).
//     app/chat/[requestId].tsx registers itself while it is FOCUSED. The
//     foreground banner (components/ChatMessageBanner.tsx), the Chats list
//     (app/(tabs)/chats.tsx) and the foreground push handler
//     (services/foregroundNotifications.ts) all ask the same question — "is
//     this message for the conversation the user is looking at?" — so the
//     answer lives here instead of being re-derived in three places.
//
//     A conversation here is a PERSON, not one request: the thread merges every
//     request two users share (see chatController.getUserMessages), so a
//     message may arrive with a different requestId than the one in the route.
//     The registered matcher therefore compares against the screen's full
//     requestIds list AND the other participant's user id.
//
//  2. WHETHER THE IN-APP BANNER CHANNEL IS LIVE (socket connected, app in the
//     foreground, user signed in). The foreground push handler uses it to avoid
//     a duplicate alert: when the custom banner will show, the OS presentation
//     is suppressed; when it cannot (socket down), the OS banner is allowed so
//     the user is never left without any alert.
// ---------------------------------------------------------------------------

export type ChatProbe = {
  requestId?: string | null;
  otherUserId?: string | null;
};

type Matcher = (probe: ChatProbe) => boolean;

let activeChat: { token: symbol; match: Matcher } | null = null;

/**
 * Marks a conversation as the one on screen. Returns the unregister function —
 * pass it straight back from a focus effect so blur/unmount clears it. A newer
 * registration replaces an older one, and a stale unregister never clears it.
 */
export function registerActiveChat(match: Matcher): () => void {
  const token = Symbol("active-chat");
  activeChat = { token, match };
  return () => {
    if (activeChat && activeChat.token === token) activeChat = null;
  };
}

/** True when `probe` belongs to the conversation currently on screen. */
export function isActiveChat(probe: ChatProbe): boolean {
  if (!activeChat) return false;
  try {
    return !!activeChat.match(probe);
  } catch {
    return false;
  }
}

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
