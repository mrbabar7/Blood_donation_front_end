// The splash of the phone itself: the logo on a plain background (app.json). It is held from the
// first line of JS in app/_layout.tsx, and released once, when there is something to show under it:
//   * a normal start: AnimatedSplash, once its own logo is drawn in the same place
//   * a start from a link or a notification: NativeSplashGuard, once that screen is up
import * as SplashScreen from "expo-splash-screen";

let hidden = false;

export function keepNativeSplash() {
  SplashScreen.preventAutoHideAsync().catch(() => {});

  // Whatever happens, nobody is left looking at it
  setTimeout(hideNativeSplash, 10000);

  try {
    SplashScreen.setOptions?.({ duration: 250, fade: true });
  } catch {
    // Only the fade is lost
  }
}

export function hideNativeSplash() {
  if (hidden) return;
  hidden = true;
  SplashScreen.hideAsync().catch(() => {});
}
