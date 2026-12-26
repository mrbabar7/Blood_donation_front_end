// The shared location service: province, nearest configured city, address line, the address form
// and every way the phone can fail. All of it runs on fixed coordinates and a fake phone; the real
// GPS, permission windows and Google's geocoder still need a check on a device.
// Run: node --experimental-strip-types --import ./tests/mocks/location/register.mjs --test tests/location.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { pakistanLocations } from "../src/data/pakistanLocations.ts";
import { provinceBorders } from "../src/data/provinceBorders.ts";
import { haversineKm } from "../src/utils/distance.ts";
import { bundledRegions as R, buildRegions, regionsFrom, cityName, provinceName } from "../src/location/regions.ts";
import { addressLineFrom, fitsCity, isUnreadableAddress, nearestCity, provinceAt, provinceNamed, resolveArea } from "../src/location/resolve.ts";
import { BLANK, locationReducer as step, newLocationForm, placeErrors } from "../src/location/form.ts";
import { areaOf, describePoint, detectPlace, findTypedPlace, knownPosition, locateDevice, settingsFor } from "../src/location/device.ts";
import { opened } from "./mocks/location/reactNative.mjs";
import { phone, resetPhone } from "./mocks/location/expoLocation.mjs";

const at = (latitude, longitude) => ({ latitude, longitude });
const AKHTARABAD = at(30.9235937, 73.6819375);
/** What Google answers around Village 7-1-AL: the wider locality is Okara. */
const AKHTARABAD_NAMES = {
  name: "XW2+XM2", street: null, streetNumber: null, district: "Akhtarabad", city: "Okara", subregion: "Okara District",
  region: "Punjab", country: "Pakistan", postalCode: "56300",
  formattedAddress: "XW2+XM2, 7-1-AL, Akhtarabad, Okara, Punjab 56300, Pakistan",
};
const pt = (p, c) => at(R.points[p][c][0], R.points[p][c][1]);

// ------------------------------------------------------------------ the reported case
test("Village 7-1-AL near Akhtarabad: Punjab, Renala Khurd, a readable address, not Okara", () => {
  const area = resolveArea(AKHTARABAD, R, AKHTARABAD_NAMES);
  assert.equal(area.province, "Punjab");
  assert.equal(area.city, "Renala Khurd");
  assert.ok(area.distanceKm > 5 && area.distanceKm < 15);
  const line = addressLineFrom(AKHTARABAD_NAMES, area, R);
  assert.equal(line.text, "Village 7-1-AL, Akhtarabad, near Renala Khurd");
  assert.equal(line.detail, "full");
  // and the same city without any geocoder at all
  assert.equal(resolveArea(AKHTARABAD, R).city, "Renala Khurd");
});

// ------------------------------------------------------------------ data
test("every configured city has a position, inside its own province", () => {
  for (const [p, cities] of Object.entries(pakistanLocations)) {
    assert.ok(provinceBorders[p], `${p} has a border`);
    for (const c of cities) {
      assert.ok(R.points[p][c], `${c}, ${p} has a position`);
      assert.equal(provinceAt(pt(p, c), { region: p }), p, `${c} is in ${p}`);
      assert.ok(R.cityUr[p][c], `${c} has an Urdu name`);
    }
  }
});

test("standing in any configured city gives a city of that province at no distance", () => {
  for (const [p, cities] of Object.entries(pakistanLocations))
    for (const c of cities) {
      const near = nearestCity(pt(p, c), p, R);
      assert.equal(near.distanceKm, 0);
      if (R.points[p][c][2] !== 1) assert.deepEqual(R.points[p][near.city].slice(0, 2), R.points[p][c].slice(0, 2));
    }
});

test("the result is always the nearest listed city of the province, over the whole country", () => {
  let checked = 0;
  for (let lat = 24; lat <= 36.8; lat += 0.4)
    for (let lng = 61; lng <= 77; lng += 0.4) {
      const a = resolveArea(at(lat, lng), R);
      if (!a.ok) continue;
      checked++;
      assert.ok(R.cities[a.province].includes(a.city));
      for (const [, q] of Object.entries(R.points[a.province])) assert.ok(haversineKm(lat, lng, q[0], q[1]) >= a.distanceKm);
    }
  assert.ok(checked > 400);
});

test("a whole-district entry gives way to its main town at the same point", () => {
  const r = buildRegions([{ province: "Khyber Pakhtunkhwa", cities: ["Swat", "Mingora"], cityCoords: { Swat: [34.77, 72.36, 1], Mingora: [34.77, 72.36] } }]);
  assert.equal(nearestCity(at(34.8, 72.4), "Khyber Pakhtunkhwa", r).city, "Mingora");
});

// ------------------------------------------------------------------ borders
test("province borders: the border map decides, the geocoder only right beside a border", () => {
  // Attock (Punjab) and Nowshera (KP) face each other across the Indus
  assert.equal(resolveArea(pt("Punjab", "Attock"), R).province, "Punjab");
  assert.equal(resolveArea(pt("Khyber Pakhtunkhwa", "Nowshera"), R).province, "Khyber Pakhtunkhwa");
  // Rawalpindi and Islamabad
  assert.equal(resolveArea(pt("Punjab", "Rawalpindi"), R).province, "Punjab");
  assert.equal(resolveArea(at(33.7294, 73.0931), R).province, "Islamabad Capital Territory");
  // A geocoder that names a far province is not believed
  assert.equal(resolveArea(AKHTARABAD, R, { region: "Sindh" }).province, "Punjab");
  // Within 3 km of the other province it is: a point just inside Punjab at Faizabad
  const faizabad = at(33.6625, 73.0835);
  assert.equal(provinceAt(faizabad, { region: "Punjab" }), "Punjab");
  assert.equal(provinceAt(faizabad, { region: "Islamabad Capital Territory" }), "Islamabad Capital Territory");
});

test("beside a border the city still belongs to the resolved province, even when a nearer one is across it", () => {
  const p = at(33.88, 72.24); // Attock Khurd, on the Indus
  for (const region of ["Punjab", "Khyber Pakhtunkhwa"]) {
    const a = resolveArea(p, R, { region });
    assert.ok(R.cities[a.province].includes(a.city));
  }
});

test("outside Pakistan, and a province the list doesn't have, are said and not guessed", () => {
  assert.deepEqual(resolveArea(at(28.6139, 77.209), R), { ok: false, problem: "outside", province: null }); // Delhi
  assert.equal(resolveArea(at(31.6340, 74.8723), R, { region: "Punjab" }).problem, "outside"); // Amritsar: also "Punjab"
  const onlySindh = buildRegions([{ province: "Sindh", cities: ["Karachi"] }]);
  assert.deepEqual(resolveArea(AKHTARABAD, onlySindh), { ok: false, problem: "not_covered", province: "Punjab" });
});

test("province names in the forms geocoders use", () => {
  for (const [text, p] of [["KPK", "Khyber Pakhtunkhwa"], ["Punjab Province", "Punjab"], ["پنجاب", "Punjab"], ["Azad Jammu and Kashmir", "Azad Kashmir"], ["Islamabad", "Islamabad Capital Territory"], ["Gilgit-Baltistan", "Gilgit-Baltistan"]])
    assert.equal(provinceNamed(text), p);
  assert.equal(provinceNamed("Okara"), null);
  assert.equal(provinceNamed(null), null);
});

// ------------------------------------------------------------------ missing and wrong city positions
test("a city without a position is skipped, never matched, and stays selectable", () => {
  const r = buildRegions([{ province: "Punjab", cities: ["Brand New Town", "Okara"] }]);
  assert.equal(r.points.Punjab["Brand New Town"], undefined);
  assert.equal(nearestCity(AKHTARABAD, "Punjab", r).city, "Okara");
  assert.deepEqual(placeErrors({ ...BLANK, province: "Punjab", city: "Brand New Town" }, r), {});
  const none = buildRegions([{ province: "Punjab", cities: ["Brand New Town"] }]);
  assert.equal(resolveArea(AKHTARABAD, none).problem, "no_city");
});

test("positions from the server are used; broken ones fall back to ours", () => {
  const row = (cityCoords) => [{ province: "Punjab", cities: ["Okara", "New Colony"], cityCoords }];
  assert.equal(nearestCity(AKHTARABAD, "Punjab", regionsFrom(row({ "New Colony": [30.92, 73.68] }))).city, "New Colony");
  for (const bad of [[0, 0], [null, null], ["30", "73"], [999, 73], []])
    assert.equal(nearestCity(AKHTARABAD, "Punjab", regionsFrom(row({ "New Colony": bad }))).city, "Okara");
  assert.equal(regionsFrom([]), R);
  assert.equal(regionsFrom(null), R);
});

// ------------------------------------------------------------------ address line
const LAHORE = resolveArea(at(31.5102, 74.3441), R);
test("address line: house and road first, nothing that is shown elsewhere", () => {
  const area = { province: "Punjab", city: "Lahore", distanceKm: 1 };
  const g = { name: "24", streetNumber: "24", street: "Main Boulevard", district: "Gulberg III", city: "Lahore", subregion: "Lahore District", region: "Punjab", country: "Pakistan", postalCode: "54000", formattedAddress: "24 Main Boulevard, Gulberg III, Lahore, 54000, Pakistan" };
  assert.equal(addressLineFrom(g, area, R).text, "24 Main Boulevard, Gulberg III");
  assert.ok(LAHORE.ok);
});

test("a Plus Code, coordinates, a bare number or an unnamed road never reach the address line", () => {
  const area = { province: "Punjab", city: "Renala Khurd", distanceKm: 9 };
  for (const name of ["XW2+XM2", "8J3PXW2P+XM", "XW2P+XM Akhtarabad", "30.92359, 73.68193", "Unnamed Road", "56300"]) {
    const text = addressLineFrom({ name, formattedAddress: `${name}, Okara, Punjab, Pakistan`, city: "Okara", region: "Punjab" }, area, R).text;
    assert.doesNotMatch(text, /\+|\d{2}\.\d{3}|unnamed|56300|Okara/i, name);
    assert.ok(!isUnreadableAddress(text), text);
  }
  for (const bad of ["XW2+XM2", "  XW2P+XM ", "30.9235, 73.6819", "", null, "5", "-,"]) assert.equal(isUnreadableAddress(bad), true, String(bad));
  for (const ok of ["Village 7-1-AL", "House 5", "گاؤں 7-1", "7/1 L", "B+ Block market"]) assert.equal(isUnreadableAddress(ok), false, ok);
});

test("with little or nothing from the geocoder, the line says what is true and no more", () => {
  const area = { province: "Punjab", city: "Renala Khurd", distanceKm: 9 };
  for (const g of [null, {}, { name: "XW2+XM2" }, { city: "Okara", region: "Punjab" }])
    assert.deepEqual(addressLineFrom(g, area, R), { text: "Near Renala Khurd", detail: "area", near: "Near Renala Khurd" });
  assert.equal(addressLineFrom({ district: "Akhtarabad" }, area, R).text, "Akhtarabad, near Renala Khurd");
});

test("address line in Urdu", () => {
  const area = { province: "Punjab", city: "Renala Khurd", distanceKm: 9 };
  const ur = cityName(R, "Punjab", "Renala Khurd", true);
  const line = addressLineFrom({ name: "7-1-AL", district: "اختر آباد", city: "اوکاڑہ", region: "پنجاب", country: "پاکستان" }, area, R, true);
  assert.equal(line.text.replace(/[\u200E\u200F]/g, ""), `گاؤں 7-1-AL، اختر آباد، ${ur} کے قریب`);
  assert.match(line.text, /\u200E7-1-AL/, "the number isn't turned around in right-to-left text");
  const okara = step(step(newLocationForm(), { type: "found", place: { ...place, addressLine: line.text, near: line.near } }), { type: "city", city: "Okara", regions: R });
  assert.match(okara.value.addressLine, /آباد$/, "the old 'near' goes with the old city");
  assert.equal(provinceName(R, "Punjab", true), "پنجاب");
});

test("a very long geocoder answer stays within what the server stores", () => {
  const g = { formattedAddress: Array.from({ length: 9 }, (_, i) => `Mohalla ${"abcdefghi"[i].repeat(60)}`).join(", ") };
  assert.ok(addressLineFrom(g, { province: "Punjab", city: "Okara", distanceKm: 9 }, R).text.length <= 200);
});

// ------------------------------------------------------------------ the form
const typed = { province: "Punjab", city: "Okara", addressLine: "House 5, Canal Road", coords: null, source: "manual" };
const place = { coords: AKHTARABAD, province: "Punjab", city: "Renala Khurd", distanceKm: 9.4, addressLine: "Village 7-1-AL, Akhtarabad, near Renala Khurd", detail: "full", near: "near Renala Khurd", approximate: false };
const run = (s, ...actions) => actions.reduce(step, s);

test("new address by hand", () => {
  const s = run(newLocationForm(), { type: "manual" }, { type: "province", province: "Punjab" }, { type: "city", city: "Okara", regions: R }, { type: "addressLine", text: "House 5" });
  assert.deepEqual(s.value, { province: "Punjab", city: "Okara", addressLine: "House 5", coords: null, source: "manual" });
  assert.deepEqual(placeErrors(s.value, R, { withLine: true, unreadable: isUnreadableAddress }), {});
});

test("new address from the current location", () => {
  const s = run(newLocationForm(), { type: "stage", stage: "position" }, { type: "found", place });
  assert.deepEqual(s.value, { province: "Punjab", city: "Renala Khurd", addressLine: place.addressLine, coords: AKHTARABAD, source: "live" });
  assert.equal(s.stage, null);
  assert.equal(s.before, null);
});

test("editing a saved address with live location changes province, city and line together, and can be undone", () => {
  const karachi = { province: "Sindh", city: "Karachi", addressLine: "Block 5, Clifton", coords: at(24.81, 67.03), source: null };
  const s = run(newLocationForm(karachi), { type: "stage", stage: "address" }, { type: "found", place });
  assert.equal(s.value.province, "Punjab");
  assert.equal(s.value.city, "Renala Khurd");
  assert.equal(s.value.addressLine, place.addressLine);
  assert.deepEqual(s.value.coords, AKHTARABAD);
  assert.deepEqual(step(s, { type: "undo" }).value, karachi);
});

test("a failed or cancelled attempt leaves the address as it was", () => {
  for (const end of [{ type: "failed", problem: "address_failed" }, { type: "failed", problem: "permission_blocked" }, { type: "cancelled" }]) {
    const s = run(newLocationForm(typed), { type: "stage", stage: "position" }, end);
    assert.deepEqual(s.value, typed);
    assert.equal(s.stage, null);
  }
});

test("switching: live to manual is blank, manual to live and back brings the typed address", () => {
  const live = run(newLocationForm(), { type: "found", place });
  const blank = step(live, { type: "manual" });
  assert.deepEqual(blank.value, { ...BLANK, source: "manual" });
  assert.equal(blank.switched, "blank");
  assert.deepEqual(step(blank, { type: "undo" }).value, live.value);
  const back = run(newLocationForm(typed), { type: "found", place }, { type: "manual" });
  assert.deepEqual(back.value, typed);
  assert.equal(back.switched, "restored");
});

test("another province clears the city, and the position that no longer fits", () => {
  const s = step(newLocationForm({ ...typed, coords: AKHTARABAD }), { type: "province", province: "Sindh" });
  assert.deepEqual([s.value.city, s.value.coords, s.value.addressLine], ["", null, typed.addressLine]);
  const l = run(newLocationForm(), { type: "found", place }, { type: "province", province: "Sindh" });
  assert.deepEqual(l.value, { province: "Sindh", city: "", addressLine: "", coords: null, source: "manual" });
  assert.equal(l.method, "manual");
});

test("choosing another city for a detected address keeps a position that fits and drops the old 'near'", () => {
  const live = run(newLocationForm(), { type: "found", place });
  const okara = step(live, { type: "city", city: "Okara", regions: R });
  assert.equal(okara.value.addressLine, "Village 7-1-AL, Akhtarabad");
  assert.deepEqual(okara.value.coords, AKHTARABAD);
  assert.equal(step(live, { type: "city", city: "Multan", regions: R }).value.coords, null);
});

test("editing the detected line keeps the position; editing a typed one drops the old position", () => {
  const live = run(newLocationForm(), { type: "found", place }, { type: "addressLine", text: "House 3, Village 7-1-AL" });
  assert.deepEqual(live.value.coords, AKHTARABAD);
  assert.equal(live.method, "live");
  assert.equal(step(newLocationForm({ ...typed, coords: AKHTARABAD }), { type: "addressLine", text: "House 6" }).value.coords, null);
});

test("saving needs a listed city of the chosen province and a readable line", () => {
  const e = (v, o = {}) => placeErrors({ ...typed, ...v }, R, { withLine: true, unreadable: isUnreadableAddress, ...o });
  assert.deepEqual(e({}), {});
  assert.deepEqual(e({ province: "Sindh" }), { city: "notListed" });
  assert.deepEqual(e({ province: "", city: "", addressLine: " " }), { province: "required", city: "required", addressLine: "required" });
  assert.deepEqual(e({ addressLine: "XW2+XM2" }), { addressLine: "unreadable" });
  // An address saved before its city was renamed can still have its other parts edited
  const old = { province: "Punjab", city: "Old Name" };
  assert.deepEqual(e(old, { saved: old }), {});
  assert.deepEqual(e(old), { city: "notListed" });
});

// ------------------------------------------------------------------ the phone
const granted = { status: "granted", canAskAgain: true };
const denied = { status: "denied", canAskAgain: true };
const blocked = { status: "denied", canAskAgain: false };
const unasked = { status: "undetermined", canAskAgain: true };
const GPS = { ...AKHTARABAD, accuracy: 12 };

test("live location from start to end", async () => {
  resetPhone({ permission: unasked, answer: granted, position: GPS, names: [AKHTARABAD_NAMES] });
  const stages = [];
  const r = await detectPlace(R, { onStage: (s) => stages.push(s) });
  assert.deepEqual([r.ok, r.place.province, r.place.city, r.place.addressLine], [true, "Punjab", "Renala Khurd", place.addressLine]);
  assert.deepEqual(r.place.coords, AKHTARABAD);
  assert.deepEqual(stages, ["permission", "position", "address"]);
});

test("permission denied, and denied for good", async () => {
  resetPhone({ permission: unasked, answer: denied });
  assert.deepEqual(await detectPlace(R), { ok: false, problem: "permission_denied" });
  resetPhone({ permission: blocked });
  assert.deepEqual(await detectPlace(R), { ok: false, problem: "permission_blocked" });
  assert.deepEqual(phone.calls, [], "a blocked permission is not asked for again");
  settingsFor("permission_blocked")();
  assert.deepEqual(opened, ["app"]);
  assert.equal(settingsFor("no_position"), null);
});

test("location switched off: offered once, then said", async () => {
  resetPhone({ services: false, enable: false });
  assert.deepEqual(await detectPlace(R), { ok: false, problem: "services_off" });
  assert.deepEqual(phone.calls, ["enable"]);
  resetPhone({ services: false, enable: true, position: GPS, names: [AKHTARABAD_NAMES] });
  assert.equal((await detectPlace(R)).ok, true);
  settingsFor("services_off")();
  assert.equal(opened.at(-1), "android.settings.LOCATION_SOURCE_SETTINGS");
});

test("a screen that only looks never shows a prompt", async () => {
  resetPhone({ permission: unasked });
  assert.deepEqual(await locateDevice({ ask: false }), { ok: false, problem: "permission_denied", unasked: true });
  assert.equal(await knownPosition(), null);
  resetPhone({ services: false });
  assert.deepEqual(await locateDevice({ ask: false }), { ok: false, problem: "services_off" });
  assert.deepEqual(phone.calls, []);
});

test("GPS that never answers ends, with the last known position or a clear failure", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const settle = async (p) => {
    let done = false;
    p.then(() => (done = true));
    for (let i = 0; i < 60 && !done; i++) {
      t.mock.timers.tick(1000);
      await new Promise((r) => setImmediate(r));
    }
    assert.ok(done, "ended within a minute");
    return p;
  };
  resetPhone({ position: "hang" });
  assert.deepEqual(await settle(detectPlace(R)), { ok: false, problem: "no_position" });
  resetPhone({ position: "hang", last: GPS, names: [AKHTARABAD_NAMES] });
  assert.equal((await settle(detectPlace(R))).place.city, "Renala Khurd");
  // A geocoder that never answers is a failure too, not an address with holes
  resetPhone({ position: GPS, names: "hang" });
  assert.deepEqual(await settle(detectPlace(R)), { ok: false, problem: "address_failed" });
});

test("a first precise attempt that fails is followed by a balanced one", async () => {
  resetPhone({ position: (accuracy) => (accuracy === 4 ? new Error("unavailable") : GPS), names: [AKHTARABAD_NAMES] });
  assert.equal((await detectPlace(R)).ok, true);
  assert.deepEqual(phone.calls, ["position:4", "position:3", "names"]);
});

test("no network: an address form says so, a province and city still resolve", async () => {
  resetPhone({ position: GPS, names: new Error("network") });
  assert.deepEqual(await detectPlace(R), { ok: false, problem: "address_failed" });
  const r = await detectPlace(R, { needAddress: false });
  assert.deepEqual([r.place.province, r.place.city], ["Punjab", "Renala Khurd"]);
  assert.equal(areaOf(AKHTARABAD, R).city, "Renala Khurd");
});

test("a geocoder with no answer for the place gives the area and asks for the rest", async () => {
  resetPhone({ names: [] });
  const r = await describePoint(AKHTARABAD, R);
  assert.deepEqual([r.place.addressLine, r.place.detail], ["Near Renala Khurd", "area"]);
});

test("a rough or broken position", async () => {
  resetPhone({ position: { ...AKHTARABAD, accuracy: 3000 }, names: [AKHTARABAD_NAMES] });
  assert.equal((await detectPlace(R)).place.approximate, true);
  resetPhone({ position: { latitude: 0, longitude: 0 } });
  assert.deepEqual(await detectPlace(R), { ok: false, problem: "no_position" });
  resetPhone({ position: { ...at(51.5, -0.12), accuracy: 5 } });
  assert.deepEqual(await detectPlace(R), { ok: false, problem: "outside" });
});

test("the position of a typed address is only used when it fits the chosen city", async () => {
  resetPhone({ typed: [AKHTARABAD] });
  assert.deepEqual(await findTypedPlace(typed, R), AKHTARABAD);
  assert.deepEqual(phone.calls, ["find:House 5, Canal Road, Okara, Punjab, Pakistan"]);
  assert.equal(await findTypedPlace({ ...typed, province: "Sindh", city: "Karachi" }, R), null);
  resetPhone({ typed: new Error("network") });
  assert.equal(await findTypedPlace(typed, R), null);
  assert.equal(fitsCity(AKHTARABAD, "Punjab", "Unknown Town", R), true);
});
