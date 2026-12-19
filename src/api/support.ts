import { apiClient } from "./client";

export type SupportMessage = {
  _id: string;
  senderType: "user" | "admin";
  senderName: string;
  text: string;
  createdAt: string;
};

// Maps to routes/supportRouter.js — real two-way chat with your admin team's
// Support Inbox (admin dashboard's src/pages/SupportInbox.tsx).
export const supportApi = {
  getMyThread: () => apiClient.get<{ success: boolean; messages: SupportMessage[] }>("/support/my-thread"),
  sendMessage: (text: string, subject?: string) =>
    apiClient.post<{ success: boolean; message: SupportMessage }>("/support/my-thread", { text, subject }),
};
