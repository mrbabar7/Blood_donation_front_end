// Run with:  node --experimental-strip-types --test tests/lifecycleCampaignModel.test.mjs
// Streak Parent Campaign display rules (UI/UX H; C2 p.20).
import test from "node:test";
import assert from "node:assert/strict";
import {
  campaignStatusKey,
  isFinalCampaign,
  unitStateKey,
  segments,
  extendPreview,
  campaignDateChoices,
  shortDay,
  pktLabel,
  showMore,
  selectedIds,
  adjustBounds,
} from "../src/utils/lifecycleCampaignModel.ts";

const H = 3600 * 1000;

test("campaign statuses always say Campaign; final ones are final", () => {
  assert.equal(campaignStatusKey("awaiting_decision"), "lc2CampaignAwaiting");
  assert.equal(campaignStatusKey("partially_fulfilled"), "lc2CampaignPartial");
  assert.equal(campaignStatusKey("weird"), "lc2CampaignActive");
  assert.equal(isFinalCampaign("not_fulfilled"), true);
  assert.equal(isFinalCampaign("closing"), false);
  assert.equal(unitStateKey("open"), "lc2UnitOpen");
});

test("segment bar: filled, open (dashed), held, by stage", () => {
  const s = segments([
    { state: "filled" },
    { state: "open" },
    { state: "in_progress", current: { stage: "accepted", holdReasons: ["donor_busy"] } },
    { state: "in_progress", current: { stage: "pending", holdReasons: [] } },
  ]);
  assert.deepEqual(s.map((x) => x.tone), ["completed", "open", "on_hold", "pending"]);
  assert.deepEqual(s.map((x) => x.dashed), [false, true, false, false]);
});

test("extension counts from the later of the deadline and now", () => {
  const now = Date.parse("2027-01-05T10:00:00Z");
  const cd = "2027-01-06T19:00:00Z";
  assert.equal(extendPreview(cd, now, 2).atMs, Date.parse(cd) + 48 * H);
  const late = extendPreview("2027-01-04T19:00:00Z", now, 1);
  assert.equal(late.atMs, now + 24 * H);
  assert.equal(late.fromDeadline, false);
});

test("campaign dates are day ends (24:00 PKT) at least 24 hours away", () => {
  // 5 Jan 10:00 UTC = 15:00 PKT: 5 Jan ends in 9h (too soon), 6 Jan ends in 33h
  const now = Date.parse("2027-01-05T10:00:00Z");
  const days = campaignDateChoices(now, 3);
  assert.deepEqual(days, ["2027-01-06", "2027-01-07", "2027-01-08"]);
  // 5 Jan 18:30 UTC = 23:30 PKT on the 5th: 6 Jan ends 24.5h later
  assert.equal(campaignDateChoices(Date.parse("2027-01-05T18:30:00Z"), 1)[0], "2027-01-06");
  assert.equal(shortDay("2027-01-06"), "Wed 6 Jan");
  assert.equal(pktLabel("2027-01-06T19:00:00Z"), "6 Jan, 24:00");
  assert.equal(pktLabel("2027-01-06T09:30:00Z"), "6 Jan, 14:30");
});

test("Show More replaces only the unselected donors and keeps the count", () => {
  const list = [
    { id: "a", selected: true },
    { id: "b", selected: false },
    { id: "c", selected: false },
  ];
  assert.deepEqual(showMore(list, ["a", "d"]), [
    { id: "a", selected: true },
    { id: "d", selected: false },
    { id: "c", selected: false },
  ]);
  assert.deepEqual(selectedIds([{ id: "a", selected: true }, { id: "b", selected: true }], 1), ["a"]);
});

test("Adjust Units keeps 2..20 and follows the server", () => {
  assert.deepEqual(adjustBounds(2, { increase: true, decrease: true }), { canAdd: true, canRemove: false });
  assert.deepEqual(adjustBounds(20, { increase: true, decrease: true }), { canAdd: false, canRemove: true });
  assert.deepEqual(adjustBounds(5, { increase: false, decrease: true }), { canAdd: false, canRemove: true });
});
