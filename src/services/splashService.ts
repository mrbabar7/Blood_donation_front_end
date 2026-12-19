// // Native (OS-level) splash lifecycle.
// //
// // The native splash is configured in app.json via the expo-splash-screen
// // plugin (soft mint #E4F6F2 + the app logo), so the launch reads as ONE branded sequence:
// //
// //   native splash  ->  React splash (app/index.tsx)  ->  next screen
// //
// // The native splash is held from the very first line of JS (keepNativeSplash,
// // called at module scope in app/_layout.tsx) and released exactly once, only
// // when branded content is already on screen:
// //   * normal cold start  -> app/index.tsx calls hideNativeSplash() from its
// //                           first onLayout, i.e. the React splash is laid out.
// //   * deep link / notification cold start (index never mounts) ->
// //                           NativeSplashGuard in app/_layout.tsx releases it
// //                           once the first real route is up.
// //   * failsafe           -> keepNativeSplash() also arms a 10s release so the
// //                           app can never get stuck on the splash.
// //
// // Nothing here touches permissions, auth or navigation.
// import * as SplashScreen from "expo-splash-screen";

// let hidden = false;

// export function keepNativeSplash() {
//   SplashScreen.preventAutoHideAsync().catch(() => {});
//   // Failsafe: whatever happens (font/asset stall, unexpected first route) the
//   // user is never left staring at the splash. Normal launches release it long
//   // before this fires.
//   setTimeout(hideNativeSplash, 10000);
//   try {
//     // Short fade (iOS) instead of a hard cut into the React splash.
//     SplashScreen.setOptions?.({ duration: 300, fade: true });
//   } catch {
//     // Cosmetic only - never block startup on it.
//   }
// }

// // Safe to call any number of times (re-mounts, warm resume, logout -> "/").
// export function hideNativeSplash() {
//   if (hidden) return;
//   hidden = true;
//   SplashScreen.hideAsync().catch(() => {});
// }

// Native (OS-level) splash lifecycle.
//
// The native splash is intentionally a plain soft-mint frame (#E4F6F2). Native
// splash screens cannot run the React Native blood-group animation, so this
// frame stays visible until the first React-rendered animation is laid out:
//
//   native solid-color frame -> BloodGroupsSplash -> AnimatedSplash -> next route
//
// keepNativeSplash() is called at module scope in app/_layout.tsx. The index
// route releases it from its first onLayout, after the first React splash view
// has been laid out. NativeSplashGuard handles cold starts opened directly by a
// deep link or notification. A failsafe prevents an indefinite native splash.
//
// This service does not control permissions, authentication or navigation.
import * as SplashScreen from "expo-splash-screen";

let hidden = false;

export function keepNativeSplash() {
  SplashScreen.preventAutoHideAsync().catch(() => {});

  // Failsafe: never leave the app permanently stuck on the native splash.
  setTimeout(hideNativeSplash, 10000);

  try {
    SplashScreen.setOptions?.({ duration: 250, fade: true });
  } catch {
    // Cosmetic only; do not block startup.
  }
}

export function hideNativeSplash() {
  if (hidden) return;
  hidden = true;
  SplashScreen.hideAsync().catch(() => {});
}
