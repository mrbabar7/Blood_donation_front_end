const { withAndroidManifest } = require("expo/config-plugins");

const withFirebaseNotificationColor = (config) => {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;

    // Add Android tools namespace
    manifest.$["xmlns:tools"] = "http://schemas.android.com/tools";

    const application = manifest.application?.[0];

    if (!application) {
      throw new Error("Android application element not found");
    }

    const metaData = application["meta-data"] || [];

    const notificationColorMetaData = metaData.find(
      (item) =>
        item.$?.["android:name"] ===
        "com.google.firebase.messaging.default_notification_color",
    );

    if (notificationColorMetaData) {
      notificationColorMetaData.$["tools:replace"] = "android:resource";
    } else {
      metaData.push({
        $: {
          "android:name":
            "com.google.firebase.messaging.default_notification_color",
          "android:resource": "@color/notification_icon_color",
          "tools:replace": "android:resource",
        },
      });

      application["meta-data"] = metaData;
    }

    return config;
  });
};

module.exports = withFirebaseNotificationColor;
