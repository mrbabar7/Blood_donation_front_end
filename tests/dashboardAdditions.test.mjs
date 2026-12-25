// Source-level guards for Batch 6 item 5. Run: node --test tests/dashboardAdditions.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const seeker = read("src/screens/SeekerDashboard.tsx");
const donor = read("src/screens/DonorDashboard.tsx");
const grid = read("src/components/DirectoryGrid.tsx");
const tr = read("src/i18n/translations.ts");

test("Seeker home order: Address -> Directories -> Rescue Emergency -> search", () => {
  const address = seeker.indexOf("styles.addressCard");
  const dirs = seeker.indexOf("<DirectoryGrid />");
  const rescue = seeker.indexOf("<RescueEmergency />");
  const search = seeker.indexOf('t("shSearchDonors")');
  assert.ok(address > 0 && dirs > address && rescue > dirs && search > rescue);
});

test("both dashboards render the same shared directory cards", () => {
  assert.match(donor, /<DirectoryGrid \/>/);
  assert.match(seeker, /<DirectoryGrid \/>/);
  for (const ty of ["bloodbanks", "hospitals", "ambulances"]) assert.ok(grid.includes(`"${ty}"`));
  assert.match(grid, /pathname: "\/directory\/\[type\]"/);
  // Donor order: requests -> Directories -> Rescue Emergency.
  assert.ok(donor.indexOf("<LifecycleDonorHome />") < donor.indexOf("<DirectoryGrid />"));
  assert.ok(donor.indexOf("<DirectoryGrid />") < donor.indexOf("<RescueEmergency />"));
});

test("directory strings exist in English and Urdu", () => {
  for (const k of ["directoriesLabel", "orgTypeBloodbanks", "orgTypeHospitals", "orgTypeAmbulances", "orgDescBloodbanks"]) {
    assert.equal((tr.match(new RegExp(`\\n    ${k}:`, "g")) || []).length, 2, k);
  }
});
