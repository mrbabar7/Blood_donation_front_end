// Run: node --experimental-strip-types --import ./tests/mocks/location/register.mjs --test tests/bloodRequests.test.ts
import test from "node:test";
import assert from "node:assert/strict";
// @ts-ignore TS5097: node runs the .ts files directly
import { MY_NEXT, MY_STATUS, STAFF_STATUS, askPayload, extendChoices, holdChoices, oldestWaiting, spanText, spanView, statusPill, timeLeft } from "../src/organizations/bloodRequests.ts";

const NOW = Date.parse("2026-12-26T10:00:00Z");
const at = (min: number) => new Date(NOW + min * 60000).toISOString();
const form = { bloodGroup: "O+", component: "red_cells", units: 2, urgency: "urgent", neededOn: "", contactPhone: " 0300 1234567 ", contactName: " Sana ", hospital: "", consent: true };

test("every status has words for both sides, and an unknown one doesn't break the page", () => {
  assert.equal(Object.keys(STAFF_STATUS).length, 10);
  assert.deepEqual(Object.keys(STAFF_STATUS).sort(), Object.keys(MY_STATUS).sort());
  assert.deepEqual(Object.keys(MY_NEXT).sort(), Object.keys(MY_STATUS).sort());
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
  const empty = askPayload({ ...form, bloodGroup: "", component: "", urgency: "", contactPhone: "12", consent: false }, "b1", "2026-12-26").errors;
  assert.deepEqual(Object.keys(empty).sort(), ["bloodGroup", "component", "consent", "contactPhone", "urgency"]);
  const planned = (neededOn: string) => askPayload({ ...form, urgency: "planned", neededOn }, "b1", "2026-12-26");
  assert.equal(planned("25/12/2026").errors.neededOn, "brDateRange");
  assert.equal(planned("26/01/2027").errors.neededOn, "brDateRange");
  assert.equal(planned("25/01/2027").payload.neededOn, "2027-01-25");
});

test("the oldest waiting request, and an average time in words", () => {
  assert.equal(oldestWaiting([]), null);
  assert.equal(oldestWaiting([{ sentAt: at(-5) }, { sentAt: at(-40) }, { sentAt: at(-10) }]), at(-40));
  const t = (key: string, vars?: Record<string, number>) => `${vars?.n}${key === "brSpanHours" ? "h" : "m"}`;
  assert.deepEqual([0, 45, 60, 130].map((m) => spanText(m, t)), ["0m", "45m", "1h", "2h 10m"]);
});
