import { apiClient } from "./client";

// Service conversations between a person and a verified organization (Professional
// Shared Chat), tied to one blood reservation, ambulance trip or hospital request.
// Maps to routes/conversationRouter.js. Donor and seeker chat stays on src/api/chat.ts.
export type ConversationKind = "bloodbank_reservation" | "ambulance_trip" | "hospital_request";
export type Side = "user" | "org";
export type WriteBlock = "VIEW_ONLY" | "ORGANIZATION_SUSPENDED" | "CLOSED" | "BLOCKED" | "CHAT_MUTED" | "CLOSED_BY_PLATFORM";

export type ConvMessage = {
  id: string;
  conversationId: string;
  clientId: string;
  side: Side;
  senderId: string;
  senderName: string;
  senderRole: string;
  branchName: string;
  type: "text" | "image" | "location" | "withdrawn";
  text: string;
  image: { width: number | null; height: number | null; path: string } | null;
  location: { latitude: number; longitude: number; label: string } | null;
  createdAt: string;
  deliveredAt: string | null;
  readAt: string | null;
  withdrawn: boolean;
};

export type ContextHistory = { status: string; at: string; by: string };

export type ConversationView = {
  id: string;
  kind: ConversationKind;
  side: Side;
  role: string;
  organization: { id: string; name: string; type: "bloodbank" | "ambulance" | "hospital"; verified: boolean; suspended: boolean };
  branch: { id: string; name: string; city: string; phone: string };
  requester: { name: string } | null;
  context: { kind: ConversationKind; id: string; status: string; open: boolean; endedAt: string | null; title: string; summary: Record<string, any>; path: string; history: ContextHistory[] };
  unread: number;
  otherReadAt: string | null;
  otherReadByName: string;
  lastMessageAt: string | null;
  canWrite: boolean;
  writeBlock: WriteBlock | null;
  canShareLocation: boolean;
  branchLocation: { latitude: number; longitude: number } | null;
  blockedByMe: boolean | null;
  closedByPlatform: boolean;
};

export type InboxRow = {
  id: string;
  kind: ConversationKind;
  title: string;
  organization: { id: string; name: string; type: string; verified: boolean };
  branchName: string;
  requesterName: string;
  lastMessageAt: string | null;
  lastMessage: { text: string; type: string; side: string } | null;
  unread: number;
  closedByPlatform: boolean;
};
export type Inbox = { items: InboxRow[]; hasMore: boolean; unreadConversations: number };
export type ReportReason = "harassment" | "spam" | "scam" | "inappropriate" | "privacy" | "other";

const q = (as?: Side | null) => (as ? `?as=${as}` : "");

export const conversationsApi = {
  inbox: (before?: string | null) => apiClient.get<Inbox>("/conversations", { params: before ? { before } : {} }).then((r) => r.data),
  orgInbox: (orgId: string, params: { branchId?: string | null; unread?: boolean; before?: string | null } = {}) =>
    apiClient
      .get<Inbox>(`/conversations/organization/${orgId}`, {
        params: { ...(params.branchId ? { branchId: params.branchId } : {}), ...(params.unread ? { unread: "1" } : {}), ...(params.before ? { before: params.before } : {}) },
      })
      .then((r) => r.data),
  open: (kind: ConversationKind, refId: string, as?: Side | null) =>
    apiClient.post<{ conversation: ConversationView }>("/conversations/open", { kind, refId, ...(as ? { as } : {}) }).then((r) => r.data.conversation),
  get: (id: string, as?: Side | null) => apiClient.get<{ conversation: ConversationView }>(`/conversations/${id}${q(as)}`).then((r) => r.data.conversation),
  messages: (id: string, as?: Side | null, before?: string | null) =>
    apiClient.get<{ items: ConvMessage[]; hasMore: boolean }>(`/conversations/${id}/messages${q(as)}`, { params: before ? { before, limit: 30 } : { limit: 30 } }).then((r) => r.data),
  sendText: (id: string, as: Side | null, clientId: string, text: string) =>
    apiClient.post<{ message: ConvMessage; duplicate: boolean }>(`/conversations/${id}/messages${q(as)}`, { clientId, type: "text", text }).then((r) => r.data.message),
  sendLocation: (id: string, as: Side | null, clientId: string, location: { latitude: number; longitude: number; label?: string }) =>
    apiClient.post<{ message: ConvMessage }>(`/conversations/${id}/messages${q(as)}`, { clientId, type: "location", location }).then((r) => r.data.message),
  sendImage: (id: string, as: Side | null, clientId: string, file: { uri: string; mimeType: string; width?: number; height?: number }, caption = "") => {
    const form = new FormData();
    form.append("clientId", clientId);
    form.append("type", "image");
    if (caption) form.append("text", caption);
    if (file.width) form.append("width", String(file.width));
    if (file.height) form.append("height", String(file.height));
    form.append("file", { uri: file.uri, name: `photo.${file.mimeType.split("/")[1] || "jpg"}`, type: file.mimeType } as any);
    return apiClient
      .post<{ message: ConvMessage }>(`/conversations/${id}/messages${q(as)}`, form, {
        headers: { "Content-Type": "multipart/form-data" },
        transformRequest: (body) => body,
        timeout: 60000,
      })
      .then((r) => r.data.message);
  },
  read: (id: string, as?: Side | null) => apiClient.post(`/conversations/${id}/read${q(as)}`, {}),
  delivered: (id: string, as?: Side | null) => apiClient.post(`/conversations/${id}/delivered${q(as)}`, {}),
  withdraw: (id: string, as: Side | null, messageId: string) =>
    apiClient.post<{ message: ConvMessage }>(`/conversations/${id}/messages/${messageId}/withdraw${q(as)}`, {}).then((r) => r.data.message),
  report: (id: string, as: Side | null, body: { messageId?: string | null; reason: ReportReason; note?: string }) =>
    apiClient.post(`/conversations/${id}/report${q(as)}`, body),
  blockOrganization: (orgId: string) => apiClient.post(`/conversations/organizations/${orgId}/block`, {}),
  unblockOrganization: (orgId: string) => apiClient.post(`/conversations/organizations/${orgId}/unblock`, {}),
  blockedOrganizations: () =>
    apiClient.get<{ organizations: { organizationId: string; name: string; type: string; since: string }[] }>("/conversations/blocked-organizations").then((r) => r.data.organizations),
  /** The photo's address; it opens only with the signed-in person's token (see ConversationImage). */
  imagePath: (m: ConvMessage, as?: Side | null) => (m.image ? `${m.image.path}${q(as)}` : ""),
};

/** Reporting a message in a donor or seeker chat (routes/chatRouter.js). */
export const donorSeekerReportApi = {
  report: (requestId: string, messageId: string, body: { reason: ReportReason; note?: string }) =>
    apiClient.post(`/chat/${requestId}/messages/${messageId}/report`, body),
};
