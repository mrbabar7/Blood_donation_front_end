// The phone notification of one conversation, from a "chat_v2" push. The push carries the
// whole picture (last lines and unread count), so showing one is always a replacement.
// Pure, so it is tested in Node.
import type { ChatT } from "../i18n/chatTranslations";

export const CHAT_CHANNEL = "chat_messages_v1";
export const CHAT_GROUP = "chats";
export const CHAT_SUMMARY_ID = "chat_summary";
export const CHAT_KEY = /^[rso]_[a-f0-9]{24}$/;
export const notificationIdFor = (key: string) => `chat_${key}`;

export type ChatPush = {
  key: string;
  name: string;
  photo: string | null;
  lines: { kind: string; text: string; at: number }[];
  unread: number;
  /** When the newest message was sent: an older push never replaces a newer one. */
  at: number;
  alert: boolean;
  lang: "en" | "ur";
};

export function parseChatPush(data: Record<string, any> | null | undefined): ChatPush | null {
  if (data?.type !== "chat_v2" || !CHAT_KEY.test(String(data.key))) return null;
  let raw: any;
  try {
    raw = JSON.parse(String(data.lines || "[]"));
  } catch {
    return null;
  }
  if (!Array.isArray(raw) || !raw.length) return null;
  const lines = raw.map((l) => ({ kind: String(l?.k ?? "hidden"), text: String(l?.t ?? ""), at: Number(l?.at) || 0 }));
  return {
    key: String(data.key),
    name: String(data.name || ""),
    photo: /^https:\/\//.test(String(data.photo || "")) ? String(data.photo) : null,
    lines,
    unread: Math.max(1, Number(data.unread) || 1),
    at: Number(data.at) || lines[lines.length - 1].at,
    alert: data.alert !== "0",
    lang: data.lang === "ur" ? "ur" : "en",
  };
}

export function lineText(l: { kind: string; text: string }, t: ChatT): string {
  if (l.kind === "text") return l.text;
  if (l.kind === "image") return `📷 ${l.text || t("chatPhoto")}`;
  if (l.kind === "location") return `📍 ${t("chatLocation")}`;
  if (l.kind === "service") return t("chatNotifService", { title: l.text });
  return t("chatNotifHidden");
}

/** The Notifee notification: one per conversation, drawn as a conversation. */
export function buildChatNotification(p: ChatPush, t: ChatT) {
  const name = p.name || t("chatNotifHidden");
  const person = { name, id: p.key, ...(p.photo ? { icon: p.photo } : {}) };
  return {
    id: notificationIdFor(p.key),
    title: name,
    body: lineText(p.lines[p.lines.length - 1], t),
    ...(p.unread > 1 ? { subtitle: t("chatNotifCount", { n: p.unread }) } : {}),
    data: { type: "chat_v2", key: p.key, at: String(p.at), unread: String(p.unread) },
    android: {
      channelId: CHAT_CHANNEL,
      smallIcon: "notification_icon",
      color: "#0A7A66",
      ...(p.photo ? { largeIcon: p.photo, circularLargeIcon: true } : {}),
      style: { type: 3 /* MESSAGING */, person: { name: t("chatYou") }, messages: p.lines.map((l) => ({ text: lineText(l, t), timestamp: l.at, person })) },
      groupId: CHAT_GROUP,
      // Only the conversation makes a sound, never the summary
      groupAlertBehavior: 2,
      onlyAlertOnce: !p.alert,
      category: "msg",
      visibility: 0 /* PRIVATE: the lock screen hides the text when the phone is set to */,
      timestamp: p.at,
      showTimestamp: true,
      autoCancel: true,
      pressAction: { id: "default", launchActivity: "default" },
    },
  };
}

/** The line that holds several conversations together. Null: none is left. */
export function buildChatSummary(shown: { unread: number }[], t: ChatT) {
  if (!shown.length) return null;
  const text = shown.length === 1 ? t("chatNotifCount", { n: shown[0].unread }) : t("chatNotifSummary", { n: shown.reduce((n, s) => n + s.unread, 0), c: shown.length });
  return {
    id: CHAT_SUMMARY_ID,
    title: t("chatChannel"),
    body: text,
    data: { type: "chat_summary" },
    android: {
      channelId: CHAT_CHANNEL,
      smallIcon: "notification_icon",
      color: "#0A7A66",
      groupId: CHAT_GROUP,
      groupSummary: true,
      groupAlertBehavior: 2,
      style: { type: 2 /* INBOX */, lines: [text] },
      autoCancel: true,
      pressAction: { id: "default", launchActivity: "default" },
    },
  };
}

export type ShownChat = { key: string; at: number; unread: number };
/** The chat notifications among everything Notifee shows. */
export const shownChats = (displayed: any[]): ShownChat[] =>
  (displayed ?? [])
    .map((d) => d?.notification?.data)
    .filter((d) => d?.type === "chat_v2" && CHAT_KEY.test(String(d.key)))
    .map((d) => ({ key: String(d.key), at: Number(d.at) || 0, unread: Number(d.unread) || 1 }));
