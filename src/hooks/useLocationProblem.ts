import { useCallback } from "react";
import { useAlert } from "../context/AlertContext";
import { useLanguage } from "../context/LanguageContext";
import { settingsFor } from "../location/device";
import type { LocateProblem } from "../location/form";
import { PROBLEM_TEXT, problemBody } from "../location/problems";

/** Says why a position couldn't be used, with the way to the setting that fixes it. */
export function useLocationProblem() {
  const alert = useAlert();
  const { t } = useLanguage();
  return useCallback(
    (problem: LocateProblem) => {
      const open = settingsFor(problem);
      alert(t(PROBLEM_TEXT[problem]), t(problemBody(problem)), open ? [{ text: t("cancel"), style: "cancel" }, { text: t("locOpenSettings"), onPress: open }] : undefined);
    },
    [alert, t],
  );
}
