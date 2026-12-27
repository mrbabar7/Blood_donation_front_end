// Run: node --experimental-strip-types --import ./tests/mocks/chat/register.mjs --test tests/notificationPlan.test.ts
// Every notification the server sends today opens in the mode it belongs to.
import test from "node:test";
import assert from "node:assert/strict";
// @ts-ignore TS5097: node runs the .ts files directly
import { chatSide, isTab, linkSide, planOpen } from "../src/utils/notificationPlan.ts";
// @ts-ignore TS5097
import { clearPendingNotificationTaps, enqueueNotificationTap, takeNextNotificationTap } from "../src/utils/notificationRouting.ts";

const ID = "a".repeat(24);
const NOTE = "b".repeat(24);
const base = { tab: false, mode: "seeker", role: "seeker", source: "push", deep: false } as const;

test("organization alerts belong to Other Services", () => {
  for (const l of [
    "/(tabs)/services", `/organization/blood-requests/${ID}?id=${ID}&branchId=${ID}`, `/organization/dispatch/${ID}?id=${ID}`, `/organization/drive/${ID}`,
    `/organization/care-requests/${ID}?id=${ID}`, `/organization/fleet/${ID}`, `/organization/request/${ID}`, `/organization/application/${ID}`,
    `/organization/team/${ID}`, `/organization/branches/${ID}`, `/organization/org/${ID}`, `/conversation/${ID}?as=org`,
  ]) assert.equal(linkSide(l), "services", l);
});

test("the requester's own items belong to Donor or Seeker, and general pages to no mode", () => {
  for (const l of [`/blood-request/${ID}`, `/ambulance-trip/${ID}`, `/hospital-request/${ID}`, `/conversation/${ID}`]) assert.equal(linkSide(l), "own", l);
  for (const l of ["/(tabs)/home", "/(tabs)/profile", "/directory/bloodbanks?group=O%2B", `/donor-profile/${ID}`])
    assert.equal(linkSide(l), "personal", l);
  assert.equal(linkSide("/(tabs)/requests"), "seeker");
  assert.equal(linkSide("/(tabs)/requests", "donor"), "donor");
  for (const l of ["/help-center", "/reviews", "/legal/terms"]) assert.equal(linkSide(l), "any", l);
  assert.equal(linkSide("/organizationfoo"), "personal");
  assert.deepEqual([chatSide(`o_${ID}`), chatSide(`r_${ID}`), chatSide(`s_${ID}`), chatSide(null)], ["services", "personal", "own", "personal"]);
});

test("a staff alert switches to Other Services, silently when nothing is open", () => {
  assert.deepEqual(planOpen({ ...base, side: "services" }), { mode: "services", ask: false });
  assert.deepEqual(planOpen({ ...base, side: "services", deep: true }), { mode: "services", ask: true });
  assert.deepEqual(planOpen({ ...base, side: "services", mode: "services", deep: true }), { mode: null, ask: false });
});

test("the person's own service requests open in whatever mode is on", () => {
  for (const mode of ["donor", "seeker", "services"] as const) assert.deepEqual(planOpen({ ...base, side: "own", mode, deep: true }), { mode: null, ask: false });
  assert.equal(planOpen({ ...base, side: "own", mode: null, role: null }).mode, "seeker");
});

test("a personal alert leaves Other Services for the right side", () => {
  assert.equal(planOpen({ ...base, side: "personal", mode: "services", role: "donor" }).mode, "donor");
  assert.equal(planOpen({ ...base, side: "personal", mode: "services", role: "donor", hint: "seeker" }).mode, "seeker");
  assert.equal(planOpen({ ...base, side: "personal", mode: "services", role: null }).mode, "seeker");
  assert.equal(planOpen({ ...base, side: "personal", mode: "donor", hint: "seeker" }).mode, null);
});

test("an alert about the requests list opens the Seeker's list from Donor mode", () => {
  assert.deepEqual(planOpen({ ...base, side: "seeker", tab: true, mode: "donor", role: "donor" }), { mode: "seeker", ask: false });
  assert.deepEqual(planOpen({ ...base, side: "seeker", tab: true, mode: "seeker", deep: true }), { mode: null, ask: true });
});

test("from the notification list, pages open on top and Back returns to the list", () => {
  assert.deepEqual(planOpen({ ...base, side: "services", source: "inbox" }), { mode: null, ask: false });
  assert.deepEqual(planOpen({ ...base, side: "seeker", tab: true, mode: "donor", source: "inbox" }), { mode: "seeker", ask: false });
});

test("general pages never change the mode", () => {
  for (const mode of ["donor", "seeker", "services"] as const) assert.deepEqual(planOpen({ ...base, side: "any", mode, deep: true }), { mode: null, ask: false });
  assert.equal(isTab({ pathname: "/(tabs)/chats", params: {} }), true);
});

test("today's push and inbox formats are all queued", () => {
  clearPendingNotificationTaps();
  const one = (raw: any, source: any = "push") => (enqueueNotificationTap(raw, source) ? takeNextNotificationTap() : null);
  // FCM values are strings: params arrives as JSON.
  assert.deepEqual(one({ link: `/organization/dispatch/${ID}?id=${ID}`, url: "x", params: "{}", notificationId: NOTE }), {
    kind: "link", link: `/organization/dispatch/${ID}?id=${ID}`, notificationId: NOTE, source: "push",
  });
  assert.equal(enqueueNotificationTap({ link: `/organization/dispatch/${ID}?id=${ID}`, notificationId: NOTE }, "push"), true);
  assert.equal(takeNextNotificationTap(), undefined, "the same tap arriving twice opens once");
  assert.equal((one({ link: "/reviews", params: JSON.stringify({ a: "1" }) }) as any).params.a, "1");
  assert.equal((one({ link: `/blood-request/${ID}` }) as any).link, `/blood-request/${ID}`);
  assert.equal((one({ engine: "v2", event: "send_limit_open", link: "/(tabs)/requests", role: "seeker", notificationId: "e".repeat(24) }) as any).role, "seeker");
  assert.deepEqual((one({ type: "service_chat", link: `/conversation/${ID}?as=org` }) as any).chat, { key: `o_${ID}` });
  assert.equal((one({ engine: "v2", cardId: ID, role: "donor" }) as any).card.role, "donor");
});

test("calls, unknown pages and outside links are never opened as plain pages", () => {
  clearPendingNotificationTaps();
  for (const link of [`/call/${ID}`, "/admin", "https://example.com", "", undefined]) assert.equal(enqueueNotificationTap({ link }, "push"), false, String(link));
  assert.equal(takeNextNotificationTap(), undefined);
});
