// Native config for react-native-callkeep (CallKit / ConnectionService), added
// by hand with Expo's own bundled config-plugins primitives (via the
// "expo/config-plugins" subpath, guaranteed to resolve since "expo" is
// already a direct dependency) rather than a third-party
// "@config-plugins/react-native-callkeep" package — at the time this was
// written there wasn't one with a version I could confirm from here, and a
// plugin name/version I can't verify is worse than none at all. Everything
// below is applied directly against Info.plist / AndroidManifest.xml.
//
// IMPORTANT: react-native-callkeep's own README may call for additional
// native steps beyond what's automated here (e.g. a manual
// VoiceConnectionService <service> declaration in AndroidManifest.xml on some
// versions, or Xcode capability toggles for iOS Push Notifications/VoIP
// background mode). Check the currently-installed version's docs before your
// first build — library internals like the exact Android service class path
// do shift between major versions, and getting that one entry wrong fails
// silently at runtime rather than at build time.
const { withInfoPlist, withAndroidManifest } = require("expo/config-plugins");

const withCallKeepIOS = (config) =>
  withInfoPlist(config, (config) => {
    const modes = new Set(config.modResults.UIBackgroundModes || []);
    // "voip" — required for PushKit to wake the app for an incoming call.
    // "audio" — lets the call keep running audio in the background once connected.
    modes.add("voip");
    modes.add("audio");
    config.modResults.UIBackgroundModes = Array.from(modes);
    return config;
  });

const CALLKEEP_ANDROID_PERMISSIONS = [
  "android.permission.BIND_TELECOM_CONNECTION_SERVICE",
  "android.permission.READ_PHONE_STATE",
  "android.permission.FOREGROUND_SERVICE",
  "android.permission.MANAGE_OWN_CALLS",
];

const withCallKeepAndroid = (config) =>
  withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    manifest["uses-permission"] = manifest["uses-permission"] || [];
    const existing = new Set(
      manifest["uses-permission"].map((p) => p.$["android:name"])
    );
    for (const permission of CALLKEEP_ANDROID_PERMISSIONS) {
      if (!existing.has(permission)) {
        manifest["uses-permission"].push({ $: { "android:name": permission } });
      }
    }
    return config;
  });

module.exports = function withCallKeep(config) {
  config = withCallKeepIOS(config);
  config = withCallKeepAndroid(config);
  return config;
};
