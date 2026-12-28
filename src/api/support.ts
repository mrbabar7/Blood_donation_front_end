import { apiClient } from "./client";

export type SupportMessage = {
  _id: string;
  senderType: "user" | "admin";
  senderName: string;
  text: string;
  createdAt: string;
  /** When the team opened it. */
  readAt?: string | null;
  clientId?: string;
};

// Maps to routes/supportRouter.js — real two-way chat with your admin team's
// Support Inbox (admin dashboard's src/pages/SupportInbox.tsx).
export const supportApi = {
  getMyThread: () => apiClient.get<{ success: boolean; messages: SupportMessage[]; resolved?: boolean }>("/support/my-thread"),
  /** A retry with the same `clientId` is stored once. */
  sendMessage: (text: string, clientId: string) =>
    apiClient.post<{ success: boolean; message: SupportMessage }>("/support/my-thread", { text, clientId }),
};
