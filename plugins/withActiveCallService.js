// Android build configuration for professional calling (see src/services/callForegroundService.ts
// and src/services/callPush.ts). It does three things:
//
//  1. Permissions: FOREGROUND_SERVICE + FOREGROUND_SERVICE_MICROPHONE (keeps a live call alive when
//     the user leaves the app), VIBRATE (ring vibration), BLUETOOTH_CONNECT (headset audio routing on
//     Android 12+).
//  2. Notifee's ForegroundService declared with foregroundServiceType="microphone".
//  3. MainActivity showWhenLocked + turnScreenOn: lets the full-screen incoming-call alert light the
//     screen and appear OVER the lock screen, like a phone call. (Privacy note: this applies to the
//     app's single activity. It only takes effect when Android launches the app from a full-screen
//     call alert; the phone still needs unlocking for anything else.)
const { withAndroidManifest } = require("expo/config-plugins");

const PERMISSIONS = [
  "android.permission.FOREGROUND_SERVICE",
  "android.permission.FOREGROUND_SERVICE_MICROPHONE",
  "android.permission.VIBRATE",
  "android.permission.BLUETOOTH_CONNECT",
];

module.exports = function withActiveCallService(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    manifest.$ = manifest.$ || {};
    manifest.$["xmlns:tools"] = manifest.$["xmlns:tools"] || "http://schemas.android.com/tools";

    manifest["uses-permission"] = manifest["uses-permission"] || [];
    const have = new Set(manifest["uses-permission"].map((p) => p.$["android:name"]));
    for (const p of PERMISSIONS) {
      if (!have.has(p)) manifest["uses-permission"].push({ $: { "android:name": p } });
    }

    const app = manifest.application[0];

    app.service = app.service || [];
    const NAME = "app.notifee.core.ForegroundService";
    app.service = app.service.filter((s) => s.$["android:name"] !== NAME);
    app.service.push({
      $: {
        "android:name": NAME,
        "android:exported": "false",
        "android:foregroundServiceType": "microphone",
        "tools:replace": "android:foregroundServiceType",
      },
    });

    const main = (app.activity || []).find((a) => a.$["android:name"] === ".MainActivity");
    if (main) {
      main.$["android:showWhenLocked"] = "true";
      main.$["android:turnScreenOn"] = "true";
    }
    return config;
  });
};
