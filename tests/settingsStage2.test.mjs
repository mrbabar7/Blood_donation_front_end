// Side drawer, Account settings, privacy: what is accepted, shown and sent.
// Run: node --experimental-strip-types --test tests/settingsStage2.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { codeFrom, contactProblem, passwordProblem } from "../src/account/accountRules.ts";
import { privacyOf, visibilityUpdate } from "../src/account/donorVisibility.ts";
import { drawerSubtitle, homeOf, isOpenPage, showsDonorCard } from "../src/navigation/drawerLinks.ts";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("the code takes one digit, a pasted code, and a deletion", () => {
  assert.equal(codeFrom("", "4"), "4");
  assert.equal(codeFrom("41720", "4172"), "4172");
  assert.equal(codeFrom("", "417 205"), "417205");
  assert.equal(codeFrom("41", "41417205"), "417205"); // a whole code pasted behind two typed digits
  assert.equal(codeFrom("417205", "4172059"), "417205"); // a seventh digit changes nothing
  assert.equal(codeFrom("", "Your code is 417205."), "417205");
  assert.equal(codeFrom("", "\u06F4\u06F1\u06F7\u0662\u0660\u0665"), "417205"); // Urdu and Arabic digits
  assert.equal(codeFrom("", "x"), "");
});

test("a new email or number is checked before a code is asked for", () => {
  assert.equal(contactProblem("email", " New@Example.com ", "old@example.com"), null);
  for (const bad of ["", "new", "new@example", "a b@example.com"]) assert.equal(contactProblem("email", bad, ""), "accEmailBad");
  assert.equal(contactProblem("email", "Old@Example.com", "old@example.com"), "accSameEmail");
  assert.equal(contactProblem("mobile", "+92 300 123-4567", ""), null);
  for (const bad of ["", "+92 ", "0300 1234567", "+92 abc"]) assert.equal(contactProblem("mobile", bad, ""), "accMobileBad");
  assert.equal(contactProblem("mobile", "+92 300 1234567", "+923001234567"), "accSameMobile");
});

test("password problems point at the field that has them", () => {
  const ok = { current: "old-one", next: "secret12", again: "secret12" };
  assert.equal(passwordProblem(ok), null);
  assert.equal(passwordProblem({ ...ok, current: "" }).field, "current");
  assert.equal(passwordProblem({ ...ok, next: "1234567", again: "1234567" }).field, "next");
  assert.equal(passwordProblem({ ...ok, again: "secret13" }).field, "again");
});

test("visibility is read by the server's rules and hiding also leaves the public search", () => {
  assert.deepEqual(privacyOf({}), { visibility: "city", exactDistance: true });
  assert.equal(privacyOf({ visibilityScope: "nearby" }).visibility, "nearby");
  assert.equal(privacyOf({ visibilityScope: "nearby", appearsInPublicSearch: false }).visibility, "hidden");
  assert.equal(privacyOf({ showExactDistance: false }).exactDistance, false);
  for (const v of ["nearby", "city", "hidden"]) assert.equal(privacyOf(visibilityUpdate(v)).visibility, v);
});

test("the drawer follows the mode: its home, and donor details only on the donor side", () => {
  assert.equal(homeOf("services"), "/(tabs)/services");
  for (const m of ["donor", "seeker"]) assert.equal(homeOf(m), "/(tabs)/home");
  const donor = { bloodType: "A+", district: "Lahore" };
  assert.match(drawerSubtitle("donor", "Donor", donor), /Donor · .*A\+.* · Lahore/);
  assert.equal(drawerSubtitle("donor", "Donor", null), "Donor");
  assert.equal(drawerSubtitle("seeker", "Seeker", donor), "Seeker");
  assert.equal(drawerSubtitle("services", "Other Services", donor), "Other Services");
  assert.deepEqual(["donor", "seeker", "services"].map((m) => showsDonorCard(m, true)), [true, false, false]);
  assert.equal(showsDonorCard("donor", false), false);
  assert.equal(isOpenPage("/(tabs)/profile", "/profile"), true);
  assert.equal(isOpenPage("/(tabs)/home", "/profile"), false);
});

test("one place deletes the account, and a page that can't load says so", () => {
  assert.doesNotMatch(read("app/privacy-data.tsx"), /deleteAccount\(/);
  assert.match(read("app/account-settings.tsx"), /deleteAccount\(/);
  for (const page of ["account-settings", "notification-preferences", "privacy-data", "blocked-users"]) assert.match(read(`app/${page}.tsx`), /SettingsFailed/, page);
});
