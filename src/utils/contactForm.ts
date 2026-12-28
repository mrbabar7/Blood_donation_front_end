// The Contact us form: what must be filled in, and which contact details may be shown.
import type { TranslationKey } from "../i18n/translations";

export const CONTACT_TOPICS: { key: string; label: TranslationKey }[] = [
  { key: "request", label: "topicMyRequest" },
  { key: "account", label: "topicAccount" },
  { key: "report", label: "topicReportUser" },
  { key: "partnership", label: "topicPartnership" },
  { key: "other", label: "topicOther" },
];

export type ContactForm = { name: string; email: string; message: string };
export type ContactProblems = Partial<Record<keyof ContactForm, TranslationKey>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function contactProblems(form: ContactForm): ContactProblems {
  const out: ContactProblems = {};
  if (!form.name.trim()) out.name = "ctNameMissing";
  if (!EMAIL.test(form.email.trim())) out.email = "accEmailBad";
  if (!form.message.trim()) out.message = "ctMessageMissing";
  return out;
}

export type ContactDetails = { email: string; hours: string; chat: boolean };

/**
 * The contact details saved in Admin (App control). One that is empty stays "" and is not
 * shown: the app has no address or hours of its own to fall back on.
 */
export function contactDetails(config?: { supportEmail?: string; supportHours?: string; supportChatEnabled?: boolean } | null): ContactDetails {
  const email = String(config?.supportEmail ?? "").trim();
  return { email: EMAIL.test(email) ? email : "", hours: String(config?.supportHours ?? "").trim(), chat: !!config && config.supportChatEnabled !== false };
}
