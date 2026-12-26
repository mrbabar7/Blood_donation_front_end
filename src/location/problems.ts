import type { TranslationKey } from "../i18n/translations";
import type { LocateProblem } from "./form";

/** What each problem is called; the same key with "Body" says what to do about it. */
export const PROBLEM_TEXT: Record<LocateProblem, TranslationKey> = {
  permission_denied: "locProblemDenied",
  permission_blocked: "locProblemBlocked",
  services_off: "locProblemOff",
  no_position: "locProblemPosition",
  address_failed: "locProblemAddress",
  outside: "locProblemOutside",
  not_covered: "locProblemProvince",
  no_city: "locProblemCity",
};
export const problemBody = (p: LocateProblem) => `${PROBLEM_TEXT[p]}Body` as TranslationKey;
