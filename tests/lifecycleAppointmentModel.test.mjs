// Run: npx tsx --test tests/lifecycleAppointmentModel.test.mjs
// Appointment Request display rules (UI/UX I; FD 10): date picker, key times, timeline,
// card lines and the single-unit / multi-unit donor offers.
import test from "node:test";
import assert from "node:assert/strict";
import * as a from "../src/utils/lifecycleAppointmentModel.ts";
import * as m from "../src/utils/lifecycleCardModel.ts";
import { translations } from "../src/i18n/translations.ts";

const H = 3600 * 1000;
const hasBoth = (k) => !!translations.en[k] && !!translations.ur[k];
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

test("timeline: which zone now is in, and its place on the bar", () => {
  const x = a.appointmentTimes("2026-01-09");
  const from = x.chooseOpensAt - 24 * H;
  const at = (now) => a.timelineNow(x, from, now);
  assert.ok(Math.abs(a.ZONES.reduce((p, q) => p + q, 0) - 1) < 1e-9);
  assert.deepEqual(at(from), { zone: 0, at: 0 });
  assert.equal(at(x.chooseOpensAt).zone, 1, "Choose opens at its exact time");
  assert.ok(Math.abs(at(x.chooseOpensAt + 24 * H).at - (a.ZONES[0] + a.ZONES[1] / 2)) < 1e-9);
  assert.equal(at(x.cutoff).zone, 2);
  assert.deepEqual(at(x.dateEnd), { zone: null, at: 1 });
  assert.equal(a.timelineNow(x, x.chooseOpensAt + 5 * H, x.chooseOpensAt + 5 * H).zone, 1, "sent when Choose was already open");
});

test("key times: four entries in order, each explained in both languages", () => {
  const x = a.appointmentTimes("2026-01-09");
  const k = a.keyTimes("2026-01-09");
  assert.deepEqual(k.map((e) => e.key), ["lc2ApptFromSending", "lc2ApptChooseOpens", "lc2ApptCutoff", "lc2ApptDateEnds"]);
  assert.deepEqual(k.map((e) => e.at), [null, x.chooseOpensAt, x.cutoff, x.dateEnd]);
  for (const e of k) for (const key of [e.key, `${e.key}Body`]) assert.ok(hasBoth(key), key);
});

test("a Unit offers Find, Add, or says why not", () => {
  const cutoff = new Date(NOW + 48 * H).toISOString();
  const offer = (o = {}, u = {}, now = NOW) => a.apptUnitOffer({ multiUnit: false, cutoff, allowed: { findAnother: true }, ...o }, { state: "in_progress", cards: [{ stage: "accepted", holdReasons: [] }], ...u }, now);
  const open = { state: "open", cards: [] };
  assert.equal(offer(), "add", "a single Unit takes several candidates");
  assert.equal(offer({ multiUnit: true }), null, "one card per Unit at a time");
  assert.equal(offer({}, { cards: [{ stage: "arrangement_confirmed", holdReasons: [] }] }), null);
  assert.equal(offer({ multiUnit: true }, open), "find");
  assert.equal(offer({}, open), "find");
  assert.equal(offer({}, { state: "filled", cards: [] }), null);
  assert.equal(offer({ multiUnit: true }, open, NOW + 43 * H), "too_late");
  assert.equal(offer({ multiUnit: true }, open, NOW + 48 * H), "over");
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

test("card: fixed times, the cutoff and Choose opens read as on the board (I.3)", () => {
  const x = appt().appointment;
  const t = (k) => translations.en[k];
  const dl = (kind, at) => ({ kind, at, pktTime: "12:00 AM", pktDate: "", remainingMs: 1 });
  const opens = new Date(Date.parse(x.cutoff) - 48 * H).toISOString();
  const appointment = { ...x, chooseOpensAt: opens };
  const o = m.countdown(appt({ role: "donor", appointment, deadline: dl("choose_opens", opens) }), Date.parse(opens) - 28 * H);
  assert.equal(o.when, "7 Jan, 00:00");
  assert.equal(m.leftText(o, t), "in 1d 4h");
  assert.equal(m.countdown(appt({ appointment, deadline: dl("choose_opens", opens) }), Date.parse(opens) - H).urgent, false);
  const sel = appt({ stage: "seeker_selected", appointment, deadline: dl("t2", x.cutoff) });
  const c = m.countdown(sel, Date.parse(x.cutoff) - 3 * H - 10 * 60000);
  assert.equal(c.when, "9 Jan, 00:00");
  assert.equal(m.leftText(c, t), "3h 10m left (cutoff)");
  assert.equal(m.nextLineKey(sel), "lc2MoveConfirmCutoff");
  assert.equal(m.nextLineKey({ ...sel, deadline: dl("t2", new Date(Date.parse(x.cutoff) - H).toISOString()) }), "lc2MoveConfirm");
  assert.equal(m.countdown(appt({ role: "donor", stage: "arrangement_confirmed", deadline: dl("t3", x.dateEnd) }), NOW).when, "9 Jan, 24:00");
});

test("card: no Unlimited in the decision; accepted before Choose opens; date in the ending", () => {
  const w = appt({ stage: "pending", label: "waiting_for_seeker_decision" });
  assert.equal(m.nextLineKey(w), "lc2MoveApptDecision");
  assert.deepEqual(m.apptNotes(w, NOW), ["lc2ApptNoUnlimited"]);
  const far = { ...w.appointment, cutoff: new Date(Date.now() + 48 * H).toISOString() };
  assert.equal(m.addDonorOffer({ ...w, appointment: far, allowedActions: [{ action: "find_more_donors", enabled: true, reason: null }] }), null, "not offered twice");
  assert.deepEqual(m.apptNotes({ ...w, role: "donor" }, NOW), []);
  const early = appt({ role: "donor", allowedActions: [{ action: "choose", enabled: false, reason: "CHOOSE_NOT_OPEN" }] });
  assert.equal(m.nextLineKey(early), "lc2WaitChooseOpens");
  assert.equal(m.isYourMove(early), false);
  const passed = appt({ stage: null, final: { status: "appointment_date_passed", at: null, by: "system" } });
  assert.match(m.nextLineText(passed, (k) => translations.en[k]), /when 9 Jan ended/);
  assert.match(m.nextLineText(passed, (k) => translations.ur[k], "ur"), /9 جنوری/);
});

test("card held at the cutoff: Donor Busy and Unit Being Arranged have their own text (N-9)", () => {
  const over = { ...appt().appointment, cutoff: new Date(Date.now() - H).toISOString(), dateEnd: new Date(Date.now() + 23 * H).toISOString() };
  const busy = appt({ appointment: over, holdReasons: ["donor_busy"], label: "committed_elsewhere" });
  assert.equal(m.nextLineKey(busy), "lc2ApptHeldAfterCutoff");
  const arranged = appt({ role: "donor", appointment: over, holdReasons: ["unit_being_arranged"] });
  assert.equal(m.nextLineKey(arranged), "lc2ApptHeldUnitAfterCutoff");
  assert.deepEqual(m.apptNotes(arranged, Date.now()), ["lc2ApptNoRelease"]);
  assert.equal(m.heldAfterCutoff(arranged, Date.now()), true);
  assert.equal(m.heldAfterCutoff({ ...arranged, holdReasons: [] }, Date.now()), false);
  for (const k of ["lc2ApptHeldUnitAfterCutoff", "lc2ApptNoRelease", "lc2ApptNoUnlimited", "lc2WaitChooseOpens", "lc2MoveConfirmCutoff", "lc2WaitConfirmCutoff", "lc2ApptClosedAt", "lc2ChooseOpensOn"]) assert.ok(hasBoth(k), k);
});
