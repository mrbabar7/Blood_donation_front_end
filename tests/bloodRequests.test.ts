// Run: node --experimental-strip-types --import ./tests/mocks/location/register.mjs --test tests/bloodRequests.test.ts
import test from "node:test";
import assert from "node:assert/strict";
// @ts-ignore TS5097: node runs the .ts files directly
import { MY_ENDING, MY_STATUS, STAFF_STATUS, askPayload, dayAndTime, extendChoices, holdChoices, lastDay, leftText, oldestWaiting, spanText, spanView, staffMark, statusPill, timeLeft, trackSteps, unitsFrom, waitedFor } from "../src/organizations/bloodRequests.ts";

const NOW = Date.parse("2026-12-26T10:00:00Z");
const at = (min: number) => new Date(NOW + min * 60000).toISOString();
const form = { bloodGroup: "O+", component: "red_cells", units: 2, urgency: "urgent", neededOn: "", contactPhone: " 0300 1234567 ", contactName: " Sana ", hospital: "" };

test("every status has words for both sides, and an unknown one doesn't break the page", () => {
  assert.equal(Object.keys(STAFF_STATUS).length, 10);
  assert.deepEqual(Object.keys(STAFF_STATUS).sort(), Object.keys(MY_STATUS).sort());
  assert.deepEqual(Object.keys(MY_ENDING).sort(), ["cancelled", "collected", "not_answered", "not_collected", "not_provided"]);
  assert.equal(statusPill("mine", "held").labelKey, "brHeldForYou");
  assert.equal(statusPill("staff", "from_the_future").labelKey, "actOther");
});

test("the time left never promises more than there is", () => {
  assert.deepEqual(timeLeft(at(0), NOW), { key: "brTimeUp", n: 0, soon: true });
  assert.deepEqual(timeLeft(at(59), NOW), { key: "brMinutesLeft", n: 59, soon: true });
  assert.deepEqual(timeLeft(at(119), NOW), { key: "brHoursLeft", n: 1, soon: false });
  assert.deepEqual(timeLeft(at(49 * 60), NOW), { key: "brDaysLeft", n: 2, soon: false });
  assert.equal(timeLeft(null), null);
});

test("staff see a short mark and how long a request has waited", () => {
  assert.deepEqual(staffMark("sent"), { labelKey: "brTabWaiting", tone: "amber" });
  assert.equal(staffMark("ready").tone, "good");
  assert.equal(staffMark("not_answered").labelKey, "brTabClosed");
  assert.equal(staffMark("from_the_future").labelKey, "brTabClosed");
  assert.deepEqual(waitedFor(at(0), NOW), { key: "brMinutesLeft", n: 1 });
  assert.deepEqual(waitedFor(at(-12), NOW), { key: "brMinutesLeft", n: 12 });
  assert.deepEqual(waitedFor(at(-125), NOW), { key: "brHoursLeft", n: 2 });
  assert.deepEqual(waitedFor(at(-3 * 1440), NOW), { key: "brDaysLeft", n: 3 });
  assert.equal(waitedFor(null), null);
});

test("hold and extension times stay within the bank's limits", () => {
  assert.deepEqual(holdChoices(90, 240), [30, 60, 90, 120, 240]);
  assert.deepEqual(extendChoices({ heldAt: at(-60), holdUntil: at(60) }, 1440, NOW), [120, 240, 360, 720], "later than now, and at most 24 hours since it was held");
  assert.deepEqual(extendChoices({ heldAt: at(-1440), holdUntil: at(5) }, 1440, NOW), []);
  assert.deepEqual([spanView(30), spanView(360)], [{ key: "brSpanMinutes", n: 30 }, { key: "brSpanHours", n: 6 }]);
});

test("a request is checked before it is sent", () => {
  const ok = askPayload(form, "b1", "2026-12-26");
  assert.deepEqual(ok.errors, {});
  assert.deepEqual(ok.payload, { branchId: "b1", bloodGroup: "O+", component: "red_cells", units: 2, urgency: "urgent", contactPhone: "0300 1234567", contactName: "Sana", hospital: "", consent: true });
  const empty = askPayload({ ...form, bloodGroup: "", component: "", urgency: "", contactPhone: "12" }, "b1", "2026-12-26").errors;
  assert.deepEqual(Object.keys(empty).sort(), ["bloodGroup", "component", "contactPhone", "urgency"]);
  const planned = (neededOn: string) => askPayload({ ...form, urgency: "planned", neededOn }, "b1", "2026-12-26");
  assert.equal(planned("2026-12-25").errors.neededOn, "brDateRange");
  assert.equal(planned("2027-01-26").errors.neededOn, "brDateRange");
  assert.equal(planned(lastDay("2026-12-26")).payload.neededOn, "2027-01-25");
});

test("the oldest waiting request, and an average time in words", () => {
  assert.equal(oldestWaiting([]), null);
  assert.equal(oldestWaiting([{ sentAt: at(-5) }, { sentAt: at(-40) }, { sentAt: at(-10) }]), at(-40));
  const t = (key: string, vars?: Record<string, number>) => `${vars?.n}${key === "brSpanHours" ? "h" : "m"}`;
  assert.deepEqual([0, 45, 60, 130].map((m) => spanText(m, t)), ["0m", "45m", "1h", "2h 10m"]);
});

test("the time left in words, to the minute", () => {
  const t = (key: string, vars?: Record<string, number>) => `${key.slice(2)}:${vars?.n}`;
  assert.deepEqual(leftText(at(192), t, NOW), { text: "SpanHours:3 SpanMinutes:12", over: false });
  assert.deepEqual(leftText(at(-1), t, NOW), { text: "TimeUp:0", over: true });
  assert.deepEqual(leftText(at(50 * 60), t, NOW), { text: "DaysLeft:2", over: false });
  assert.equal(leftText(null, t, NOW), null);
});

test("days and times are Pakistan's, whatever the phone is set to", () => {
  assert.deepEqual(dayAndTime("2026-12-26T19:30:00Z"), { day: "2026-12-27", time: "12:30 AM" });
  assert.equal(dayAndTime(""), null);
});

test("units from a link are always a number the form takes", () => {
  assert.deepEqual([undefined, "3", "0", "x", "99", "2.7"].map(unitsFrom), [1, 3, 1, 1, 20, 2]);
});

test("the steps of a request, from sent to collected or to how it ended", () => {
  const base = { status: "sent", stage: "request", sentAt: at(0), openedAt: null as string | null, closedAt: null as string | null, history: [{ type: "sent", at: at(0) }] };
  const view = (r: typeof base) => trackSteps(r).map((s) => `${s.key}:${s.state}`);
  assert.deepEqual(view(base), ["brTrackSent:done", "brTrackChecking:now", "brTrackHeld:next", "brTrackReadyThen:next"]);
  assert.equal(trackSteps(base)[1].hint, "brNotSeen");
  assert.equal(trackSteps({ ...base, status: "checking", openedAt: at(3) })[1].seenAt, at(3));
  const held = { ...base, status: "held", stage: "reservation", history: [...base.history, { type: "held", at: at(5) }] };
  assert.deepEqual(view(held), ["brTrackSent:done", "brTrackHeldBy:done", "brReady:next", "brCollected:next"]);
  const ready = { ...held, status: "ready", history: [...held.history, { type: "ready", at: at(9) }] };
  assert.equal(trackSteps(ready)[2].at, at(9));
  // Bags were changed after "ready": the bank has to say it again.
  assert.equal(trackSteps({ ...ready, status: "held" })[2].state, "next");
  assert.deepEqual(view({ ...ready, status: "collected", stage: "closed", closedAt: at(20) }).slice(-2), ["brReady:done", "brCollected:done"]);
  const no = { ...base, status: "not_provided", stage: "closed", openedAt: at(3), closedAt: at(4), history: [...base.history, { type: "declined", at: at(4) }] };
  assert.deepEqual(view(no), ["brTrackSent:done", "brStepOpened:done", "brStepDeclined:now"]);
  assert.deepEqual(view({ ...no, history: [{ type: "from_the_future", at: at(4) }] }).slice(-1), ["brNotProvided:now"]);
});
