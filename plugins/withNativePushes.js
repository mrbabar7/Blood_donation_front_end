const { withAndroidManifest } = require("expo/config-plugins");

// Firebase's React Native library has a receiver that starts the app's JavaScript for every push.
// Chat and call pushes are handled natively (modules/incoming-calls), and starting JavaScript at the
// same moment only slows them down on a closed app. Taps on ordinary notifications don't need it.
const RECEIVER = "io.invertase.firebase.messaging.ReactNativeFirebaseMessagingReceiver";

module.exports = (config) =>
  withAndroidManifest(config, (c) => {
    const { manifest } = c.modResults;
    manifest.$["xmlns:tools"] = "http://schemas.android.com/tools";
    const application = manifest.application[0];
    application.receiver = (application.receiver ?? []).filter((r) => r.$["android:name"] !== RECEIVER);
    application.receiver.push({ $: { "android:name": RECEIVER, "tools:node": "remove" } });
    return c;
  });
