// The blood bank registration form: which step holds what, what each section sends, and what
// may change while corrections are requested.
// Run: node --experimental-strip-types --import ./tests/mocks/location/register.mjs --test tests/organizationRegistration.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  doctorPayload,
  errorsForForm,
  mergeSaved,
  registrationFormFrom,
  reviewSteps,
  sectionOf,
  sectionPayload,
  sectionsOfStep,
  servicesFormFrom,
  servicesPayload,
  // @ts-ignore TS5097: node runs the .ts file directly
} from "../src/organizations/registration.ts";
import {
  BLOOD_FORM,
  BLOOD_STEPS,
  DOCUMENT_ORDER,
  FORM_FIELD_ITEM,
  WIZARD_STEPS,
  correctionLabelKey,
  correctionSteps,
  documentsOnStep,
  firstIncompleteStep,
  formFieldOpen,
  missingByStep,
  missingTextKey,
  statusMeta,
  stepForItem,
  // @ts-ignore TS5097
} from "../src/organizations/wizard.ts";
// @ts-ignore TS5097
import { activityView, standingView } from "../src/organizations/workspace.ts";

const application = (over: object = {}): any => ({
  id: "a1",
  type: "bloodbank",
  status: "draft",
  form: 2,
  revision: 3,
  organization: { legalName: "Punjab Blood Trust", legalForm: "trust" },
  branch: { name: "Main", phone: "+923001234567", province: "Punjab", city: "Lahore", fullAddress: "1 Mall Road", location: { latitude: 31.5, longitude: 74.3 }, openMinutes: 540, closeMinutes: 1260, operatingDays: ["Mon"] },
  representative: { fullName: "Sana Malik", isOwner: false },
  licence: { number: "PBTA-1", issueDate: "2026-01-01", expiryDate: "2027-01-01", kind: "regular" },
  services: { components: ["platelets"], facilities: [], hospitalBased: true, parentHospital: "City Hospital" },
  doctor: { fullName: "Dr Ayesha Khan", pmdcNumber: "12345-P" },
  documents: [],
  missing: [],
  editableItems: null,
  ...over,
});

const en = (() => {
  const src = String(fs.readFileSync(new URL("../src/i18n/organizationTranslations.ts", import.meta.url).pathname));
  return src.slice(src.indexOf("const en = {"), src.indexOf("export type OrgTextKey"));
})();
const hasText = (key: string) => new RegExp(`^  ${key}:`, "m").test(en);

test("the blood bank form has six steps; the shared form keeps its five", () => {
  assert.deepEqual(BLOOD_STEPS, ["organization", "branch", "licence", "representative", "services", "review"]);
  assert.deepEqual(correctionSteps(null, 2), BLOOD_STEPS);
  assert.deepEqual(correctionSteps(null), WIZARD_STEPS);
  assert.deepEqual(correctionSteps(null, 1), ["organization", "branch", "representative", "documents", "review"]);
});

test("everything the server can report as missing has a step with an input for it, on both forms", () => {
  const items: { section: string; field: string }[] = [
    ...["legalName", "legalForm", "registrationNumber", "registrationAuthority"].map((field) => ({ section: "organization", field })),
    ...["name", "phone", "province", "city", "fullAddress", "location", "operatingDays", "hours"].map((field) => ({ section: "branch", field })),
    ...["fullName", "designation", "cnic", "isOwner"].map((field) => ({ section: "representative", field })),
    ...["number", "issueDate", "expiryDate"].map((field) => ({ section: "licence", field })),
    ...(DOCUMENT_ORDER as string[]).map((field) => ({ section: "documents", field })),
  ];
  const own: { section: string; field: string }[] = [
    { section: "services", field: "components" },
    { section: "services", field: "parentHospital" },
    { section: "doctor", field: "fullName" },
    { section: "doctor", field: "pmdcNumber" },
  ];
  for (const i of items) assert.notEqual(stepForItem(i, 1), "review", `${i.section}.${i.field}`);
  for (const i of [...items, ...own]) {
    const step = stepForItem(i, 2);
    assert.notEqual(step, "review", `${i.section}.${i.field}`);
    if (i.section === "documents") assert.ok((documentsOnStep(step, 2, false) as string[]).includes(i.field));
    else assert.ok((sectionsOfStep(step, 2) as string[]).includes(i.section), `${step} saves ${i.section}`);
    const key = missingTextKey({ ...i, message: "x" });
    assert.ok(key && hasText(key), `text for ${i.section}.${i.field}`);
  }
  assert.equal(stepForItem({ section: "branch", field: "hours" }, 2), "services");
  assert.equal(stepForItem({ section: "branch", field: "city" }, 2), "branch");
  const missing = [{ section: "documents", field: "cnic_back", message: "CNIC back" }, { section: "branch", field: "hours", message: "Opening hours" }];
  assert.equal(firstIncompleteStep(missing, 2), "representative");
  assert.equal(missingByStep(missing, 2).services?.length, 1);
});

test("each document is asked for once, and the letter only from someone who is not the owner", () => {
  const all = (isOwner: boolean | null) => BLOOD_STEPS.flatMap((s: any) => documentsOnStep(s, 2, isOwner)).sort();
  assert.deepEqual(all(false), [...DOCUMENT_ORDER].sort());
  assert.ok(!all(true).includes("authorization_letter"));
  assert.deepEqual(documentsOnStep("documents", 1, true), ["licence", "legal_registration", "cnic_front", "cnic_back"]);
});

test("a missing item that is wrong rather than empty says so", () => {
  assert.equal(missingTextKey({ section: "licence", field: "expiryDate", message: "The licence has expired" }), "missingLicenceExpired");
  assert.equal(missingTextKey({ section: "branch", field: "hours", message: "Opening and closing times must differ" }), "missingHoursSame");
  assert.equal(missingTextKey({ section: "x", field: "y", message: "New rule" }), null);
});

test("sections go to the server as they came, and the licence kind only on the new form", () => {
  const app = application();
  const f = registrationFormFrom(app);
  assert.deepEqual(sectionPayload("services", f, 2).data, { components: ["platelets"], facilities: [], hospitalBased: true, parentHospital: "City Hospital", email: "", website: "", secondPhone: "" });
  assert.deepEqual(sectionPayload("doctor", f, 2).data, app.doctor);
  assert.deepEqual(sectionPayload("licence", f, 2).data, { number: "PBTA-1", issueDate: "2026-01-01", expiryDate: "2027-01-01", kind: "regular" });
  assert.ok(!("kind" in sectionPayload("licence", f, 1).data));
  assert.deepEqual(sectionPayload("branch", f, 2).data.openMinutes, 540);
  assert.deepEqual(sectionPayload("branch", { ...f, opensAt: "25:00" }, 2).local, { opensAt: "invalidTime" });
  assert.deepEqual(sectionPayload("licence", { ...f, expiryDate: "31/02/2027" }, 2).local, { expiryDate: "invalidDate" });
});

test("a blood bank that is not in a hospital sends no hospital name", () => {
  const f = servicesFormFrom({ components: ["plasma"], hospitalBased: true, parentHospital: "City Hospital" });
  assert.equal(servicesPayload({ ...f, hospitalBased: false }).parentHospital, "");
  assert.equal(servicesPayload({ ...f, hospitalBased: null }).parentHospital, "");
  assert.deepEqual(doctorPayload({ doctorName: "", pmdcNumber: "" }), { fullName: "", pmdcNumber: "" });
});

test("saving one section keeps what is typed in another section of the same step", () => {
  assert.deepEqual(sectionsOfStep("services", 2), ["services", "branch"]);
  assert.deepEqual(sectionsOfStep("licence", 2), ["licence", "doctor"]);
  assert.deepEqual(sectionsOfStep("documents", 1), ["licence"]);
  assert.deepEqual(sectionsOfStep("review", 2), []);
  const typed = { ...registrationFormFrom(application()), website: "example.pk", opensAt: "10:00" };
  const merged = mergeSaved(typed, application({ services: { components: ["platelets"], website: "https://example.pk/" } }), "services");
  assert.equal(merged.website, "https://example.pk/");
  assert.equal(merged.opensAt, "10:00");
});

test("every input belongs to a section that some step saves", () => {
  for (const k of Object.keys(registrationFormFrom(application()))) {
    assert.ok(FORM_FIELD_ITEM[k], k);
    assert.ok(BLOOD_STEPS.some((s: any) => sectionsOfStep(s, 2).includes(sectionOf(k as any))), k);
  }
});

test("server errors appear under the right input", () => {
  assert.deepEqual(errorsForForm("doctor", { fullName: "Too short", pmdcNumber: "Bad" }), { doctorName: "Too short", pmdcNumber: "Bad" });
  assert.deepEqual(errorsForForm("licence", { kind: "Choose", number: "Bad" }), { licenceKind: "Choose", licenceNumber: "Bad" });
  assert.deepEqual(errorsForForm("representative", { fullName: "Bad" }), { fullName: "Bad" });
});

test("while corrections are requested only what was sent back opens", () => {
  const items = [{ section: "doctor", field: "pmdcNumber" }, { section: "services", field: "parentHospital" }];
  assert.deepEqual(correctionSteps(items, 2), ["licence", "services", "review"]);
  assert.equal(formFieldOpen(items, "doctorName"), true); // the server opens both
  assert.equal(formFieldOpen(items, "hospitalBased"), true);
  assert.equal(formFieldOpen(items, "components"), false);
  assert.equal(formFieldOpen(items, "fullName"), false); // the representative, not the doctor
  assert.equal(formFieldOpen(items, "licenceKind"), false);
  assert.deepEqual(correctionSteps([{ section: "branch", field: "hours" }], 2), ["services", "review"]);
  for (const field of ["components", "facilities", "parentHospital", "email", "website", "secondPhone"]) assert.ok(hasText(correctionLabelKey({ section: "services", field })!), field);
});

test("an expired licence and a pause are not shown as a suspension of a blood bank", () => {
  const org = { type: "bloodbank", status: "suspended", suspension: { code: "licence_expired" } };
  assert.equal(standingView({ ...org, standing: "licence_expired" }).labelKey, "orgStatusLicenceExpired");
  // The server also reports it before the nightly check has run.
  assert.equal(standingView({ type: "bloodbank", status: "verified", standing: "licence_expired" }).ok, false);
  assert.equal(standingView({ type: "bloodbank", status: "verified", standing: "paused" }).noteKey, "standingPaused");
  assert.equal(standingView({ type: "bloodbank", status: "verified", standing: "active" }).ok, true);
  assert.equal(standingView({ type: "bloodbank", status: "suspended", standing: "suspended", suspension: { code: "admin" } }).noteKey, "suspendedByTeam");
  assert.equal(standingView({ type: "hospital", status: "suspended", standing: "licence_expired", suspension: { code: "licence_expired" } }).labelKey, "orgStatusSuspended");
  assert.equal(statusMeta("approved", "suspended", "licence_expired").labelKey, "orgStatusLicenceExpired");
  assert.equal(statusMeta("approved", "suspended").labelKey, "orgStatusSuspended");
  assert.equal(statusMeta("rejected", null, "paused").labelKey, "orgStatusRejected");
  for (const k of ["orgStatusLicenceExpired", "orgStatusPaused", "standingLicenceExpired", "standingPaused"]) assert.ok(hasText(k), k);
});

test("pauses and expired branch licences read as sentences in the activity list", () => {
  const paused = (side: string) => activityView({ type: "branch_paused", actorName: "Sana", data: { name: "Model Town", side } });
  assert.deepEqual([paused("owner").textKey, paused("owner").vars.branch], ["actBranchPaused", "Model Town"]);
  assert.equal(paused("platform").textKey, "actBranchPausedByTeam");
  assert.equal(activityView({ type: "branch_licence_expired", data: { name: "Main" } }).textKey, "actBranchLicenceExpired");
});

test("the form number matches the server's", () => assert.equal(BLOOD_FORM, 2));

test("the steps of a review: one is under way, and only what is done is ticked", () => {
  const app = (review: object, more: object = {}) => ({ status: "in_review", submittedAt: "2026-12-24T06:20:00Z", review, ...more }) as never;
  const states = (a: never) => reviewSteps(a).map((s) => s.state).join(" ");
  const some = app({ progress: { passed: 4, total: 5 }, video: null });
  assert.equal(states(some), "done now next next next");
  assert.deepEqual(reviewSteps(some)[1].values, { passed: 4, total: 5 });
  assert.equal(states(app({ progress: { passed: 5, total: 5 }, video: null })), "done done now next next");
  // A call booked before the documents are done shows its time, but the documents come first.
  const booked = reviewSteps(app({ progress: { passed: 4, total: 5 }, video: { status: "scheduled", scheduledAt: "2026-12-30T10:00:00Z" } }));
  assert.equal(booked[2].at, "2026-12-30T10:00:00Z");
  assert.equal(booked[2].hint, undefined);
  assert.equal(booked[1].state, "now");
  assert.equal(states(app({ progress: { passed: 5, total: 5 }, video: { status: "passed" } })), "done done done now next");
  assert.equal(reviewSteps(app({ progress: { passed: 5, total: 5 }, video: { status: "no_show" } }))[2].hint, "bsVideoAgain");
  const again = reviewSteps(app({}, { resubmittedAt: "2026-12-26T06:20:00Z" }));
  assert.equal(again[0].key, "bsSentAgain");
  assert.equal(again[0].at, "2026-12-26T06:20:00Z");
});
