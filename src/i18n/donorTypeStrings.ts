import { useCallback } from "react";
import { useLanguage } from "../context/LanguageContext";

// Strings for the donor-type question (registration / edit profile / profile).
// Terminology rule: never "Paid" - VOLUNTARY (fi sabilillah) / COMPENSATION (fixed travel-cost range).
const S = {
  donorTypeQuestion: { ur: "آپ کس طرح ڈونیٹ کرنا چاہتے ہیں؟", en: "How would you like to donate?" },
  donorTypeVoluntary: { ur: "فی سبیل اللہ", en: "Voluntary" },
  donorTypeVoluntaryHint: { ur: "اللہ کی رضا کے لیے، مفت", en: "For the sake of Allah, free" },
  donorTypeCompensation: { ur: "مجھے سفری اخراجات درکار ہیں", en: "I need travel expenses" },
  expectedCompensation: { ur: "متوقع معاوضہ / سفری خرچ", en: "Expected compensation / travel cost" },
  optional: { ur: "اختیاری", en: "optional" },
  termsNotice: {
    ur: "یہ پلیٹ فارم خون کی خرید و فروخت کی اجازت نہیں دیتا۔ معاوضہ صرف سفری اخراجات کے لیے ہے۔",
    en: "This platform does not allow buying or selling blood. Compensation is only for travel.",
  },
} as const;

export type DonorTypeKey = keyof typeof S;

export const donorTypeText = (lang: "en" | "ur", key: DonorTypeKey): string => (S[key] ? S[key][lang] : String(key));

export function useDonorTypeText() {
  const { language } = useLanguage();
  return useCallback((key: DonorTypeKey) => donorTypeText(language === "ur" ? "ur" : "en", key), [language]);
}
