// What Account settings accepts, as pure functions (tests/settingsStage2.test.mjs).
import type { TranslationKey } from "../i18n/translations";

export const CODE_LENGTH = 6;
export const emptyCode = (): string[] => Array(CODE_LENGTH).fill("");

/** The boxes after `typed` arrived in box `at`: one digit, or a whole code pasted or filled in by the phone. */
export function codeAfter(digits: string[], at: number, typed: string): string[] {
  const all = typed.replace(/\D/g, "");
  const next = [...digits];
  // A full code always starts at the first box, wherever it was pasted
  const from = all.length >= CODE_LENGTH ? 0 : at;
  if (!all) next[at] = "";
  [...all].forEach((n, i) => {
    if (from + i < CODE_LENGTH) next[from + i] = n;
  });
  return next;
}

export const mobileOf = (typed: string) => typed.replace(/[\s-]/g, "");
export const emailOf = (typed: string) => typed.trim().toLowerCase();

export type ContactKind = "email" | "mobile";

/** Why this address or number can't be sent a code, or null. The server has the last word. */
export function contactProblem(kind: ContactKind, typed: string, current: string): TranslationKey | null {
  if (kind === "email") {
    const email = emailOf(typed);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "accEmailBad";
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
  if (next.length < 6) return { field: "next", text: "accPasswordShort" };
  if (next !== again) return { field: "again", text: "accPasswordMatch" };
  return null;
}
