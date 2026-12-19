import { apiClient } from "./client";
import { shareRequest } from "./requestSharing";

export type ChatMessage = {
  _id: string;
  requestId: string;
  senderId: string;
  receiverId: string;
  text?: string;
  location?: { label?: string; latitude: number; longitude: number; isLive?: boolean; expiresAt?: string };
  // Photo messages. `text` doubles as the caption when both are present.
  image?: { url: string; width?: number; height?: number };
  // Set when the sender deleted this message for everyone — the server
  // strips the content and both clients render a "This message was deleted"
  // tombstone in place. Messages deleted only *for me* never reach the
  // client at all, so there is no flag for that case.
  deletedForEveryone?: boolean;
  // WhatsApp-style status. Outgoing ticks: isRead -> read (blue double),
  // deliveredAt -> delivered (grey double), neither -> sent (single).
  isRead?: boolean;
  deliveredAt?: string;
  readAt?: string;
  // Reply-to: id of the quoted message plus a server-resolved snippet.
  replyToMessageId?: string;
  replyPreview?: {
    messageId?: string;
    senderId?: string;
    text?: string;
    type?: "text" | "image" | "location";
    deleted?: boolean;
  };
  // One emoji per user per message.
  reactions?: { userId: string; emoji: string }[];
  createdAt: string;
  // Client-only (never sent by the server): set while a message exists only
  // locally. "sending" = optimistic / uploading, "failed" = tap to retry.
  localStatus?: "sending" | "failed";
};

// Maps to routes/chatRouter.js
export const chatApi = {
  // Shared between the Chats tab, the unread badge and the message banner (see requestSharing.ts):
  // any chat socket event or mutation invalidates it, `fresh: true` always hits the network.
  getConversations: (opts?: { fresh?: boolean }) =>
    shareRequest("chat:conversations", () => apiClient.get(`/chat/conversations`), { fresh: opts?.fresh }),
  // Paginated Chats list (opt-in on the server via `limit`; the unpaginated call above is kept
  // for the tab badge / banner). The first page is shared like getConversations; later pages
  // are one-off requests keyed by their cursor.
  getConversationsPage: (opts: { limit: number; cursor?: string | null; fresh?: boolean }) =>
    opts.cursor
      ? apiClient.get(`/chat/conversations`, { params: { limit: opts.limit, cursor: opts.cursor } })
      : shareRequest(`chat:conversations:page:${opts.limit}`, () => apiClient.get(`/chat/conversations`, { params: { limit: opts.limit } }), {
          fresh: opts.fresh,
        }),
  getMessages: (requestId: string) => apiClient.get(`/chat/${requestId}/messages`),
  // Newest page of the WHOLE thread with this person (merged across shared requests) plus the
  // header data (name, photo, presence) - one call instead of getMessages + getUserMessages.
  getThreadPage: (requestId: string, opts: { limit: number }) =>
    apiClient.get(`/chat/${requestId}/messages`, { params: { limit: opts.limit, merged: 1 } }),
  // One page of OLDER messages: `before` is "<ms>_<id>" of the oldest message already shown.
  getOlderMessages: (otherUserId: string, opts: { limit: number; before: string }) =>
    apiClient.get(`/chat/user/${otherUserId}/messages`, { params: { limit: opts.limit, before: opts.before } }),
  // Full history with one person, merged across every request you've shared
  // with them — backs the "Chats" tab so a bar opens the complete thread.
  getUserMessages: (otherUserId: string) => apiClient.get(`/chat/user/${otherUserId}/messages`),
  sendMessage: (
    requestId: string,
    payload: {
      text?: string;
      location?: { label?: string; latitude: number; longitude: number; isLive?: boolean; durationMinutes?: number };
      // base64 data URI (e.g. "data:image/jpeg;base64,...") — validated and
      // written to disk server-side by utils/imageUpload.js, same pattern
      // register-organization.tsx already uses for listing photos.
      image?: { dataUri: string; width?: number; height?: number };
      // Quote an earlier message in this conversation.
      replyToMessageId?: string;
    }
  ) => apiClient.post(`/chat/${requestId}/messages`, payload, {
    // A 5MB photo encoded as base64 can take a while on a slow connection —
    // the client's 15s global default would abort a perfectly good upload.
    timeout: 60000,
  }),
  markThreadRead: (requestId: string) => apiClient.post(`/chat/${requestId}/mark-read`),
  // Delete a whole conversation. forEveryone=false (default) only hides it
  // for the caller (they can still get new messages later); true hard-deletes
  // it for both participants. Maps to chatController.js's deleteConversation.
  deleteConversation: (otherUserId: string, forEveryone: boolean) =>
    apiClient.delete(`/chat/user/${otherUserId}`, { data: { forEveryone } }),
  // One tick of an in-progress live share — called every few seconds from a
  // watchPositionAsync callback while sharing is active.
  updateLiveLocation: (requestId: string, messageId: string, coords: { latitude: number; longitude: number }) =>
    apiClient.patch(`/chat/${requestId}/messages/${messageId}/location`, coords),
  stopLiveLocation: (requestId: string, messageId: string) =>
    apiClient.post(`/chat/${requestId}/messages/${messageId}/stop-location`),
  // Per-message delete. forEveryone=false hides it for the caller only;
  // true erases the content for both sides and leaves a tombstone, and is
  // only permitted to the sender within ~1 hour of sending (enforced
  // server-side — see chatController.js's deleteMessage).
  deleteMessage: (requestId: string, messageId: string, forEveryone: boolean) =>
    apiClient.delete(`/chat/${requestId}/messages/${messageId}`, { data: { forEveryone } }),
  // Add / change / remove (empty emoji, or the same emoji again) your reaction
  // on one message. Maps to chatController.js's reactToMessage.
  reactToMessage: (requestId: string, messageId: string, emoji: string) =>
    apiClient.post(`/chat/${requestId}/messages/${messageId}/reaction`, { emoji }),
};
