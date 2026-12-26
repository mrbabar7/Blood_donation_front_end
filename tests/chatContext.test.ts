// Run with:  node --experimental-strip-types --import ./tests/mocks/chat/register.mjs --test tests/chatContext.test.ts
// What the conversation says about itself: roles, type, status, countdown, suggestions.
import test from "node:test";
import assert from "node:assert/strict";
import { contextView, requestRoute, rowLabel, rowStatus, stepText, suggestionsFor } from "../src/chat/context.ts";
import { chatTextIn } from "../src/i18n/chatTranslations.ts";

const H = 3600 * 1000;
const NOW = Date.UTC(2026, 11, 22, 4, 0, 0); // 09:00 in Pakistan
const at = (h: number) => new Date(NOW + h * H).toISOString();
const plain = (s: string) => s.replace(/[\u2066\u2069]/g, "");
const en = (k: string, v?: any) => chatTextIn("en", k, v);
const ur = (k: string, v?: any) => chatTextIn("ur", k, v);

const card = (over: any = {}) => ({
  id: "c".repeat(24), engine: "v2", role: "seeker", method: "simple", requestId: "r1", unitId: "u1", bloodGroup: "O+", stage: "accepted", label: null, holdReasons: [], final: null,
  deadline: { kind: "t2", at: at(5), pktTime: "2:00 PM", pktDate: "2026-12-22", remainingMs: 5 * H }, validity: { hours: 24, unlimited: false }, chatState: "open", version: 1,
  createdAt: at(-3), acceptedAt: at(-1), contactShared: true, seeker: { id: "s", name: "Ali" }, donor: { id: "d", name: "Sana" }, location: { province: "Punjab", city: "Lahore", addressLine: "" }, appointment: null, paused: null, ...over,
});
const request = (over: any = {}, conv: any = {}) =>
  ({ key: `r_${"c".repeat(24)}`, kind: "blood_request", me: { userId: "s", name: "Ali", role: "seeker" }, other: { userId: "d", name: "Sana", role: "donor", presence: null }, access: { read: true, write: true, block: null },
    context: { type: "request", reference: "7F3K2A", card: card(over), unitsTotal: 2, unitNumber: 1, campaign: null, timeline: [] }, ...conv }) as any;
const service = (kind: string, status: string, over: any = {}, key = "s_1") =>
  ({ key, kind, me: { userId: "s", name: "Ali", role: "requester" }, other: { userId: null, name: "City Blood Bank", role: "bloodbank", presence: null }, access: { read: true, write: true, block: null },
    context: { type: "service", reference: "AB12", organization: { name: "City Blood Bank" }, branch: { name: "Main", city: "Lahore" }, status, open: true, endedAt: null, title: "O+ blood, 2 units", summary: {}, path: "", timeline: [], ...over } }) as any;

test("the opening sentence names the other person's role and the request, from my side of it", () => {
  assert.equal(contextView(request(), NOW, en, "en").intro, "You are chatting with this Donor regarding your Simple Request.");
  const donor = request({ role: "donor", method: "streak" }, { me: { userId: "d", name: "Sana", role: "donor" }, other: { userId: "s", name: "Ali", role: "seeker", presence: null } });
  assert.equal(contextView(donor, NOW, en, "en").intro, "You are chatting with this Seeker regarding their Streak Request.");
  assert.equal(contextView(donor, NOW, en, "en").title, "Seeker · Streak Request");
  assert.match(contextView(request(), NOW, ur, "ur").intro, /عطیہ دہندہ/);
});

test("details: reference, units, blood group, times", () => {
  const facts = Object.fromEntries(contextView(request(), NOW, en, "en").facts.map((f) => [f.label, f.value]));
  assert.equal(facts["You are"], "Seeker");
  assert.equal(plain(facts["Request ID"]), "#7F3K2A");
  assert.equal(facts.Units, "Unit 1 of 2");
  assert.equal(facts["Blood group"], "O+");
  assert.equal(facts.Accepted, "22 Dec, 8:00 AM");
  assert.equal(facts["Campaign deadline"], undefined);
});

test("a running deadline is counted down and refreshes the chat when it passes", () => {
  const v = contextView(request(), NOW, en, "en");
  assert.match(v.timer!.text, /5h left/);
  assert.equal(v.refreshAt, NOW + 5 * H);
});

test("never a countdown on a passed, held or finished request", () => {
  const passed = contextView(request(), NOW + 6 * H, en, "en");
  assert.equal(passed.timer!.text, "Time is up. Updating the status…");
  assert.equal(passed.refreshAt, null, "no reload loop");
  const held = contextView(request({ holdReasons: ["donor_busy"], paused: { remainingMs: 2 * H } }), NOW, en, "en");
  assert.equal(held.status.text, "On hold");
  assert.equal(held.timer!.text, "On hold · 2h kept");
  assert.equal(held.refreshAt, null);
  for (const status of ["expired", "cancelled_by_seeker", "completed_seeker_confirmed"]) {
    const v = contextView(request({ stage: null, deadline: null, final: { status, at: at(-0.5) } }), NOW, en, "en");
    assert.equal(v.timer, null, status);
    assert.equal(v.ended, true);
    assert.equal(v.intro, "This chat was with a Donor about your Simple Request, which has ended.");
    assert.ok(v.facts.some((f) => f.label === "Ended"));
    assert.doesNotMatch(v.status.text, /lc2/, "a real status text");
  }
});

test("campaign and appointment deadlines are shown", () => {
  const c = request({ method: "streak" });
  c.context.campaign = { status: "active", deadline: at(30), unlimited: false, decisionDueAt: null };
  const value = (conv: any, label: string) => contextView(conv, NOW, en, "en").facts.find((f) => f.label === label)?.value;
  assert.equal(value(c, "Campaign deadline"), "23 Dec, 3:00 PM");
  c.context.campaign = { status: "active", deadline: null, unlimited: true, decisionDueAt: null };
  assert.equal(value(c, "Campaign deadline"), "No deadline");
  const a = request({ method: "appointment", appointment: { date: "2026-12-25", chooseOpensAt: at(40) } });
  assert.equal(value(a, "Appointment"), "Fri 25 Dec");
});

test("service chats show their own request, for the person and for the staff", () => {
  const v = contextView(service("bloodbank_request", "held", { summary: { holdUntil: at(4) } }), NOW, en, "en");
  assert.equal(plain(v.title), "Blood bank · O+ blood, 2 units");
  assert.equal(v.intro, "You are chatting with City Blood Bank about your Blood request.");
  assert.match(v.timer!.text, /Held until 22 Dec, 1:00 PM/);
  assert.equal(v.status.text, "Held for you");
  const staff = contextView(service("bloodbank_request", "held", {}, "o_1"), NOW, en, "en");
  assert.equal(staff.intro, "You are answering as City Blood Bank about this person's Blood request.");
  assert.equal(staff.status.text, "Held, not ready yet");
  const ended = contextView(service("bloodbank_request", "not_collected", { open: false, summary: { holdUntil: at(-4) } }), NOW, en, "en");
  assert.equal(ended.timer, null);
});

test("suggestions follow the role and the step, and go once sent or when nothing can be sent", () => {
  const seeker = suggestionsFor(request(), [], NOW, en, "en");
  assert.ok(seeker.includes("Thank you for accepting. When can you come?"));
  const donor = suggestionsFor(request({ role: "donor", stage: "arrangement_confirmed" }, { me: { userId: "d", role: "donor" } }), [], NOW, en, "en");
  assert.ok(donor.includes("I'm on my way.") && !donor.some((s) => seeker.includes(s)));
  const sent = [{ from: "me", text: seeker[0] }] as any;
  assert.ok(!suggestionsFor(request(), sent, NOW, en, "en").includes(seeker[0]));
  assert.deepEqual(suggestionsFor(request({}, { access: { read: true, write: false, block: "ENDED" } }), [], NOW, en, "en"), []);
  // Days before an appointment nobody is on the way yet
  const early = suggestionsFor(request({ stage: "arrangement_confirmed", method: "appointment", appointment: { date: "2026-12-25", chooseOpensAt: at(-1) } }), [], NOW, en, "en");
  assert.ok(early.includes("See you on Fri 25 Dec."));
  assert.ok(!early.includes("Have you left for the hospital?"));
  const org = suggestionsFor(service("ambulance_trip", "accepted", {}, "o_1"), [], NOW, ur, "ur");
  assert.ok(org.length && org.every((s) => /[\u0600-\u06FF]/.test(s)));
});

test("every step and status of a request has a text in both languages", () => {
  for (const s of ["accepted", "seeker_selected", "arrangement_confirmed", "donation_started", "needs_attention", "selection_cancelled", "start_extended", "date_changed", "expired", "completed_admin_verified", "ended_by_seeker", "withdrawn"])
    for (const t of [en, ur]) assert.doesNotMatch(stepText(request(), s, t), /^(lc2|chat)|_/, s);
});

test("the list names role, type and status; the button opens the exact request", () => {
  const row = { key: "r_1", kind: "blood_request", other: { role: "donor" }, request: { method: "simple", stage: "accepted", holdReasons: [], final: null }, service: null } as any;
  assert.equal(`${rowLabel(row, en)} · ${rowStatus(row, en)!.text}`, "Donor · Simple Request · Accepted");
  assert.deepEqual(requestRoute(request()), { pathname: "/lifecycle/card/[cardId]", params: { cardId: "c".repeat(24) } });
});
