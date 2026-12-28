// Source-level guards for Batch 6 item 5. Run: node --test tests/dashboardAdditions.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const seeker = read("src/screens/SeekerDashboard.tsx");
const donor = read("src/screens/DonorDashboard.tsx");
const grid = read("src/components/DirectoryGrid.tsx");
const tr = read("src/i18n/translations.ts");

test("Seeker home order: welcome and address, find a donor, my requests, start, other services, donor list", () => {
  const order = [
    'testID: "home-address"', "{QUICK_GROUPS.map", "{locationSummary}</AppText>", 'testID="home-filters"', 'router.push("/guided-search")',
    'id: "home-active"', "<LifecycleStartRequest />", "<DirectoryGrid />", "<RescueEmergency />", "{donorHeading}</AppText>",
  ].map((x) => seeker.indexOf(x));
  assert.ok(order.every((x, i) => x > 0 && (i === 0 || x > order[i - 1])), String(order));
  for (const id of ["home-active", "home-needs-you", "home-fulfilled"]) assert.ok(seeker.includes(`id: "${id}"`), id);
});

test("Donor home: status and switch, commitment and requests, shortcuts, services", () => {
  const order = ['testID="donor-home-status"', "<LifecycleAvailabilitySwitch", "<LifecycleDonorHome ", 'router.push("/donor-card")', 'router.push("/heroes")', "<DirectoryGrid />"].map((x) => donor.indexOf(x));
  assert.ok(order.every((x, i) => x > 0 && (i === 0 || x > order[i - 1])), String(order));
  const requests = read("src/components/LifecycleDonorHome.tsx");
  assert.ok(requests.indexOf('testID="lc-home-commitment"') < requests.indexOf("lc-tile-"), "the active commitment comes first");
});

test("both dashboards render the same shared directory cards", () => {
  assert.match(donor, /<DirectoryGrid \/>/);
  assert.match(seeker, /<DirectoryGrid \/>/);
  for (const ty of ["bloodbanks", "hospitals", "ambulances"]) assert.ok(grid.includes(`"${ty}"`));
  assert.match(grid, /pathname: "\/directory\/\[type\]"/);
  // Donor order: requests -> Directories -> Rescue Emergency.
  assert.ok(donor.indexOf("<LifecycleDonorHome ") < donor.indexOf("<DirectoryGrid />"));
  assert.ok(donor.indexOf("<DirectoryGrid />") < donor.indexOf("<RescueEmergency />"));
});

test("every Home starts with the same welcome card, which holds the only mode switch", () => {
  const services = read("app/(tabs)/services.tsx");
  for (const [name, page] of Object.entries({ seeker, donor, services })) {
    assert.match(page, /<WelcomeCard\s/, name);
    assert.doesNotMatch(page, /<ModeSwitch/, name);
  }
  // Someone who has not finished the donor profile can switch modes too
  assert.equal(donor.split("<WelcomeCard").length, 3);
  assert.match(read("src/components/WelcomeCard.tsx"), /<ModeSwitch onCard \/>/);
});

test("maroon stays with the Blood Bank: the shared services page is green", () => {
  assert.match(read("app/(tabs)/services.tsx"), /<AppGreen\.Provider value>/);
  assert.doesNotMatch(read("src/organizations/BloodFinder.tsx"), /AppGreen/);
});

test("directory strings exist in English and Urdu", () => {
  for (const k of ["directoriesLabel", "orgTypeBloodbanks", "orgTypeHospitals", "orgTypeAmbulances", "orgDescBloodbanks"]) {
    assert.equal((tr.match(new RegExp(`\\n    ${k}:`, "g")) || []).length, 2, k);
  }
});
