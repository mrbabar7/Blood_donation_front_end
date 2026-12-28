// One header and one tab bar for Donor, Seeker and Other Services.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { activeTab, TABS, tabRoute } from "../src/navigation/tabs.ts";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the same five tabs in every mode; only the Home behind the first one differs", () => {
  assert.deepEqual(TABS.map((x) => x.id), ["home", "requests", "chats", "calls", "profile"]);
  for (const mode of ["seeker", "donor", null]) assert.deepEqual(TABS.map((x) => tabRoute(x.id, mode)), ["home", "requests", "chats", "calls", "profile"]);
  assert.deepEqual(TABS.map((x) => tabRoute(x.id, "services")), ["services", "requests", "chats", "calls", "profile"]);
  for (const route of new Set(TABS.flatMap((x) => [tabRoute(x.id, "seeker"), tabRoute(x.id, "services")]))) assert.ok(existsSync(new URL(`../app/(tabs)/${route}.tsx`, import.meta.url)), route);
});

test("both Homes light up the Home tab; Notifications lights up none", () => {
  assert.equal(activeTab("home"), "home");
  assert.equal(activeTab("services"), "home");
  assert.equal(activeTab("calls"), "calls");
  assert.equal(activeTab("alerts"), null);
  assert.equal(activeTab(undefined), null);
});

test("the tabs are translated", () => {
  const [en, ur] = read("src/i18n/translations.ts").split(/\n  ur: \{/);
  for (const { label } of TABS) {
    const word = (part) => part.match(new RegExp(`\\n    ${label}: "([^"]+)"`))?.[1];
    assert.ok(word(en), label);
    assert.match(word(ur) ?? "", /[\u0600-\u06FF]/, label);
  }
});

test("every Home has the shared header, and the tab pages have one bar", () => {
  for (const f of ["src/screens/SeekerDashboard.tsx", "src/screens/DonorDashboard.tsx", "app/(tabs)/services.tsx"]) assert.match(read(f), /<AppHeader \/>/, f);
  const layout = read("app/(tabs)/_layout.tsx");
  assert.equal(layout.match(/<AppTabBar /g).length, 1);
  for (const old of ["ServicesTabBar", "HeaderCallButton"]) assert.ok(!readdirSync(new URL("../src/components", import.meta.url)).includes(`${old}.tsx`), old);
});
