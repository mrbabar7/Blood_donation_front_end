// Run with: node --experimental-strip-types --test tests/phase0RequestSafety.test.mjs (from the repo root)
// Phase 0 (Request Lifecycle): version handshake and update-required handling (D-5),
// plus wiring checks for the contact placeholder and Hide from My List (D-3).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  APP_VERSION_HEADER,
  APP_PLATFORM_HEADER,
  appVersionHeaders,
  updateRequiredInfo,
  safeUpdateUrl,
} from "../src/api/appVersion.ts";

const read = (p) => readFileSync(`${process.cwd()}/${p}`, "utf8");

test("version headers carry the app version and platform (android and ios)", () => {
  assert.deepEqual(appVersionHeaders("1.2.0", "android"), {
    [APP_VERSION_HEADER]: "1.2.0",
    [APP_PLATFORM_HEADER]: "android",
  });
  assert.deepEqual(appVersionHeaders("1.2.0", "ios"), {
    [APP_VERSION_HEADER]: "1.2.0",
    [APP_PLATFORM_HEADER]: "ios",
  });
  assert.deepEqual(appVersionHeaders(undefined, "web"), { [APP_PLATFORM_HEADER]: "web" });
  assert.deepEqual(appVersionHeaders("", ""), {});
});

test("header names match the server's version gate (x-app-version / x-app-platform)", () => {
  assert.equal(APP_VERSION_HEADER.toLowerCase(), "x-app-version");
  assert.equal(APP_PLATFORM_HEADER.toLowerCase(), "x-app-platform");
});

test("426 UPDATE_REQUIRED is recognised; other errors are not", () => {
  const info = updateRequiredInfo({
    response: {
      status: 426,
      data: {
        code: "UPDATE_REQUIRED",
        message: "Please update",
        minVersion: "1.3.0",
        currentVersion: "1.0.0",
        platform: "android",
        updateUrl: "https://play.google.com/store/apps/details?id=x",
      },
    },
  });
  assert.equal(info?.minVersion, "1.3.0");
  assert.equal(info?.platform, "android");
  assert.equal(updateRequiredInfo({ response: { status: 426, data: {} } }), null);
  assert.equal(updateRequiredInfo({ response: { status: 409, data: { code: "UPDATE_REQUIRED" } } }), null);
  assert.equal(updateRequiredInfo(new Error("network")), null);
});

test("only store / https links are opened from the update prompt", () => {
  assert.equal(safeUpdateUrl("https://apps.apple.com/app/id1"), "https://apps.apple.com/app/id1");
  assert.equal(safeUpdateUrl("market://details?id=x"), "market://details?id=x");
  assert.equal(safeUpdateUrl("javascript:alert(1)"), "");
  assert.equal(safeUpdateUrl("http://example.com"), "");
  assert.equal(safeUpdateUrl(undefined), "");
});

test("the API client sends the headers and routes 426 to the update prompt", () => {
  const client = read("src/api/client.ts");
  assert.match(client, /\.\.\.APP_VERSION_HEADERS/);
  assert.match(client, /Constants\.expoConfig\?\.version/);
  assert.match(client, /Platform\.OS/);
  assert.match(client, /updateRequiredHandler\?\.\(updateInfo\)/);
  const layout = read("app/_layout.tsx");
  assert.match(layout, /<UpdateRequiredHost \/>/);
});

test("each side sees why the phone is withheld, not a blank", () => {
  assert.match(read("src/components/LifecycleRequestCard.tsx"), /!card\.contactShared && !finalCard[\s\S]{0,200}lc2PhoneAfterConfirm/);
  const tr = read("src/i18n/translations.ts");
  assert.equal(tr.match(/lc2PhoneAfterConfirm:/g)?.length, 2, "English and Urdu");
  for (const k of ["updateRequiredTitle", "updateRequiredMessage", "updateRequiredMessageVersion", "updateRequiredButton", "updateRequiredLater"])
    assert.equal(tr.match(new RegExp(`\\b${k}:`, "g"))?.length, 2, `${k} in English and Urdu`);
});

test("'Hide from My List' hides a finished request and never deletes one", () => {
  assert.match(read("src/i18n/translations.ts"), /lc2HideFromList: "Hide from My List"/);
  const api = read("src/api/requests.ts");
  assert.match(api, /\/v2\/cards\/\$\{cardId\}\/hide/);
  assert.doesNotMatch(api, /apiClient\.delete/);
  assert.match(read("src/components/LifecycleLiveCard.tsx"), /card\.final && !card\.campaign/);
});
