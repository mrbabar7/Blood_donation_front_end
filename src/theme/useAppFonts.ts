import { useEffect, useState } from "react";
import { useFonts } from "expo-font";
import { fontAssets } from "./fonts";

// Loads the app fonts (Plus Jakarta Sans 400-700 + Sora 400-700) and
// reports when it is safe to render the first frame.
//
// It returns true when ANY of these happens, so the app can never be blocked
// on fonts:
//   1. every font loaded                         (normal path)
//   2. useFonts reported an error                (asset missing / decode fail)
//   3. `timeoutMs` elapsed with no result        (a load that hangs instead of
//                                                 failing — the old code
//                                                 returned null forever here)
//
// The native splash is held from the first line of JS (splashService) and is
// released by app/index.tsx once the first branded frame is laid out, so while
// this hook is still pending the user keeps seeing the splash, not a blank
// screen. In cases 2/3 text renders in the platform's default font (RN falls
// back to the system typeface for an unknown `fontFamily`), i.e. a graceful
// degrade rather than a crash.
export const FONT_LOAD_TIMEOUT_MS = 4000;

export function useAppFonts(timeoutMs: number = FONT_LOAD_TIMEOUT_MS): boolean {
  const [loaded, error] = useFonts(fontAssets);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (loaded || error) return;
    const id = setTimeout(() => setTimedOut(true), timeoutMs);
    return () => clearTimeout(id);
  }, [loaded, error, timeoutMs]);

  useEffect(() => {
    if (error) console.warn("[fonts] failed to load, using system fallback:", error);
  }, [error]);

  useEffect(() => {
    if (timedOut && !loaded) console.warn("[fonts] load timed out, using system fallback");
  }, [timedOut, loaded]);

  return loaded || !!error || timedOut;
}
