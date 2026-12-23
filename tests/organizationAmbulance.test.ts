// Run with:  node --experimental-strip-types --test tests/organizationAmbulance.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  clock,
  conditionKey,
  distanceKm,
  driverBlockKey,
  kindKey,
  minutesBetween,
  nextActionKey,
  plateInput,
  secondsLeft,
  shouldTrack,
  tripHistoryKey,
  tripMeta,
  tripStatusKey,
  vehicleBlockKey,
  vehicleMeta,
  // @ts-ignore TS5097: node runs the .ts file directly
} from "../src/organizations/ambulance.ts";
// @ts-ignore TS5097
import { alertView, activityView, roleLabelKey } from "../src/organizations/workspace.ts";

test("text keys for vehicles, trips and conditions, with safe fallbacks", () => {
  assert.equal(kindKey("als"), "kindAls");
  assert.equal(kindKey("rocket"), "kindBls");
  assert.equal(conditionKey("cardiac"), "condCardiac");
  assert.equal(conditionKey("?"), "condOther");
  assert.equal(tripStatusKey("en_route"), "tripEnRoute");
  assert.equal(nextActionKey("transporting"), "actPatientOnBoard");
  assert.equal(vehicleBlockKey(""), null);
  assert.equal(vehicleBlockKey("NOT_CHECKED"), "blockNotChecked");
  assert.equal(driverBlockKey("LICENCE_EXPIRED"), "blockLicenceExpired");
  assert.equal(roleLabelKey("dispatcher"), "roleDispatcher");
  assert.equal(roleLabelKey("driver"), "roleDriver");
});

test("trip and vehicle pills", () => {
  assert.equal(tripMeta("requested").kind, "warn");
  assert.equal(tripMeta("completed").icon, "checkCircle");
  assert.equal(tripMeta("expired").kind, "warn");
  assert.equal(tripMeta("en_route").kind, "ok");
  assert.equal(vehicleMeta({ status: "available", dispatchBlock: "" }).key, "vehReady");
  assert.equal(vehicleMeta({ status: "on_trip", dispatchBlock: "ON_TRIP" }).key, "vehOnTrip");
  assert.equal(vehicleMeta({ status: "available", dispatchBlock: "REGISTRATION_EXPIRED" }).key, "blockRegExpired");
});

test("tracking only while on the way or carrying the patient", () => {
  assert.equal(shouldTrack("assigned"), false);
  assert.equal(shouldTrack("en_route"), true);
  assert.equal(shouldTrack("transporting"), true);
  assert.equal(shouldTrack("completed"), false);
  assert.equal(shouldTrack(null), false);
});

test("countdown, minutes and distance", () => {
  const now = Date.parse("2026-12-22T10:00:00Z");
  assert.equal(secondsLeft("2026-12-22T10:05:30Z", now), 330);
  assert.equal(secondsLeft("2026-12-22T09:00:00Z", now), 0);
  assert.equal(secondsLeft(null, now), 0);
  assert.equal(clock(330), "5:30");
  assert.equal(clock(-3), "0:00");
  assert.equal(minutesBetween("2026-12-22T09:50:00Z", now), 10);
  const km = distanceKm({ lat: 31.5204, lng: 74.3587 }, { lat: 31.5497, lng: 74.3436 });
  assert.ok(km > 3 && km < 4, String(km));
});

test("history lines say who cancelled", () => {
  assert.equal(tripHistoryKey({ status: "cancelled", by: "requester" }), "thCancelledRequester");
  assert.equal(tripHistoryKey({ status: "cancelled", by: "staff" }), "thCancelledStaff");
  assert.equal(tripHistoryKey({ status: "cancelled", by: "system" }), "thCancelledSystem");
  assert.equal(tripHistoryKey({ status: "at_pickup", by: "driver" }), "tripAtPickup");
});

test("plate input keeps letters, digits, spaces and dashes in uppercase", () => {
  assert.equal(plateInput("les-12;34"), "LES-1234");
  assert.equal(plateInput("x".repeat(30)).length, 20);
});

test("ambulance dashboard alerts open the right screen", () => {
  assert.equal(alertView({ code: "TRIPS_WAITING", data: { count: 2 } }).action, "dispatch");
  assert.deepEqual(alertView({ code: "TRIPS_WAITING", data: { count: 2 } }).vars, { n: 2 });
  assert.equal(alertView({ code: "VEHICLE_REGISTRATION_EXPIRED", data: { plates: ["A1", "B2"] } }).vars.plates, "A1, B2");
  assert.equal(alertView({ code: "DRIVER_LICENCE_MISSING", data: { count: 1 } }).action, "drivers");
  assert.equal(alertView({ code: "NO_DRIVERS" }).action, "team");
  assert.equal(activityView({ type: "trip_assigned", actorName: "Ali", data: { plate: "LES-1" } }).vars.plate, "LES-1");
  assert.equal(activityView({ type: "vehicle_verified", data: {} }).textKey, "actVehicleVerified");
});

test("ambulance notification links are known routes", async () => {
  // @ts-ignore TS5097
  const { isKnownRoute } = await import("../src/utils/notificationLinks.ts");
  assert.equal(isKnownRoute("/ambulance-trip/abc"), true);
  assert.equal(isKnownRoute("/organization/dispatch/o1?id=t1"), true);
  assert.equal(isKnownRoute("/organization/drive/o1"), true);
  assert.equal(isKnownRoute("/ambulance-tripsX"), false);
});
