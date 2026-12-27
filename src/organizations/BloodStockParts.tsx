import { useOrgText, type OrgTextKey } from "../i18n/organizationTranslations";

/** `t` for keys built from server values, and the directions of the current language. */
export function useStockText() {
  const { t, isRTL } = useOrgText();
  return {
    t: (key: string, vars?: Record<string, string | number>) => t(key as OrgTextKey, vars),
    isRTL,
    align: (isRTL ? "right" : "left") as "left" | "right",
    row: (isRTL ? "row-reverse" : "row") as "row" | "row-reverse",
    start: (isRTL ? "flex-end" : "flex-start") as "flex-start" | "flex-end",
  };
}
