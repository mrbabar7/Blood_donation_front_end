import { apiClient } from "./client";
import { shareRequest } from "./requestSharing";
import type { ReportReason } from "./conversations";
import type { LcCardView } from "../utils/lifecycleCardModel";

// The shared chat (backend routes/chatsRouter.js): donor and seeker conversations, and
// conversations with blood banks, ambulance services and hospitals. A conversation is
// named by its key: r_<blood request card>, s_<service conversation> as the person who
// asked, o_<service conversation> as the organization's staff.

export type ChatKind = "blood_request" | "bloodbank_request" | "ambulance_trip" | "hospital_request";
export type MessageType = "text" | "image" | "location" | "deleted";
export type ChatLocation = { latitude: number; longitude: number; label: string; isLive: boolean; expiresAt: string | null };
export type ReplyQuote =
  | { id: string; deleted: true }
  | { id: string; deleted?: false; senderId: string; senderName: string; side: "user" | "org" | null; type: MessageType; text: string };
export type Reaction = { userId: string; emoji: string; name: string };

export type ChatMessage = {
  id: string;
  key: string;
  clientId: string | null;
  senderId: string;
  senderName: string;
  senderRole: string | null;
  /** "team": a colleague on the organization's side. */
  from: "me" | "team" | "them";
  type: MessageType;
  text: string;
  /** `path` opens only with the signed-in person's token; old photos are full links. */
  image: { width: number | null; height: number | null; path: string } | null;
  location: ChatLocation | null;
  replyTo: ReplyQuote | null;
  reactions: Reaction[];
  createdAt: string;
  deliveredAt: string | null;
  readAt: string | null;
  editedAt: string | null;
  /** Only on my own messages. */
  editableUntil?: string | null;
  deletableUntil?: string | null;
};

export type ChatState = { pinned: boolean; archived: boolean; mutedUntil: string | null };
export type Access = { read: boolean; write: boolean; block: string | null; text?: string };
export type Presence = { online: boolean; lastSeen: string | null } | null;
export type CallTarget = { requestId: string; userId: string } | null;
export type TimelineStep = { status: string; at: string };

export type RequestContext = {
  type: "request";
  reference: string;
  card: Omit<LcCardView, "allowedActions">;
  unitsTotal: number;
  unitNumber: number | null;
  campaign: { status: string; deadline: string | null; unlimited: boolean; decisionDueAt: string | null } | null;
  timeline: TimelineStep[];
};
export type ServiceContext = {
  type: "service";
  reference: string;
  organization: { id: string; name: string; type: string; verified: boolean };
  branch: { name: string; city: string; phone: string };
  status: string;
  open: boolean;
  endedAt: string | null;
  title: string;
  summary: Record<string, any>;
  path: string;
  branchLocation: { latitude: number; longitude: number } | null;
  closedByPlatform: boolean;
  timeline: TimelineStep[];
};

export type Conversation = {
  key: string;
  kind: ChatKind;
  me: { userId: string; name: string; photo: string; role: string };
  other: { userId: string | null; name: string; photo: string; role: string; presence: Presence; /** No account any more. */ deleted?: boolean };
  access: Access;
  blockedByMe: boolean;
  canBlock: boolean;
  /** Clear, delete, pin and archive: not in an organization's shared inbox. */
  canManage: boolean;
  canShareLocation: boolean;
  canShareLive: boolean;
  call: CallTarget;
  context: RequestContext | ServiceContext;
  unread: number;
  state: ChatState;
  limits: { textMax: number; editMinutes: number; deleteMinutes: number };
  serverTime: string;
};

export type ChatRow = {
  key: string;
  kind: ChatKind;
  other: { userId: string | null; name: string; photo: string; role: string; online: boolean; verified?: boolean; deleted?: boolean };
  myRole: string;
  reference: string;
  request: { cardId: string; method: string; bloodGroup: string; stage: string | null; holdReasons: string[]; final: { status: string } | null } | null;
  service: { type: string; title: string; status: string | null } | null;
  last: { id: string; type: MessageType; text: string; mine: boolean; at: string; deliveredAt: string | null; readAt: string | null } | null;
  access: Access;
  call: CallTarget;
  at: string;
  unread: number;
  state: ChatState;
};

export type MessagePage = { items: ChatMessage[]; hasMore: boolean; nextCursor: string | null; unread?: number; firstUnreadId?: string | null };
export type ChatListPage = { items: ChatRow[]; total: number; archivedCount: number; hasMore: boolean; nextCursor: string | null };
export type ChatSummary = { unreadMessages: number; unreadChats: number; unreadKeys: string[] };
export type ChatFilter = "all" | "unread" | "archived";
export type MuteChoice = "8h" | "1w" | "always" | "off";
export type PhotoFile = { uri: string; mimeType: string; width?: number; height?: number };
export type NewLocation = { latitude: number; longitude: number; label?: string; isLive?: boolean; durationMinutes?: number };

const at = (key: string, rest = "") => `/chats/${key}${rest}`;
const message = (r: { data: { message: ChatMessage } }) => r.data.message;

export const chatsApi = {
  list: (opts: { filter: ChatFilter; q?: string; cursor?: string | null; limit?: number }) =>
    apiClient
      .get<ChatListPage>("/chats", { params: { filter: opts.filter, limit: opts.limit ?? 20, ...(opts.q ? { q: opts.q } : {}), ...(opts.cursor ? { cursor: opts.cursor } : {}) } })
      .then((r) => r.data),
  /** Shared by the tab badge and the notification clean-up; any chat event makes it fresh again. */
  summary: () => shareRequest("chats:summary", () => apiClient.get<ChatSummary>("/chats/summary").then((r) => r.data)),
  get: (key: string) => apiClient.get<{ conversation: Conversation }>(at(key)).then((r) => r.data.conversation),
  messages: (key: string, opts: { before?: string | null; until?: string | null; limit?: number } = {}) =>
    apiClient
      .get<MessagePage>(at(key, "/messages"), { params: { limit: opts.limit ?? 30, ...(opts.before ? { before: opts.before } : {}), ...(opts.until ? { until: opts.until } : {}) } })
      .then((r) => r.data),
  send: (key: string, body: { clientId: string; text?: string; location?: NewLocation; replyTo?: string | null }) => apiClient.post(at(key, "/messages"), body).then(message),
  sendPhoto: (key: string, body: { clientId: string; text?: string; replyTo?: string | null }, file: PhotoFile, onProgress?: (part: number) => void) => {
    const form = new FormData();
    form.append("clientId", body.clientId);
    if (body.text) form.append("text", body.text);
    if (body.replyTo) form.append("replyTo", body.replyTo);
    if (file.width) form.append("width", String(file.width));
    if (file.height) form.append("height", String(file.height));
    form.append("file", { uri: file.uri, name: `photo.${file.mimeType.split("/")[1] || "jpg"}`, type: file.mimeType } as any);
    return apiClient
      .post(at(key, "/messages"), form, {
        headers: { "Content-Type": "multipart/form-data" },
        transformRequest: (b) => b,
        timeout: 90000,
        onUploadProgress: (e) => e.total && onProgress?.(Math.min(1, e.loaded / e.total)),
      })
      .then(message);
  },
  edit: (key: string, id: string, text: string) => apiClient.patch(at(key, `/messages/${id}`), { text }).then(message),
  deleteForMe: (key: string, id: string) => apiClient.delete(at(key, `/messages/${id}`)),
  deleteForEveryone: (key: string, id: string) => apiClient.delete(at(key, `/messages/${id}`), { params: { scope: "everyone" } }).then(message),
  react: (key: string, id: string, emoji: string | null) => apiClient.put(at(key, `/messages/${id}/reaction`), { emoji }).then(message),
  moveLive: (key: string, id: string, coords: { latitude: number; longitude: number }) => apiClient.patch(at(key, `/messages/${id}/location`), coords),
  stopLive: (key: string, id: string) => apiClient.post(at(key, `/messages/${id}/stop-location`), {}).then(message),
  read: (key: string) => apiClient.post(at(key, "/read"), {}),
  delivered: (key: string) => apiClient.post(at(key, "/delivered"), {}),
  setState: (key: string, body: { pinned?: boolean; archived?: boolean; mute?: MuteChoice }) => apiClient.patch<{ state: ChatState }>(at(key, "/state"), body).then((r) => r.data.state),
  clear: (key: string) => apiClient.post<{ undoUntil: string | null }>(at(key, "/clear"), {}).then((r) => r.data),
  /** Takes back a clear or a delete, for a minute. */
  undoClear: (key: string) => apiClient.post(at(key, "/clear"), { undo: true }),
  removeConversation: (key: string) => apiClient.delete(at(key)),
  block: (key: string) => apiClient.post(at(key, "/block"), {}),
  unblock: (key: string) => apiClient.delete(at(key, "/block")),
  report: (key: string, body: { messageId?: string | null; reason: ReportReason; note?: string }) => apiClient.post(at(key, "/report"), body),
};
