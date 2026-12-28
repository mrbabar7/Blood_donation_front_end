// The splash and what follows it.
// Run: node --experimental-strip-types --import ./tests/mocks/chat/register.mjs --test tests/startup.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { firstScreen } from "../src/navigation/firstScreen.ts";
import { within } from "../src/utils/within.ts";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const ready = { onboarded: true, permissionsDone: true, fromCall: false, signedIn: true, mode: "seeker" };

test("the first screen: introduction, permissions, then Home of the mode in use", () => {
  assert.equal(firstScreen({ ...ready, onboarded: false }), "/onboarding");
  assert.equal(firstScreen({ ...ready, permissionsDone: false }), "/permissions");
  assert.equal(firstScreen({ ...ready, permissionsDone: false, fromCall: true }), "/(tabs)/home");
  assert.equal(firstScreen({ ...ready, signedIn: false }), "/guest-home");
  assert.equal(firstScreen(ready), "/(tabs)/home");
  assert.equal(firstScreen({ ...ready, mode: "services" }), "/(tabs)/services");
  assert.equal(firstScreen({ ...ready, mode: null }), "/role-select");
  // A saved session the server could not confirm opens nothing of the account, also for a call
  assert.equal(firstScreen({ ...ready, signedIn: false, unconfirmed: true }), "/offline");
  assert.equal(firstScreen({ ...ready, signedIn: false, unconfirmed: true, permissionsDone: false, fromCall: true }), "/offline");
});

test("nothing that is slow or fails keeps the splash up", async () => {
  assert.equal(await within(20, new Promise(() => {}), "offline"), "offline");
  assert.equal(await within(1000, Promise.resolve("valid"), "offline"), "valid");
  await assert.rejects(within(1000, Promise.reject(new Error("no")), "offline"), /no/);
  const splash = read("src/components/AnimatedSplash.tsx");
  assert.match(splash, /setTimeout\(show, \d+\)/); // a logo that can't be drawn
  assert.match(splash, /setTimeout\(onComplete, SHOWN_MS\)/); // not tied to an animation ending
  assert.match(read("src/services/splashService.ts"), /setTimeout\(hideNativeSplash, 10000\)/);
});

test("the splash credits Web Ventures and continues the phone's own splash", () => {
  assert.match(read("src/constants/brand.ts"), /"Powered by Web Ventures"/);
  const plugin = JSON.parse(read("app.json")).expo.plugins.find((p) => p[0] === "expo-splash-screen")[1];
  const splash = read("src/components/AnimatedSplash.tsx");
  assert.ok(splash.includes(`LIGHT = { bg: "${plugin.backgroundColor}"`));
  assert.ok(splash.includes(`DARK = { bg: "${plugin.dark.backgroundColor}"`));
});

test("only our server's own refusal ends a session, not a firewall or a Wi-Fi sign-in page", () => {
  const renew = read("src/api/client.ts").split("async function performRefresh")[1].split("export function refreshSessionNow")[0];
  assert.match(renew, /const ours = err\?\.response\?\.data\?\.success === false;\s*if \(ours && /);
});
