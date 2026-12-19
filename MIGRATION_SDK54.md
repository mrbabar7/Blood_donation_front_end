# Expo SDK 51 → 54 upgrade — finishing steps

I've updated `package.json` and `app.json` to target SDK 54, but I can't reach npm from
here, so exact patch versions need to be confirmed by Expo's own tooling on your machine.
Run these in order:

## 1. Prerequisites
- Node **>= 20.19.4** (you need this exact minimum — SDK 54 raised it).
- Delete `node_modules` and lockfile before reinstalling to avoid stale resolutions:
  ```bash
  rm -rf node_modules package-lock.json
  ```

## 2. Install and auto-align versions
```bash
npm install
npx expo install --fix
```
`expo install --fix` rewrites every `expo-*` and most `react-native-*` package to the
exact version SDK 54 expects — trust it over the numbers I typed in package.json.

## 3. Check what `--fix` can't cover
`react-native-webrtc` and `@config-plugins/react-native-webrtc` are out-of-tree (not in
Expo's managed registry), so they won't get auto-corrected. Run:
```bash
npx expo-doctor
```
It cross-checks your deps against React Native Directory and will flag if either package
needs a manual bump for RN 0.81 compatibility.

## 4. Rebuild native projects
Since you use `react-native-webrtc` (custom native code), **Expo Go cannot run this app**
— it never could, even before this upgrade, once calling is exercised. You need a dev
client:
```bash
npx expo prebuild --clean
npx expo run:android   # or run:ios
```
Use this dev client build for all testing going forward, not Expo Go. Expo Go still works
for `expo start` if you specifically need to test a screen that never touches the camera/
mic/webrtc code paths, but don't rely on it as your main loop.

## 5. Architecture decision made here
I set `"newArchEnabled": false` in `app.json` — staying on the **Legacy Architecture** for
this upgrade. Reasoning:
- `react-native-reanimated` v4 (the SDK 54 default) requires New Architecture; v3.x
  (what I kept you on) still works fine on Legacy Arch and is officially supported through
  SDK 54.
- `react-native-webrtc`'s New Architecture support has open, unresolved compatibility
  issues as of 2026 — risky to combine with an SDK bump.
- Expo's own upgrade guidance: don't change SDK version and Architecture in the same step,
  so you can isolate which change caused an issue.

SDK 54 is the **last** SDK to support Legacy Architecture — SDK 55+ requires New Arch with
no opt-out. So this buys time, not a permanent skip. New Architecture migration should be
its own separate, later task, done in isolation.

## 6. Smoke test after rebuilding
Things most likely to break in this jump (RN 0.74→0.81, expo-router v3→v6):
- `expo-router` v6 changed some APIs — check any dynamic route params usage and Stack/Tabs
  layout options still compile under TypeScript.
- Android edge-to-edge is now always-on (can't be disabled) — check screens with custom
  status bar / bottom nav coloring for clipped content.
- `expo-secure-store`, `expo-location` had breaking API surface changes across this many
  majors — grep for their usage and check against SDK 54 docs if TypeScript complains.
