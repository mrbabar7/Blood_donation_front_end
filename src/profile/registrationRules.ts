import type { TranslationKey } from "../i18n/translations";

export type DonorAnswers = { fullName: string; age: string; gender: string; bloodType: string; mobileNumber: string };

/** What the server stores. The page shows each in the person's language. */
export const GENDERS = ["Male", "Female", "Other"];

/** The first answer that is missing or not allowed, as the message to show; null when all are fine. */
export function missingField(a: DonorAnswers): { title: TranslationKey; body: TranslationKey } | null {
  const age = Number(a.age);
  if (!a.fullName.trim()) return { title: "missingNameTitle", body: "fillFullName" };
  if (!a.age || Number.isNaN(age) || age < 18 || age > 65) return { title: "checkYourAgeTitle", body: "validAge18to65" };
  if (!a.gender) return { title: "missingGenderTitle", body: "selectYourGender" };
  if (!a.bloodType) return { title: "missingBloodGroupTitle", body: "selectYourBloodGroup" };
  if (!a.mobileNumber.replace(/^\+92/, "").trim()) return { title: "missingPhoneTitle", body: "enterMobileNumber" };
  return null;
}

/** Typed digits become a Pakistani number; another country's code is kept as typed. */
const foreign = (n: string) => n.startsWith("+") && !n.startsWith("+92");
export const phonePrefix = (saved: string) => (foreign(saved) ? undefined : "+92");
export const phoneTyped = (saved: string) => saved.replace(/^\+92\s?/, "");
export const phoneFrom = (typed: string) => (foreign(typed) ? typed : `+92 ${typed.replace(/^\+92\s?/, "")}`);
