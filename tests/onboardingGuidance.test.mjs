// Run: npx tsx --test tests/onboardingGuidance.test.mjs
// First-visit guidance (board 22; onboarding specification): one overlay at a time with
// the Admin popup first, once per installation, and a tip that never covers its control.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createPopupTurns } from "../src/utils/popupTurn.ts";
import { coachKey, placeTip, scrollBy, spotlight, wasGuided } from "../src/utils/coachModel.ts";
import { boldParts, guideWasSeen } from "../src/utils/lifecycleGuide.ts";
import { translations } from "../src/i18n/translations.ts";

const turns = () => {
  const queue = [];
  const p = createPopupTurns((run) => queue.push(run));
  return { ...p, gap: () => queue.splice(0).forEach((run) => run()), current: p.current, set: p.set };
};

test("the Admin popup shows first, then What's new, then the guidance, never two at once", () => {
  const p = turns();
  p.set("announcement", "checking");
  p.set("whatsNew", "wants");
  p.set("guide:seeker-home", "wants");
  assert.equal(p.current(), null, "waits while the popup is being looked up");
  p.set("announcement", "wants");
  assert.equal(p.current(), "announcement");
  p.set("announcement", "none");
  assert.equal(p.current(), null, "the first one closes before the next opens");
  p.gap();
  assert.equal(p.current(), "whatsNew");
  p.set("whatsNew", "none");
  p.gap();
  assert.equal(p.current(), "guide:seeker-home");
});

test("no popup: guidance is not delayed; a popup that arrives later waits for it", () => {
  const p = turns();
  p.set("announcement", "checking");
  p.set("guide:chats", "wants");
  p.set("announcement", "none");
  assert.equal(p.current(), "guide:chats");
  p.set("announcement", "wants");
  assert.equal(p.current(), "guide:chats");
  p.set("guide:chats", "none");
  p.gap();
  assert.equal(p.current(), "announcement");
});

test("once per installation: any user's earlier completion counts, other screens don't", () => {
  assert.equal(wasGuided([], "seeker-home"), false);
  assert.equal(wasGuided([coachKey("seeker-home")], "seeker-home"), true);
  assert.equal(wasGuided(["@blood-donation/coach/seeker-home/guest"], "seeker-home"), true);
  assert.equal(wasGuided(["@blood-donation/coach/lc-requests-seeker/u1"], "lc-requests-donor"), false);
  assert.equal(guideWasSeen(["@blood-donation/lc-guide-seen/u1"]), true);
  assert.equal(guideWasSeen(["@blood-donation/coach/chats"]), false);
});

test("the tip never covers its control: under it, or over it near the bottom", () => {
  const H = 700;
  for (const y of [40, 200, 380, 520, 620]) {
    const spot = spotlight({ x: 20, y, width: 200, height: 44 }, 360, H);
    const tip = placeTip(spot, 150, H);
    const clear = tip.side === "below" ? tip.top >= spot.y + spot.height : tip.top + 150 <= spot.y;
    assert.ok(clear, `y ${y}: ${JSON.stringify(tip)}`);
    assert.ok(tip.top >= 0 && tip.top + 150 <= H);
  }
  assert.equal(placeTip(spotlight({ x: 0, y: 100, width: 360, height: 900 }, 360, H), 150, H).side, "below", "a control taller than the screen is lit in part");
  assert.equal(spotlight({ x: 0, y: 900, width: 100, height: 40 }, 360, H), null, "outside the window");
  assert.equal(placeTip(null, 150, H).side, "none");
});

test("controls further down are brought into view; visible ones don't move", () => {
  assert.equal(scrollBy({ x: 0, y: 200, width: 100, height: 60 }, 800), 0);
  assert.ok(scrollBy({ x: 0, y: 1500, width: 100, height: 60 }, 800) > 0);
  assert.ok(scrollBy({ x: 0, y: -300, width: 100, height: 60 }, 800) < 0, "Back returns to an earlier control");
});

test("every guided screen has its text in both languages; shared screens have one key", () => {
  const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const files = {
    "src/screens/SeekerDashboard.tsx": 'screen="seeker-home"',
    "src/screens/DonorDashboard.tsx": 'screen="donor-home"',
    "src/components/LifecycleRequestsView.tsx": "screen={`lc-requests-${role}`}",
    "src/components/LifecycleDock.tsx": 'screen="lc-dock"',
    "src/components/FilterSheet.tsx": 'screen="seeker-filters"',
    "app/guided-search.tsx": 'screen="guided-search"',
    "app/lifecycle/campaign/[requestId].tsx": 'screen="lc-campaign"',
    "app/(tabs)/chats.tsx": 'screen="chats"',
    "src/screens/CallHistory.tsx": 'screen="calls"',
    "app/(tabs)/profile.tsx": 'screen="profile"',
    "app/organization/index.tsx": 'screen="org-home"',
    "app/organization/org/[orgId].tsx": "screen={`org-${org.type}`}",
  };
  for (const [file, key] of Object.entries(files)) {
    const s = read(file);
    assert.ok(s.includes(key), file);
    const block = s.slice(s.indexOf("<CoachMarks"));
    const keys = [...block.slice(0, block.indexOf("/>")).matchAll(/"((?:coach|lc2Coach)\w+)"/g)].map((m) => m[1]);
    assert.ok(keys.length >= 2, file);
    for (const k of keys) assert.ok(translations.en[k] && translations.ur[k], `${file} ${k}`);
  }
});

test("guide: Urdu uses the app's own button and status names, and bold parts are marked", () => {
  for (const k of Object.keys(translations.ur).filter((x) => /^(lc2Guide|lc2Coach|coach)/.test(x))) {
    assert.doesNotMatch(translations.ur[k].replace(/\bGPS\b|\{\w+\}/g, ""), /[A-Za-z]/, k);
  }
  assert.deepEqual(boldParts("**Simple:** one unit."), [{ text: "Simple:", bold: true }, { text: " one unit.", bold: false }]);
  assert.deepEqual(boldParts("Plain"), [{ text: "Plain", bold: false }]);
});
