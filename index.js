// Custom app entry (NEW FILE).
//
// Why this exists: when the app is fully closed and a call push arrives, Android starts the
// app's JavaScript in the background WITHOUT rendering any UI. With Expo Router, app/_layout.tsx
// is only loaded when the UI renders, so the push handlers were never registered in that case
// and no incoming-call notification was shown.
//
// The handlers are registered here first, then the normal Expo Router entry is loaded.
// Order matters: do not change it to ES `import` (imports are hoisted and would run first).
require("./src/services/pushHandlers").registerPushHandlers();
require("expo-router/entry");
