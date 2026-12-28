// Digital Donor Card, Edit donor profile, Manage addresses: what is shown, checked and sent.
// Run: npx tsx --test tests/donorStage3.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { donorChanges, donorStanding, editOf, editProblems, placeOfDonor } from "../src/profile/donorDetails.ts";
import { addressText } from "../src/profile/profileModel.ts";
import { isPhone } from "../src/utils/phone.ts";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const NOW = Date.parse("2026-12-28T10:00:00Z");
const donor = {
  _id: "d1", fullName: "Saba Khan", mobileNumber: "+92 300 0000000", bloodType: "A+", province: "Punjab", district: "Renala Khurd",
  location: { latitude: 30.92, longitude: 73.68 }, donorType: "VOLUNTARY", compensationRange: null,
};

test("only the rest after a donation makes a donor not eligible", () => {
  assert.equal(donorStanding({ _id: "d", isAvailable: true }, NOW), "ready");
  assert.equal(donorStanding({ _id: "d", isAvailable: false, nextAvailableDate: "2027-02-01T00:00:00Z" }, NOW), "resting");
  assert.equal(donorStanding({ _id: "d", isAvailable: false, availabilitySwitch: false }, NOW), "off");
  assert.equal(donorStanding({ _id: "d", isAvailable: false }, NOW), "off"); // before the switch was kept apart
  // Over, but not closed by the server yet
  assert.equal(donorStanding({ _id: "d", isAvailable: false, nextAvailableDate: "2026-12-01T00:00:00Z" }, NOW), "ready");
  assert.equal(donorStanding({ _id: "d", isAvailable: false, availabilitySwitch: false, nextAvailableDate: "2026-12-01T00:00:00Z" }, NOW), "off");
});

test("saving sends only what changed", () => {
  const edit = editOf(donor);
  const place = placeOfDonor(donor);
  assert.equal(donorChanges(donor, edit, place), null);
  assert.equal(donorChanges(donor, { ...edit, fullName: " Saba Khan " }, place), null);
  assert.deepEqual(donorChanges(donor, { ...edit, fullName: "Saba K ", bloodType: "O-" }, place), { fullName: "Saba K", bloodType: "O-" });
  assert.deepEqual(donorChanges(donor, { ...edit, donorType: "COMPENSATION", compensationRange: "500" }, place), { donorType: "COMPENSATION", compensationRange: "500" });
  const paid = { ...donor, donorType: "COMPENSATION", compensationRange: "500" };
  assert.deepEqual(donorChanges(paid, { ...editOf(paid), donorType: "VOLUNTARY" }, place), { donorType: "VOLUNTARY", compensationRange: null });
});

test("another city clears the old position; a new position is sent with its city", () => {
  const edit = editOf(donor);
  assert.deepEqual(donorChanges(donor, edit, { ...placeOfDonor(donor), city: "Okara", coords: null }), { province: "Punjab", district: "Okara", location: { latitude: null, longitude: null } });
  const coords = { latitude: 30.8, longitude: 73.4 };
  assert.deepEqual(donorChanges(donor, edit, { ...placeOfDonor(donor), coords }).location, coords);
  assert.equal(placeOfDonor({ ...donor, location: { latitude: null, longitude: null } }).source, null);
});

test("a changed number is checked and saved so it can be called; an old one may stay", () => {
  const edit = editOf(donor);
  for (const mobileNumber of ["+92 ", "+92 30012", "+92 30000000001", "abc", "+44 12"]) assert.equal(editProblems(donor, { ...edit, mobileNumber }).mobileNumber, "phoneNotValid", mobileNumber);
  for (const mobileNumber of ["+92 300 1234567", "+92 0300 1234567", "+92 42 1234567", "+44 7911 123456"]) assert.deepEqual(editProblems(donor, { ...edit, mobileNumber }), {}, mobileNumber);
  assert.deepEqual(editProblems({ ...donor, mobileNumber: "0311" }, { ...edit, mobileNumber: "0311" }), {});
  assert.equal(editProblems(donor, { ...edit, fullName: " " }).fullName, "fillFullName");
  assert.deepEqual(donorChanges(donor, { ...edit, mobileNumber: "+92 0300 1234567" }, placeOfDonor(donor)), { mobileNumber: "+92 300 1234567" });
});

test("an address names its city once, in the person's language", () => {
  assert.equal(addressText({ addressLine: "House 12, Main Bazaar", city: "Renala Khurd" }), "House 12, Main Bazaar, Renala Khurd");
  assert.equal(addressText({ addressLine: "House 12, renala khurd", city: "Renala Khurd" }), "House 12, renala khurd");
  assert.equal(addressText({ addressLine: "مکان 12", city: "Okara" }, "اوکاڑہ", true), "مکان 12، اوکاڑہ");
  assert.equal(addressText({ addressLine: "مکان 12، اوکاڑہ", city: "Okara" }, "اوکاڑہ", true), "مکان 12، اوکاڑہ");
  assert.equal(addressText({ addressLine: "", city: "Okara" }), "Okara");
});

test("phone numbers follow the server's rule", () => {
  for (const ok of ["0300 1234567", "+92 300 1234567", "(042) 111-222-333"]) assert.equal(isPhone(ok), true, ok);
  for (const bad of ["", "0311", "call me", "+92 "]) assert.equal(isPhone(bad), false, bad);
});

test("a donor whose profile can't be loaded is never shown the invitation to register", () => {
  assert.match(read("src/profile/useMyDonor.ts"), /catch\(\(\): Answer => \(\{ status: "failed" \}\)\)/);
  for (const page of ["donor-card", "edit-profile"]) assert.match(read(`app/${page}.tsx`), /useMyDonor[\s\S]*SettingsFailed/, page);
});

test("the card claims no verification", () => {
  assert.doesNotMatch(read("src/profile/DonorCardFace.tsx") + read("app/donor-card.tsx"), /verified/i);
});
