// What went wrong while signing in, in words that say what to do next. Pure functions
// (tests/signIn.test.mjs); the pages only show the result.
import type { TranslationKey } from "../i18n/translations";

export type NoticeTone = "error" | "offline" | "info";
export type AuthNotice = { tone: NoticeTone; title: TranslationKey; body: TranslationKey };

/** No answer came back: no connection, or the server took too long. */
export const noAnswer = (err: any): boolean => !err?.response && (!!err?.isAxiosError || err?.code === "ERR_NETWORK" || err?.code === "ECONNABORTED");

const OFFLINE: AuthNotice = { tone: "offline", title: "authOfflineTitle", body: "authOfflineBody" };
const TOO_MANY: AuthNotice = { tone: "error", title: "authTooManyTitle", body: "authTooManyBody" };
const SUSPENDED: AuthNotice = { tone: "error", title: "authSuspendedTitle", body: "authSuspendedBody" };
const SERVER: AuthNotice = { tone: "error", title: "authServerTitle", body: "authServerBody" };
const SMS_DOWN: AuthNotice = { tone: "error", title: "authSmsTitle", body: "authSmsBody" };
export const WRONG_DETAILS: AuthNotice = { tone: "error", title: "authWrongTitle", body: "authWrongBody" };
export const USE_GOOGLE: AuthNotice = { tone: "info", title: "authUseGoogleTitle", body: "authUseGoogleBody" };
export const GOOGLE_FAILED: AuthNotice = { tone: "error", title: "authGoogleFailedTitle", body: "authGoogleFailedBody" };

/** Problems any of the sign-in requests can have. */
export function generalNotice(err: any): AuthNotice {
  const { status, data } = err?.response ?? {};
  if (noAnswer(err)) return OFFLINE;
  if (data?.code === "ACCOUNT_SUSPENDED") return SUSPENDED;
  if (status === 429) return TOO_MANY;
  return SERVER;
}

export type FormProblem = { notice: AuthNotice } | { field: "name" | "email" | "password"; text: string };

/** Sign in and create account. */
export function formProblem(err: any): FormProblem {
  const { status, data } = err?.response ?? {};
  if (data?.isGoogleUser) return { notice: USE_GOOGLE };
  if (data?.code === "ACCOUNT_SUSPENDED") return { notice: SUSPENDED };
  // One answer for an unknown address and for a wrong password
  if (status === 403) return { notice: WRONG_DETAILS };
  if (status === 400 && ["name", "email", "password"].includes(data?.field) && data?.message) return { field: data.field, text: data.message };
  return { notice: generalNotice(err) };
}

const WRONG_CODES = ["OTP_INVALID", "OTP_INCORRECT", "OTP_NOT_FOUND", "OTP_EXPIRED", "OTP_ALREADY_USED", "INVALID_PHONE_OR_OTP"];

export type CodeProblem = { code: TranslationKey; spent: boolean } | { notice: AuthNotice };

/** A code that was sent back: `code` belongs under the boxes. A spent code can never work again. */
export function codeProblem(err: any): CodeProblem {
  const code = err?.response?.data?.code;
  if (code === "OTP_ATTEMPTS_EXCEEDED") return { code: "authCodeSpent", spent: true };
  if (WRONG_CODES.includes(code)) return { code: "authCodeWrong", spent: false };
  return { notice: generalNotice(err) };
}

export type SmsProblem = { phone: TranslationKey } | { wait: number } | { notice: AuthNotice };

/** Asking for a code by SMS. `wait` is how long until the next one can be sent. */
export function smsProblem(err: any): SmsProblem {
  const { status, data } = err?.response ?? {};
  if (data?.code === "INVALID_PHONE") return { phone: "authPhoneBad" };
  if (data?.code === "OTP_COOLDOWN") return { wait: Math.max(1, Math.ceil(Number(data.retryAfterSeconds) || 0)) };
  if (status >= 500) return { notice: SMS_DOWN };
  return { notice: generalNotice(err) };
}
