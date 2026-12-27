// Run: node --experimental-strip-types --import ./tests/mocks/location/register.mjs --test tests/otherServices.test.ts
// The Other Services home and "Choose a workplace": what each line says, and the city search.
import test from "node:test";
import assert from "node:assert/strict";
// @ts-ignore TS5097: node runs the .ts files directly
import { branchLine, mustChoose, orgLine, verifiedLine } from "../src/organizations/workplaces.ts";
// @ts-ignore TS5097
import { choosePlace, chosenPlace, findCities, onPlaceChange } from "../src/location/searchPlace.ts";
// @ts-ignore TS5097
import { bundledRegions } from "../src/location/regions.ts";

const branch = (over = {}) => ({ id: "1", name: "Main branch", city: "Lahore", isMain: true, role: "manager", pausedBy: "" as const, waiting: 0, ...over });
const org = (branches: any[], over = {}) => ({ type: "bloodbank", status: "verified", role: "manager", branches, ...over });

test("a branch says its role, or that it is paused, and how many requests wait", () => {
  assert.deepEqual(branchLine(branch({ waiting: 3 })), { textKey: "roleManager", pill: { key: "branchWaitingPill", n: 3, tone: "amber" } });
  assert.deepEqual(branchLine(branch({ role: "front_desk", waiting: null })), { textKey: "roleFrontDesk", pill: null });
  assert.equal(branchLine(branch({ pausedBy: "owner", waiting: 3 })).textKey, "pausedByOwner");
  assert.equal(branchLine(branch({ pausedBy: "platform" })).textKey, "pausedByTeam");
});

test("an organization says the role and branch, and several branches ask for a choice", () => {
  assert.deepEqual(orgLine(org([branch()])), { roleKey: "roleManager", branch: "Main branch", more: 0 });
  assert.deepEqual(orgLine(org([branch(), branch({ id: "2" })])), { roleKey: "roleManager", branch: "", more: 2 });
  assert.equal(orgLine(org([branch(), branch({ role: "front_desk" })])).roleKey, "rolesDiffer");
  assert.deepEqual([mustChoose(org([branch()])), mustChoose(org([branch(), branch()])), mustChoose(org([branch(), branch()], { type: "hospital" }))], [false, true, false]);
  assert.deepEqual(verifiedLine(org([])), { key: "orgVerified", ok: true });
  assert.equal(verifiedLine(org([], { status: "suspended" })).ok, false);
});

test("cities are found in both languages, the ones that start with the text first", () => {
  const label = (p: string, c: string) => bundledRegions.cityUr[p]?.[c] ?? c;
  const find = (q: string) => findCities({ regions: bundledRegions, label }, q);
  assert.equal(find("  LAHORE ")[0].city, "Lahore");
  assert.equal(find(label("Punjab", "Lahore"))[0].city, "Lahore");
  assert.ok(Math.abs(find("lahore")[0].at.latitude - 31.5) < 0.3);
  assert.equal(find("").length, 30);
  assert.deepEqual(find("zzzz"), []);
});

test("a chosen place is kept and announced", () => {
  let told = 0;
  const stop = onPlaceChange(() => (told += 1));
  const place = { province: "Punjab", city: "Multan", at: { latitude: 30.2, longitude: 71.5 } };
  choosePlace(place);
  assert.deepEqual([chosenPlace(), told], [place, 1]);
  stop();
  choosePlace(null);
  assert.deepEqual([chosenPlace(), told], [null, 1]);
});
