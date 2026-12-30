// Seeker journeys: a request type is chosen once and travels in the route; Seeker Home
// opens each type's own workflow; Guided Search stays a way to discover donors.
// Run: node --experimental-strip-types --test tests/lifecycleStartMethod.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import * as s from "../src/utils/lifecycleStartMethod.ts";
import { afterDetails, detailsGap, unitsOf } from "../src/utils/newRequestFlow.ts";
import { translations } from "../src/i18n/translations.ts";

const url = (p) => new URL(`../${p}`, import.meta.url);
const read = (p) => readFileSync(url(p), "utf8");

test("the three types, each with its name and explanation in both languages", () => {
  assert.deepEqual(s.START_METHODS, ["simple", "streak", "appointment"]);
  assert.equal(s.isStartMethod("streak"), true);
  assert.equal(s.isStartMethod("unlimited"), false);
  assert.equal(s.isStartMethod(undefined), false);
  for (const look of Object.values(s.METHOD_LOOK)) for (const k of [look.title, look.name, look.short, look.when, ...look.points]) assert.ok(translations.en[k] && translations.ur[k], k);
});

test("Home opens a type's own workflow, never Guided Search; Guided Search has its own entry", () => {
  const start = read("src/components/LifecycleStartRequest.tsx");
  assert.match(start, /pathname: "\/lifecycle\/new", params: \{ method: m \}/);
  assert.doesNotMatch(start, /guided-search/);
  assert.match(read("src/screens/SeekerDashboard.tsx"), /router\.push\("\/guided-search"\)/);
});

test("the type is asked only when none was chosen, and nothing remembers it behind the screens", () => {
  const flow = read("app/lifecycle/new.tsx");
  assert.match(flow, /useState<StartMethod \| null>\(isStartMethod\(params\.method\) \? params\.method : null\)/);
  assert.equal(flow.split("<LifecycleMethodCard").length, 2, "one place asks for the type");
  assert.match(flow, /if \(!method\)\s+return \([\s\S]*testID="lc-method-step"/);
  assert.equal(existsSync(url("src/utils/lifecycleAddTarget.ts")), false);
  assert.ok(!("setStartMethod" in s));
  // Asked there, Simple is already selected wherever the request was started; the others stay selectable
  assert.match(read("src/screens/SeekerDashboard.tsx"), /useLifecycleDiscovery\(\)/);
  assert.match(flow, /const \[marked, setMarked\] = useState<StartMethod>\("simple"\)/);
  assert.match(flow, /START_METHODS\.map\(\(m\) => \(\s+<LifecycleMethodCard key=\{m\} method=\{m\} selected=\{m === marked\}/);
  for (const f of ["app/lifecycle/new.tsx", "src/hooks/useLifecycleDiscovery.ts", "src/screens/SeekerDashboard.tsx", "app/guided-search.tsx", "app/donor-profile/[id].tsx", "src/components/LifecycleStartRequest.tsx"]) assert.doesNotMatch(read(f), /preselect/, f);
  // Guided Search and the donor profile hand the chosen type on
  assert.match(read("app/guided-search.tsx"), /useLifecycleDiscovery\(method, searchedCity\)/);
  assert.match(read("app/donor-profile/[id].tsx"), /useLifecycleDiscovery\(isStartMethod\(method\) \? method : null, city\)/);
});

test("only Seeker Home, the donor profile and a waiting blood bank request lead to Guided Search", () => {
  const files = ["app", "src"].flatMap((dir) => readdirSync(url(dir), { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => `${dir}/${f}`));
  const from = files.filter((f) => /(push|replace|navigate|go)\(\s*(\{\s*pathname: )?"\/guided-search"/.test(read(f)));
  assert.deepEqual(from.sort(), ["app/blood-request/[id].tsx", "app/donor-profile/[id].tsx", "src/screens/SeekerDashboard.tsx"]);
});

test("Guided Search sets the units of a Streak and an Appointment and hands them on", () => {
  const guided = read("app/guided-search.tsx");
  assert.match(guided, /const units = method === "streak" \? streakUnits : method === "appointment" \? apptUnits : null;/);
  assert.match(guided, /units: String\(units \?\? 1\), donors: JSON\.stringify\(picked\)/);
  assert.match(guided, /<UnitCounter id="gs-units-count"[^\n]*min=\{method === "streak" \? MIN_UNITS : 1\} max=\{method === "streak" \? MAX_UNITS : undefined\}/);
  assert.match(guided, /<LifecycleUnitSlots /, "the same choice of donors as in a new request");
  // Nothing is sent from the search: the review of the new request does that
  assert.doesNotMatch(guided, /createStreak|createAppointment|addDonor|requestsV2Api/);
  const flow = read("app/lifecycle/new.tsx");
  assert.match(flow, /Math\.max\(MIN_UNITS, unitsAsked, carried\.length\)/);
  assert.match(flow, /setApptUnits\] = useState\(Math\.max\(1, unitsAsked\)\)/);
});

test("steps: details first, donors carried over are not asked for again, open Units are", () => {
  assert.equal(unitsOf("simple", 5, 5), null);
  assert.equal(unitsOf("streak", 5, 1), 5);
  assert.equal(unitsOf("appointment", 5, 1), null, "one Unit takes several candidates");
  assert.equal(unitsOf("appointment", 5, 3), 3);
  assert.equal(afterDetails({ slots: null, chosen: 0, carried: 0 }), "donors");
  assert.equal(afterDetails({ slots: null, chosen: 1, carried: 1 }), "review");
  assert.equal(afterDetails({ slots: null, chosen: 0, carried: 1 }), "donors");
  assert.equal(afterDetails({ slots: 3, chosen: 2, carried: 2 }), "donors", "one Unit still needs a donor");
  assert.equal(afterDetails({ slots: 3, chosen: 3, carried: 3 }), "review");
  assert.equal(afterDetails({ slots: 3, chosen: 3, carried: 0 }), "donors", "chosen here: shown again on the way");
});

test("the details say what is missing, one thing at a time", () => {
  const x = { method: "simple", bloodGroup: null, addressId: null, apptDate: null };
  assert.equal(detailsGap(x), "newNeedGroup");
  assert.equal(detailsGap({ ...x, bloodGroup: "O+" }), "newNeedAddress");
  assert.equal(detailsGap({ ...x, bloodGroup: "O+", addressId: "a" }), null);
  assert.equal(detailsGap({ ...x, method: "appointment", bloodGroup: "O+", addressId: "a" }), "newNeedDate");
  for (const k of ["newNeedGroup", "newNeedAddress", "newNeedDate"]) assert.ok(translations.en[k] && translations.ur[k], k);
});

test("after a send the request itself opens, with who was asked and what comes next", () => {
  const flow = read("app/lifecycle/new.tsx");
  for (const screen of ["card/[cardId]", "campaign/[requestId]", "appointment/[requestId]"]) {
    assert.ok(new RegExp(`router\\.replace\\(\\{ pathname: "/lifecycle/${screen.replace(/[[\]]/g, "\\$&")}"[^\\n]*asked:[^\\n]*skipped:`).test(flow), screen);
    assert.match(read(`app/lifecycle/${screen}.tsx`), /<LifecycleSentBanner/, screen);
  }
});

test("every text of these screens exists in both languages", () => {
  const files = ["app/guided-search.tsx", "app/lifecycle/new.tsx", "src/components/LifecycleDonorSelect.tsx", "src/components/LifecycleAddDonor.tsx", "src/components/LifecycleSentBanner.tsx", "src/components/LifecycleStartRequest.tsx", "src/components/LifecycleRequestCard.tsx", "src/components/DonorRow.tsx", "src/utils/donorSelection.ts", "src/components/LifecycleUnitSlots.tsx", "src/components/LifecycleMoreDonors.tsx", "src/components/LifecycleFillUnits.tsx", "src/components/UnitCounter.tsx"];
  for (const f of files) for (const [, k] of read(f).matchAll(/"((?:gs|new|sel|fill|add|sent|home|unitDonor|lc2|coachGuided)[A-Z0-9]\w+)"/g)) assert.ok(translations.en[k] && translations.ur[k], `${f} ${k}`);
});
