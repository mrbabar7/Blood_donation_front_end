// Run: npx tsx --test tests/lifecycleAppointmentModel.test.mjs
// Appointment Request display rules (UI/UX I; FD 10): date picker, key times, timeline,
// card lines and the single-unit / multi-unit donor offers.
import test from "node:test";
import assert from "node:assert/strict";
import * as a from "../src/utils/lifecycleAppointmentModel.ts";
import * as m from "../src/utils/lifecycleCardModel.ts";

const H = 3600 * 1000;
const NOW = Date.parse("2026-01-05T04:00:00Z"); // 5 Jan 09:00 PKT

test("times: cutoff 00:00 PKT at the start of the date, Choose 48h before, date end 24h after", () => {
  const t = a.appointmentTimes("2026-01-09");
  assert.equal(new Date(t.cutoff).toISOString(), "2026-01-08T19:00:00.000Z");
  assert.equal(t.chooseOpensAt, t.cutoff - 48 * H);
  assert.equal(t.dateEnd, t.cutoff + 24 * H);
  assert.equal(a.apptOpen(t.cutoff, t.cutoff - 7 * H), true);
  assert.equal(a.apptOpen(t.cutoff, t.cutoff - 6 * H), false);
});

test("calendar: today is past, a date within 6h of its cutoff is too soon, later dates are open", () => {
  // 5 Jan 20:00 PKT: 5 Jan has started (past); 6 Jan starts in 4h (too soon); 7 Jan open
  const late = Date.parse("2026-01-05T15:00:00Z");
  const state = (k) => a.appointmentDayState(k, late);
  assert.equal(state("2026-01-04"), "past", "before today: crossed out");
  assert.equal(state("2026-01-05"), "too_soon", "today has started: Simple Request instead");
  assert.equal(state("2026-01-06"), "too_soon", "within 6 hours of its cutoff");
  assert.equal(state("2026-01-07"), "open");
  assert.equal(a.appointmentDayState("2026-01-06", NOW), "open");
  assert.equal(a.lastAppointmentMonth(NOW), "2027-01");
  assert.equal(a.firstOpenDay(late), "2026-01-07");
  assert.equal(a.firstOpenDay(NOW), "2026-01-06");
});

test("timeline: three zones in order and where now sits", () => {
  const t = a.appointmentTimes("2026-01-09");
  const z = a.timeline(t, NOW, NOW);
  assert.ok(Math.abs(z.waiting + z.choose + z.date - 1) < 1e-9);
  assert.equal(z.now, 0);
  assert.ok(z.choose > z.date);
  assert.deepEqual(a.keyTimes("2026-01-09").map((k) => k.key), ["lc2ApptChooseOpens", "lc2ApptCutoff", "lc2ApptDateEnds"]);
});

const appt = (over = {}) => ({
  id: "c1", engine: "v2", role: "seeker", method: "appointment", requestId: "r1", unitId: "u1", bloodGroup: "O+",
  stage: "accepted", label: null, holdReasons: [], final: null, deadline: null, validity: null, allowedActions: [],
  chatState: "open", version: 1, createdAt: null, acceptedAt: null, contactShared: false,
  seeker: { id: "s", name: "Ali", phone: "" }, location: { province: "", city: "", addressLine: "" }, donor: { id: "d" },
  appointment: { date: "2026-01-09", cutoff: new Date(a.appointmentTimes("2026-01-09").cutoff).toISOString(), chooseOpensAt: "", dateEnd: new Date(a.appointmentTimes("2026-01-09").dateEnd).toISOString(), multiUnit: false, unitNumber: null, unitsTotal: 1 },
  ...over,
});

test("card: Choose countdowns, reasons and endings", () => {
  const c = appt({ role: "donor", deadline: { kind: "choose_opens", at: new Date(NOW + 30 * H).toISOString(), pktTime: "00:00", pktDate: "2026-01-07", remainingMs: 30 * H } });
  assert.equal(m.countdown(c, NOW).whatKey, "lc2CdChooseOpens");
  assert.equal(m.countdown(appt({ deadline: { kind: "cutoff", at: new Date(NOW + 5 * H).toISOString(), pktTime: "00:00", pktDate: "2026-01-09", remainingMs: 5 * H } }), NOW).whatKey, "lc2CdChoosingCloses");
  assert.equal(m.disabledReasonKey({ action: "choose", enabled: false, reason: "CHOOSE_NOT_OPEN" }), "lc2WhyChooseNotOpen");
  assert.equal(m.errorKey("APPOINTMENT_TOO_SOON"), "lc2ErrAppointmentTooSoon");
  assert.equal(m.nextLineKey(appt({ stage: null, final: { status: "appointment_date_passed", at: null, by: "system" } })), "lc2NextApptDatePassed");
  assert.equal(m.nextLineKey(appt({ stage: null, final: { status: "appointment_window_closed", at: null, by: "system" } })), "lc2NextApptNewRequest");
});

test("Add Another Donor on a single-unit appointment (not within 6h); never on a multi-unit card", () => {
  const far = appt({ stage: "pending", appointment: { ...appt().appointment, cutoff: new Date(Date.now() + 48 * H).toISOString() } });
  assert.equal(m.addDonorOffer(far), "add");
  const near = appt({ stage: "pending", appointment: { ...appt().appointment, cutoff: new Date(Date.now() + 5 * H).toISOString() } });
  assert.equal(m.addDonorOffer(near), null);
  const multi = appt({ stage: "pending", appointment: { ...far.appointment, multiUnit: true, unitNumber: 2, unitsTotal: 3 } });
  assert.equal(m.addDonorOffer(multi), null);
  assert.deepEqual(m.appointmentUnitLine(multi), { unit: 2, total: 3 });
  assert.equal(m.appointmentUnitLine(far), null);
});
