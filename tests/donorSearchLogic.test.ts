// Run with:  node --experimental-strip-types --test tests/donorSearchLogic.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  PAGE_SIZE,
  FRESH_MS,
  STALE_MS,
  EMPTY_FILTERS,
  donorQueryKey,
  buildNearbyParams,
  mergeUnique,
  uniqueById,
  cacheDisposition,
  singleGroupList,
  toggleSingleGroup,
  normalizeFilters,
} from "../src/store/donorSearchLogic.ts";

const loc = { latitude: 31.5204, longitude: 74.3587 };

test("page size is 10", () => assert.equal(PAGE_SIZE, 10));

test("query key changes with every filter that changes the result list", () => {
  const base = { ...EMPTY_FILTERS, userLocation: loc };
  const k = donorQueryKey(base);
  assert.notEqual(donorQueryKey({ ...base, bloodGroups: ["O+"] }), k);
  assert.notEqual(donorQueryKey({ ...base, availableOnly: true }), k);
  assert.notEqual(donorQueryKey({ ...base, province: "Punjab" }), k);
  assert.notEqual(donorQueryKey({ ...base, city: "Lahore" }), k);
  assert.notEqual(donorQueryKey({ ...base, maxDistanceKm: 10 }), k);
  assert.notEqual(donorQueryKey({ ...base, userLocation: { latitude: 31.6, longitude: 74.3587 } }), k);
  assert.notEqual(donorQueryKey({ ...base, geoCity: "Lahore" }), k);
  assert.notEqual(donorQueryKey({ ...EMPTY_FILTERS }), k);
});

test("query key ignores order/case/GPS jitter that cannot change the list", () => {
  const a = { ...EMPTY_FILTERS, bloodGroups: ["O+", "A-"], city: "Lahore", userLocation: loc };
  const b = {
    ...EMPTY_FILTERS,
    bloodGroups: ["A-", "O+"],
    city: "lahore ",
    userLocation: { latitude: 31.52041, longitude: 74.35869 },
  };
  assert.equal(donorQueryKey(a), donorQueryKey(b));
});

test("params: limit 10, no cursor on first page, cursor forwarded afterwards", () => {
  const f = { ...EMPTY_FILTERS, bloodGroups: ["O+", "B+"], userLocation: loc, city: "Lahore", geoCity: "Lahore" };
  const first = buildNearbyParams(f);
  assert.equal(first.limit, 10);
  assert.equal(first.cursor, undefined);
  assert.equal(first.bloodType, "B+"); // single-select: never a comma list
  assert.equal(first.district, "Lahore");
  assert.equal(first.userLat, loc.latitude);
  assert.equal(first.geoDistrict, "Lahore");
  assert.equal(buildNearbyParams(f, "abc").cursor, "abc");
  assert.equal(buildNearbyParams(EMPTY_FILTERS).userLat, undefined);
});

test("mergeUnique appends only new donors and keeps order", () => {
  const a = [{ _id: "1" }, { _id: "2" }];
  const merged = mergeUnique(a, [{ _id: "2" }, { _id: "3" }, { _id: "3" }, { _id: "4" }]);
  assert.deepEqual(merged.map((d) => d._id), ["1", "2", "3", "4"]);
  assert.equal(a.length, 2, "input is not mutated");
});

test("mergeUnique returns the same array when a page adds nothing", () => {
  const a = [{ _id: "1" }];
  assert.equal(mergeUnique(a, [{ _id: "1" }]), a);
  assert.equal(mergeUnique(a, []), a);
});

test("uniqueById de-duplicates one page", () => {
  assert.deepEqual(uniqueById([{ _id: "1" }, { _id: "1" }, { _id: "2" }]).map((d) => d._id), ["1", "2"]);
});

test("stale-while-revalidate windows", () => {
  const now = 1_000_000_000;
  assert.equal(cacheDisposition(now - 1_000, now), "fresh");
  assert.equal(cacheDisposition(now - FRESH_MS, now), "fresh");
  assert.equal(cacheDisposition(now - FRESH_MS - 1, now), "stale");
  assert.equal(cacheDisposition(now - STALE_MS, now), "stale");
  assert.equal(cacheDisposition(now - STALE_MS - 1, now), "expired");
  assert.equal(cacheDisposition(now + 5_000, now), "expired"); // future timestamp
});

test("compensation opt-in changes the query key and is only sent when on", () => {
  const base = { ...EMPTY_FILTERS };
  assert.notEqual(donorQueryKey({ ...base, includeCompensation: true }), donorQueryKey(base));
  assert.equal(buildNearbyParams(base).includeCompensation, undefined);
  assert.equal(buildNearbyParams({ ...base, includeCompensation: true }).includeCompensation, true);
});

test("canSearchDonors: a blood group is required (none selected -> no search)", async () => {
  const { canSearchDonors } = await import("../src/store/donorSearchLogic.ts");
  assert.equal(canSearchDonors({ bloodGroups: [] }), false);
  assert.equal(canSearchDonors({ bloodGroups: ["A+"] }), true);
  assert.equal(canSearchDonors({ bloodGroups: ["A+", "O-"] }), true);
});

test("single-select: another group replaces the previous one, same group deselects", () => {
  assert.deepEqual(toggleSingleGroup([], "O+"), ["O+"]);
  assert.deepEqual(toggleSingleGroup(["O+"], "A-"), ["A-"]);
  assert.deepEqual(toggleSingleGroup(["O+"], "O+"), []);
  assert.deepEqual(toggleSingleGroup(null, "B+"), ["B+"]);
});

test("single-select is enforced in the data, not just the chips", () => {
  assert.deepEqual(singleGroupList(["O+", "A-"]), ["A-"]);
  assert.deepEqual(singleGroupList([]), []);
  const f = { ...EMPTY_FILTERS, bloodGroups: ["O+", "B+"] };
  assert.deepEqual(normalizeFilters(f).bloodGroups, ["B+"]);
  assert.equal(normalizeFilters({ ...EMPTY_FILTERS, bloodGroups: ["O+"] }).bloodGroups.length, 1);
  // The API receives exactly one group and a 10-donor page.
  const params = buildNearbyParams(f, "cur");
  assert.equal(params.bloodType, "B+");
  assert.equal(params.limit, 10);
  assert.equal(params.cursor, "cur");
});

test("Sort by Seekability changes the list identity and is sent to the API; distance is the default", () => {
  const base = { ...EMPTY_FILTERS, bloodGroups: ["A+"], userLocation: loc, maxDistanceKm: 12 };
  assert.equal(donorQueryKey({ ...base, sortBy: "distance" }), donorQueryKey(base));
  assert.notEqual(donorQueryKey({ ...base, sortBy: "seekability" }), donorQueryKey(base));
  assert.equal(buildNearbyParams(base).sortBy, undefined);
  assert.equal(buildNearbyParams({ ...base, sortBy: "distance" }).sortBy, undefined);
  assert.equal(buildNearbyParams({ ...base, sortBy: "seekability" }).sortBy, "seekability");
});
