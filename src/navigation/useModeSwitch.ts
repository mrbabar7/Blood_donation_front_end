import { useCallback, useRef } from "react";
import { useNavigationContainerRef, useRouter, useSegments } from "expo-router";
import { useAlert } from "../context/AlertContext";
import { useLanguage } from "../context/LanguageContext";
import { useRole, WorkspaceMode } from "../context/RoleContext";
import { closeScreensBelow, resetTo } from "./stackReset";
import { signedInStart } from "./workspaceStore";

/**
 * Changes mode from anywhere without signing out. Donor and Seeker share the same tabs, so
 * the screen stays. Moving to or from Other Services closes the other side's screens.
 */
export function useModeSwitch() {
  const router = useRouter();
  const navigation = useNavigationContainerRef();
  const segments = useSegments();
  const { mode, setMode } = useRole();
  const { t } = useLanguage();
  const alert = useAlert();
  const busy = useRef(false);
  const place = String(segments[0] ?? "");

  const switchTo = useCallback(
    async (next: Exclude<WorkspaceMode, null>) => {
      const moves = next === "services" ? place !== "organization" : mode === "services" || place === "organization";
      if (busy.current || (next === mode && !moves)) return;
      busy.current = true;
      try {
        if (next !== mode) await setMode(next);
        if (!moves) return;
        if (next !== "services" && place === "(tabs)") {
          // Already in the tabs (for example from a notification): only drop what is behind.
          closeScreensBelow(navigation);
          router.navigate("/(tabs)/home");
        } else resetTo(router, signedInStart(next));
      } catch {
        alert(t("errorTitle"), t("somethingWentWrongTryAgain"));
      } finally {
        busy.current = false;
      }
    },
    [place, mode, setMode, navigation, router, alert, t],
  );

  return { mode, switchTo };
}
