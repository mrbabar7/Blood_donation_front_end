// What Account settings accepts, as pure functions (tests/settingsStage2.test.mjs).
import type { TranslationKey } from "../i18n/translations";

export const CODE_LENGTH = 6;

/** 0 to 9, also when they were typed with an Urdu keyboard. */
const digitsOf = (typed: string) =>
  typed.replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) & 15)).replace(/\D/g, "");

/** The code after the text in its field became `typed`: a digit more or less, or a whole code pasted. */
export function codeFrom(before: string, typed: string): string {
  const all = digitsOf(typed);
  // A whole code pasted behind digits that were already there replaces them
  const added = all.startsWith(before) ? all.slice(before.length) : all;
  return (added.length >= CODE_LENGTH ? added : all).slice(0, CODE_LENGTH);
}

// The same rules as the server (utils/accountRules.js there)
const NAME = { min: 2, max: 60 };
const PASSWORD = { min: 8, max: 128 };
export const nameOf = (typed: string) => typed.trim().replace(/\s+/g, " ");

export function nameProblem(typed: string): TranslationKey | null {
  const length = [...nameOf(typed)].length;
  if (length < NAME.min) return "authNameShort";
  return length > NAME.max ? "authNameLong" : null;
}

/** For a new password only. Signing in accepts any, because older ones may be shorter. */
export function newPasswordProblem(typed: string): TranslationKey | null {
  const length = [...typed].length;
  if (length < PASSWORD.min) return "authPasswordShort";
  return length > PASSWORD.max ? "authPasswordLong" : null;
}

export const emailIsWhole = (typed: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailOf(typed));

/** A Pakistani mobile number as +923001234567, however it was typed, or null. */
export function pakistaniMobile(typed: string): string | null {
  const number = digitsOf(typed).replace(/^(0092|92|0)(?=3)/, "");
  return /^3\d{9}$/.test(number) ? `+92${number}` : null;
}

export const mobileOf = (typed: string) => typed.replace(/[\s-]/g, "");
export const emailOf = (typed: string) => typed.trim().toLowerCase();

export type ContactKind = "email" | "mobile";

/** Why this address or number can't be sent a code, or null. The server has the last word. */
export function contactProblem(kind: ContactKind, typed: string, current: string): TranslationKey | null {
  if (kind === "email") {
    const email = emailOf(typed);
    if (!emailIsWhole(email)) return "accEmailBad";
    return email === emailOf(current) ? "accSameEmail" : null;
  }
  const mobile = mobileOf(typed);
  if (!/^\+?[1-9]\d{7,14}$/.test(mobile)) return "accMobileBad";
  return mobile === mobileOf(current) ? "accSameMobile" : null;
}

export type PasswordFields = { current: string; next: string; again: string };
export type PasswordProblem = { field: keyof PasswordFields; text: TranslationKey };

export function passwordProblem({ current, next, again }: PasswordFields): PasswordProblem | null {
  if (!current) return { field: "current", text: "accPasswordCurrent" };
  const short = newPasswordProblem(next);
  if (short) return { field: "next", text: short };
  if (next !== again) return { field: "again", text: "accPasswordMatch" };
  return null;
}
