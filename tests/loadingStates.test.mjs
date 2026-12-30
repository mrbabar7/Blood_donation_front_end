// Pages keep their header and shape while they load, and a failed load says so.
// Run: node --experimental-strip-types --test tests/loadingStates.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("a page that is known never loads as a blank screen with a spinner", () => {
  for (const f of [
    "app/account-settings.tsx", "app/blocked-users.tsx", "app/edit-profile.tsx", "app/notification-preferences.tsx", "app/privacy-data.tsx",
    "app/lifecycle/campaign/[requestId].tsx", "app/lifecycle/appointment/[requestId].tsx", "app/lifecycle/card/[cardId].tsx", "app/lifecycle/edit/[cardId].tsx",
    "src/components/LifecycleRequestsView.tsx",
  ]) assert.doesNotMatch(read(f), /ScreenLoader/, f);
  for (const f of ["campaign", "appointment"]) assert.match(read(`app/lifecycle/${f}/[requestId].tsx`), /if \(loading\)\s+return \([\s\S]{0,160}<AuthHeader[\s\S]{0,120}<RequestPageSkeleton \/>/, f);
});

test("placeholders are visible on white, still when asked, and one \"Loading\" to a screen reader", () => {
  const skeleton = read("src/components/Skeleton.tsx");
  assert.match(skeleton, /backgroundColor: d\.track/);
  assert.match(skeleton, /if \(still\) return opacity\.setValue\(1\)/);
  assert.match(skeleton, /accessible accessibilityLabel=\{t\("loading"\)\} accessibilityState=\{\{ busy: true \}\}/);
});

test("the list of requests keeps its tabs while it loads and never shows or extends the other tab's requests", () => {
  const list = read("src/components/LifecycleRequestsView.tsx");
  assert.match(list, /data=\{loading \? \[\] : items\}/);
  assert.match(list, /setItems\(\[\]\);[^\n]*\n\s+setLoading\(true\);\n\s+reload\(\{ tab: next, chip: null \}\)/);
  assert.match(list, /if \(loading \|\| !items\.length \|\| !page\?\.nextCursor \|\| loadingMore\.current\) return;/);
});

test("a switch whose value is not known yet is not drawn as on or off", () => {
  assert.match(read("src/components/SettingsKit.tsx"), /\{value === undefined \? \(\s+<SkeletonGroup>/);
  assert.match(read("app/notification-preferences.tsx"), /value=\{prefs && prefs\[key\] !== false\}/);
});

test("a request that could not be loaded for editing is not called closed", () => {
  const edit = read("app/lifecycle/edit/[cardId].tsx");
  assert.match(edit, /setFailed\(status !== 403 && status !== 404\)/);
  assert.ok(edit.indexOf(") : failed ? (") > 0 && edit.indexOf(") : failed ? (") < edit.indexOf("lc2EditClosed"));
});
