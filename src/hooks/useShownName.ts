import { useCallback } from "react";
import { useLanguage } from "../context/LanguageContext";
import { shownName } from "../utils/deletedAccount";

/** Names from the server as this person reads them: "Deleted account" in the app's language. */
export function useShownName(): (name?: string | null) => string {
  const { t } = useLanguage();
  return useCallback((name) => shownName(name ?? "", t("deletedAccount")), [t]);
}
