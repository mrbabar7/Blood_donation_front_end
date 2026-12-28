// Logging out tells the server which push tokens this phone registered, once.
// Run: node --experimental-strip-types --import ./tests/mocks/verify/logoutPush.mjs --test tests/logoutPush.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { authApi } from "../src/api/auth.ts";

test("logout sends the tokens of this phone and then forgets them", async () => {
  const sent = globalThis.__posts;
  await authApi.savePushToken("fcm-1", 2);
  await authApi.saveExpoPushToken("expo-1");
  await authApi.saveVoipToken("voip-1");
  await authApi.logOut();
  assert.deepEqual(sent.at(-1), ["/auth/logout", { refreshToken: "refresh-1", pushToken: "fcm-1", expoPushToken: "expo-1", voipToken: "voip-1" }]);
  await authApi.logOut();
  assert.deepEqual(sent.at(-1), ["/auth/logout", { refreshToken: "refresh-1" }]);
});
