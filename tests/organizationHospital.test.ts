// Run with:  node --experimental-strip-types --test tests/organizationHospital.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  BEDS,
  DEPARTMENTS,
  SERVICES,
  SERVICE_BED,
  availabilityKey,
  bedKey,
  bedRows,
  bedsStale,
  bedsToSend,
  canAsk,
  careCancelKey,
  careDeclineKey,
  careHistoryKey,
  careMeta,
  careStatusKey,
  catalogueMode,
  departmentKey,
  feeText,
  modeKey,
  pkDay,
  pkInstant,
  rupees,
  serviceKey,
  windowKey,
  // @ts-ignore TS5097: node runs the .ts file directly
} from "../src/organizations/hospital.ts";
// @ts-ignore TS5097
import { CARE_FILTERS, careFilterLabel, careFilterParams } from "../src/organizations/hospitalFilters.ts";
// @ts-ignore TS5097
import { alertView, activityView, roleLabelKey } from "../src/organizations/workspace.ts";
import { readFileSync } from "node:fs";

const source = String(readFileSync("src/i18n/organizationTranslations.ts", "utf8"));
const enBlock = source.slice(source.indexOf("const en = {"), source.indexOf("\n};", source.indexOf("const en = {")));
const urBlock = source.slice(source.indexOf("const ur:"), source.indexOf("\n};", source.indexOf("const ur:")));
const keysOf = (block: string) => new Set([...block.matchAll(/^\s{2}([a-zA-Z0-9_]+):/gm)].map((m) => m[1]));
const en = keysOf(enBlock);
const ur = keysOf(urBlock);

test("catalogue keys exist in English and Urdu", () => {
  const keys = [
    ...DEPARTMENTS.map(departmentKey),
    ...SERVICES.map(serviceKey),
    ...BEDS.map(bedKey),
    ...BEDS.map((b: string) => `freeBed_${b}`),
    ...["pending", "accepted", "answered", "completed", "no_show", "declined", "cancelled", "expired"].map(careStatusKey),
    ...["fully_booked", "not_available", "needs_referral", "outside_scope", "not_reachable", "duplicate", "other"].map(careDeclineKey),
    ...["not_needed", "went_elsewhere", "took_too_long", "other"].map(careCancelKey),
    ...["morning", "afternoon", "evening", "any"].map(windowKey),
    ...["appointment", "bed", "enquiry", "emergency"].map(modeKey),
    ...["available", "limited", "unavailable"].map(availabilityKey),
    ...CARE_FILTERS.map(careFilterLabel),
    "relation_self", "relation_family", "relation_other", "sex_female", "sex_male", "sex_other",
  ].filter(Boolean) as string[];
  for (const k of keys) {
    assert.ok(en.has(k), `missing English ${k}`);
    assert.ok(ur.has(k), `missing Urdu ${k}`);
  }
});

test("'other' departments and services show the hospital's own name", () => {
  assert.equal(departmentKey("other"), null);
  assert.equal(serviceKey("other"), null);
  assert.equal(departmentKey("made_up"), null);
  assert.equal(departmentKey("cardiology"), "dept_cardiology");
  assert.equal(serviceKey("mri"), "svc_mri");
});

test("unknown values fall back to safe keys", () => {
  assert.equal(bedKey("spaceship"), "bed_general");
  assert.equal(careStatusKey("weird"), "careStatus_pending");
  assert.equal(careDeclineKey("weird"), "careDecline_other");
  assert.equal(windowKey("night"), "window_any");
});

test("service modes match the server's catalogue", () => {
  assert.equal(catalogueMode("emergency_care"), "emergency");
  assert.equal(catalogueMode("delivery"), "enquiry");
  assert.equal(catalogueMode("icu_bed"), "bed");
  assert.equal(catalogueMode("mri"), "appointment");
  assert.equal(SERVICE_BED.ventilator, "ventilator");
});

test("a patient can ask only when the service is open in the app", () => {
  assert.equal(canAsk({ mode: "appointment", accepting: true, availability: "available" }), true);
  assert.equal(canAsk({ mode: "appointment", accepting: true, availability: "limited" }), true);
  assert.equal(canAsk({ mode: "appointment", accepting: true, availability: "unavailable" }), false);
  assert.equal(canAsk({ mode: "appointment", accepting: false, availability: "available" }), false);
  assert.equal(canAsk({ mode: "emergency", accepting: true, availability: "available" }), false);
});

test("fees read as one price, a range, from or up to", () => {
  assert.equal(feeText({ feeMin: null, feeMax: null }), null);
  assert.deepEqual(feeText({ feeMin: 1500, feeMax: 1500 }), { key: "feeExact", vars: { min: "1,500" } });
  assert.deepEqual(feeText({ feeMin: 1000, feeMax: 25000 }), { key: "feeRange", vars: { min: "1,000", max: "25,000" } });
  assert.deepEqual(feeText({ feeMin: 800, feeMax: null }), { key: "feeFrom", vars: { min: "800" } });
  assert.deepEqual(feeText({ feeMin: null, feeMax: 120000 }), { key: "feeUpTo", vars: { max: "120,000" } });
  assert.equal(rupees(1234567), "1,234,567");
});

test("bed counts are out of date when missing or older than the limit", () => {
  const now = Date.parse("2026-12-22T12:00:00Z");
  assert.equal(bedsStale(null, 12, now), true);
  assert.equal(bedsStale("2026-12-22T01:00:00Z", 12, now), false);
  assert.equal(bedsStale("2026-12-21T23:00:00Z", 12, now), true);
  assert.equal(bedsStale("not a date", 12, now), true);
});

test("Pakistan dates and times", () => {
  // 20:00 UTC is already the next day in Pakistan (UTC+5).
  assert.equal(pkDay(0, Date.parse("2026-12-22T20:00:00Z")), "2026-12-23");
  assert.equal(pkDay(1, Date.parse("2026-12-22T10:00:00Z")), "2026-12-23");
  assert.equal(pkInstant("2026-12-24", "14:30")?.toISOString(), "2026-12-24T09:30:00.000Z");
  assert.equal(pkInstant("2026-12-24", "9:05")?.toISOString(), "2026-12-24T04:05:00.000Z");
  assert.equal(pkInstant("2026-12-24", "24:00"), null);
  assert.equal(pkInstant("24-12-2026", "10:00"), null);
  assert.equal(pkInstant("2026-12-24", ""), null);
});

test("bed form rows and what is sent", () => {
  const rows: any[] = bedRows([{ kind: "icu", total: 10, free: 2 }]);
  assert.equal(rows.length, BEDS.length);
  assert.deepEqual(rows.find((r: { kind: string }) => r.kind === "icu"), { kind: "icu", total: "10", free: "2" });
  assert.deepEqual(bedsToSend(rows), { beds: [{ kind: "icu", total: 10, free: 2 }] });
  const edited: any[] = rows.map((r: { kind: string; total: string; free: string }) => (r.kind === "general" ? { ...r, total: "40", free: "" } : r));
  assert.deepEqual(bedsToSend(edited), { beds: [{ kind: "general", total: 40, free: 0 }, { kind: "icu", total: 10, free: 2 }] });
  assert.deepEqual(bedsToSend(rows.map((r: { kind: string }) => (r.kind === "icu" ? { ...r, total: "2", free: "3" } : r)) as any[]), { error: "freeMoreThanTotal", kind: "icu" });
  assert.deepEqual(bedsToSend(rows.map((r: { kind: string }) => (r.kind === "icu" ? { ...r, total: "2.5", free: "1" } : r)) as any[]), { error: "enterWholeNumbers", kind: "icu" });
  assert.deepEqual(bedsToSend(rows.map((r: { kind: string }) => (r.kind === "icu" ? { ...r, total: "-1", free: "0" } : r)) as any[]), { error: "enterWholeNumbers", kind: "icu" });
});

test("request history and status pills", () => {
  assert.equal(careHistoryKey({ status: "pending", by: "requester" }), "chRequested");
  assert.equal(careHistoryKey({ status: "cancelled", by: "requester" }), "chCancelledRequester");
  assert.equal(careHistoryKey({ status: "cancelled", by: "system" }), "chCancelledSystem");
  assert.equal(careHistoryKey({ status: "cancelled", by: "staff" }), "chCancelledStaff");
  assert.equal(careHistoryKey({ status: "accepted", by: "staff" }), "careStatus_accepted");
  assert.equal(careMeta("pending").kind, "warn");
  assert.equal(careMeta("completed").kind, "ok");
  assert.equal(careMeta("cancelled").kind, "neutral");
});

test("directory filters map to server parameters", () => {
  assert.deepEqual(careFilterParams("bed:icu"), { bed: "icu" });
  assert.deepEqual(careFilterParams("service:mri"), { service: "mri" });
  assert.deepEqual(careFilterParams("nonsense"), {});
  assert.equal(careFilterLabel("bed:nicu"), "freeBed_nicu");
});

test("hospital dashboard alerts, activity and roles have text", () => {
  const codes = ["CARE_REQUESTS_WAITING", "NO_DEPARTMENTS", "NO_SERVICES", "BEDS_NOT_REPORTED", "BEDS_STALE", "NO_SERVICE_ACCEPTING"];
  for (const code of codes) {
    const v = alertView({ code, data: { count: 2 } });
    assert.notEqual(v.textKey, "alertOther", code);
    assert.ok(en.has(v.textKey) && ur.has(v.textKey), v.textKey);
  }
  assert.equal(alertView({ code: "CARE_REQUESTS_WAITING", data: { count: 3, beds: 1 } }).textKey, "alertCareWaitingBeds");
  assert.equal(alertView({ code: "BEDS_STALE", data: { count: 1, hours: 12 } }).action, "beds");
  const types = ["department_added", "service_availability", "beds_reported", "care_request_received", "care_request_accepted", "care_request_no_show"];
  for (const type of types) {
    const v = activityView({ type, actorName: "Sana", data: { name: "MRI", service: "MRI", free: 4 } });
    assert.notEqual(v.textKey, "actOther", type);
    assert.ok(en.has(v.textKey) && ur.has(v.textKey), v.textKey);
  }
  assert.equal(roleLabelKey("coordinator"), "roleCoordinator");
  assert.equal(roleLabelKey("reception"), "roleReception");
  for (const k of ["roleCoordinatorDesc", "roleReceptionDesc"]) assert.ok(en.has(k) && ur.has(k));
});

test("every Amb wording has a hospital wording too", () => {
  for (const k of en) if (k.endsWith("Amb")) assert.ok(en.has(k.replace(/Amb$/, "Hosp")), `missing ${k.replace(/Amb$/, "Hosp")}`);
});
