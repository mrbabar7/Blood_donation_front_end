import { useCallback, useRef } from "react";
import { useNavigationContainerRef, useRouter, useSegments } from "expo-router";
import { useLanguage } from "../context/LanguageContext";
import { useRole, WorkspaceMode } from "../context/RoleContext";
import { useToast } from "../context/ToastContext";
import { modeFailedToast, modeToast } from "./modeToast";
import { closeScreensBelow, resetTo } from "./stackReset";
import { signedInStart } from "./workspaceStore";

type Mode = Exclude<WorkspaceMode, null>;

/**
 * Changes mode from anywhere without signing out. Between Donor and Seeker the screen stays.
 * Moving to or from Other Services opens its home and closes the other side's screens.
 * The person is told once the new mode is saved, or that it isn't, with a way to try again.
 */
export function useModeSwitch() {
  const router = useRouter();
  const navigation = useNavigationContainerRef();
  const segments = useSegments();
  const { mode, setMode } = useRole();
  const { t } = useLanguage();
  const showToast = useToast();
  const busy = useRef(false);
  const place = String(segments[0] ?? "");

  const switchTo = useCallback(
    async (next: Mode) => {
      const moves = next === "services" ? mode !== "services" || place !== "(tabs)" : mode === "services" || place === "organization";
      if (busy.current || (next === mode && !moves)) return;
      busy.current = true;
      try {
        if (next !== mode) {
          try {
            await setMode(next);
          } catch {
            showToast(modeFailedToast(t, mode, () => void again.current(next)));
            return;
          }
          showToast(modeToast(t, next));
        }
        if (!moves) return;
        if (place === "(tabs)") {
          // Already in the tabs (for example from a notification): only drop what is behind.
          closeScreensBelow(navigation);
          router.navigate(signedInStart(next) as any);
        } else resetTo(router, signedInStart(next));
      } finally {
        busy.current = false;
      }
    },
    [place, mode, setMode, navigation, router, showToast, t],
  );
  const again = useRef(switchTo);
  again.current = switchTo;

  return { mode, switchTo };
}
