import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { translations, Language, TranslationKey } from "../i18n/translations";
import { setCurrentApiLanguage } from "../api/client";

const LANG_KEY = "blood_donation_language";

const LanguageCtx = createContext<{
  language: Language;
  isRTL: boolean;
  setLanguage: (lang: Language) => Promise<void>;
  t: (key: TranslationKey) => string;
  loadingLanguage: boolean;
}>({
  language: "en",
  isRTL: false,
  setLanguage: async () => {},
  t: (key) => translations.en[key],
  loadingLanguage: true,
});

export const LanguageProvider = ({ children }: { children: React.ReactNode }) => {
  const [language, setLanguageState] = useState<Language>("en");
  const [loadingLanguage, setLoadingLanguage] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem(LANG_KEY)
      .then((stored) => {
        if (stored === "ur" || stored === "en") {
          setLanguageState(stored);
          setCurrentApiLanguage(stored);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingLanguage(false));
  }, []);

  const setLanguage = useCallback(async (lang: Language) => {
    setLanguageState(lang);
    setCurrentApiLanguage(lang);
    await AsyncStorage.setItem(LANG_KEY, lang).catch(() => {}); // changed for now, even if it can't be kept

    // Deliberately NOT calling I18nManager.forceRTL/allowRTL here.
    // That native RN API only takes effect after a full app reload, which is
    // exactly what caused the old bug: after reloading, the screen flipped to
    // a mirrored RTL layout while the text itself was still English (since
    // forceRTL only changes layout direction, never translates anything).
    // Skipping it means: (1) switching language now applies instantly, with
    // no reload needed, because it's just React state driving `t()`, and
    // (2) the layout keeps starting from the left/same side in both
    // languages, as requested — only the text content and its own reading
    // direction (via `isRTL` below, used for textAlign on Urdu strings)
    // change. Individual Urdu-heavy blocks of text still read correctly
    // right-to-left on their own via Unicode bidi + `isRTL`-driven textAlign.
  }, []);

  const t = useCallback((key: TranslationKey) => translations[language][key] ?? translations.en[key], [language]);

  return (
    <LanguageCtx.Provider value={{ language, isRTL: language === "ur", setLanguage, t, loadingLanguage }}>
      {children}
    </LanguageCtx.Provider>
  );
};

export const useLanguage = () => useContext(LanguageCtx);
