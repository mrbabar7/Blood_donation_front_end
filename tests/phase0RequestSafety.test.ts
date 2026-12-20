// Run with: node --experimental-strip-types --test tests/phase0RequestSafety.test.ts (from the repo root)
// Phase 0 (Request Lifecycle): version handshake and update-required handling (D-5),
// plus wiring checks for the contact placeholder and Hide from my list (D-3).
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

const read = (p: string): string => readFileSync(`${process.cwd()}/${p}`, "utf8");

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

test("donor sees a placeholder, not a blank, while seeker contact is withheld", () => {
  const screen = read("app/(tabs)/requests.tsx");
  assert.match(screen, /!phone && \([\s\S]{0,400}lcContactAfterArrangement/);
  const tr = read("src/i18n/translations.ts");
  assert.equal(tr.match(/lcContactAfterArrangement:/g)?.length, 2, "English and Urdu");
  for (const k of ["updateRequiredTitle", "updateRequiredMessage", "updateRequiredMessageVersion", "updateRequiredButton", "updateRequiredLater"])
    assert.equal(tr.match(new RegExp(`\\b${k}:`, "g"))?.length, 2, `${k} in English and Urdu`);
});

test("hiding is labelled 'Hide from my list' and never calls a delete endpoint", () => {
  const tr = read("src/i18n/translations.ts");
  assert.match(tr, /lcDismiss: "Hide from my list"/);
  const seeker = read("src/api/seeker.ts");
  assert.match(seeker, /\/history\/requests\/\$\{requestId\}\/hide/);
  assert.doesNotMatch(seeker, /delete-request|clear-history|delete-rejected/);
});

test("seeker sees a placeholder, not a blank, while the donor's phone is withheld", () => {
  const screen = read("app/donor-profile/[id].tsx");
  assert.match(screen, /donor\.mobileNumber \?[\s\S]{0,800}contactAfterArrangementForSeeker/);
  const tr = read("src/i18n/translations.ts");
  assert.equal(tr.match(/contactAfterArrangementForSeeker:/g)?.length, 2, "English and Urdu");
});
