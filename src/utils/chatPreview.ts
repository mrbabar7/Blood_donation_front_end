import type { TranslationKey } from "../i18n/translations";

// Minimal shape both helpers need (a subset of api/chat.ts's ChatMessage, so a
// raw socket payload can be passed without casting).
type PreviewSource = {
  text?: string;
  image?: unknown;
  location?: unknown;
  deletedForEveryone?: boolean;
};

/**
 * The exact string the backend puts in `lastMessage` for the Chats list
 * (controllers/chatController.js -> getConversations). The list applies an
 * incoming message locally and then reconciles with a refetch; using the very
 * same wording keeps the row from visibly changing text when the refetch lands.
 */
export function serverStylePreview(m: PreviewSource): string {
  if (m.deletedForEveryone) return "🚫 This message was deleted";
  if (m.image) return m.text ? `📷 ${m.text}` : "📷 Photo";
  return m.text || (m.location ? "📍 Shared a location" : "");
}

/** Localized one-line preview for the foreground banner. */
export function bannerPreview(m: PreviewSource, t: (key: TranslationKey) => string): string {
  if (m.deletedForEveryone) return t("chatMessageDeletedPreview");
  if (m.image) return m.text ? `📷 ${m.text}` : `📷 ${t("chatPhotoPreview")}`;
  if (m.text) return m.text;
  if (m.location) return `📍 ${t("chatLocationPreview")}`;
  return t("chatBannerNewMessage");
}
