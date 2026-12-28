import { apiClient } from "./client";

// Opening a conversation about one blood request, ambulance trip or hospital request,
// an organization's shared inbox, and blocked organizations (routes/conversationRouter.js).
// The conversations themselves are in src/api/chats.ts.
export type ConversationKind = "bloodbank_request" | "ambulance_trip" | "hospital_request";
export type Side = "user" | "org";
export type WriteBlock = "VIEW_ONLY" | "ORGANIZATION_SUSPENDED" | "CLOSED" | "BLOCKED" | "CHAT_MUTED" | "CLOSED_BY_PLATFORM" | "ACCOUNT_DELETED";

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

export const conversationsApi = {
  orgInbox: (orgId: string, params: { branchId?: string | null; unread?: boolean; before?: string | null } = {}) =>
    apiClient
      .get<Inbox>(`/conversations/organization/${orgId}`, {
        params: { ...(params.branchId ? { branchId: params.branchId } : {}), ...(params.unread ? { unread: "1" } : {}), ...(params.before ? { before: params.before } : {}) },
      })
      .then((r) => r.data),
  open: (kind: ConversationKind, refId: string, as?: Side | null) =>
    apiClient.post<{ conversation: { id: string } }>("/conversations/open", { kind, refId, ...(as ? { as } : {}) }).then((r) => r.data.conversation),
  unblockOrganization: (orgId: string) => apiClient.post(`/conversations/organizations/${orgId}/unblock`, {}),
  blockedOrganizations: () =>
    apiClient.get<{ organizations: { organizationId: string; name: string; type: string; since: string }[] }>("/conversations/blocked-organizations").then((r) => r.data.organizations),
};
