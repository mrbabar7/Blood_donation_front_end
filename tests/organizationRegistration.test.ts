// The blood bank registration form: which step holds what, what each section sends, and what
// may change while corrections are requested.
// Run: node --experimental-strip-types --import ./tests/mocks/location/register.mjs --test tests/organizationRegistration.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  cantBeSaved,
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
  stepChanged,
  stepProblems,
  // @ts-ignore TS5097: node runs the .ts file directly
} from "../src/organizations/registration.ts";
import {
  BLOOD_FORM,
  BLOOD_STEPS,
  DOCUMENT_ORDER,
  FORM_FIELD_ITEM,
  WIZARD_STEPS,
  badFile,
  correctionLabelKey,
  correctionSteps,
  documentsOnStep,
  fileProblem,
  firstIncompleteStep,
  formFieldOpen,
  missingByStep,
  missingTextKey,
  statusMeta,
  stepForItem,
  typeFromBytes,
  // @ts-ignore TS5097
} from "../src/organizations/wizard.ts";
// @ts-ignore TS5097
import { scrollToShow } from "../src/organizations/keyboardScroll.ts";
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

// ---- what a step still needs -------------------------------------------------------------

const ALL = ["legal_registration", "licence", "cnic_front", "cnic_back", "authorization_letter"] as const;
const needs = (step: any, over: object = {}, more: object = {}) => {
  const f = { ...registrationFormFrom(application()), registrationNumber: "TR-1", registrationAuthority: "Registrar", designation: "Director", cnic: "35202-1234567-1", expiryDate: "01/01/2090", ...over };
  const out = stepProblems(step, f as any, { documents: [...ALL], registrationRequired: true, today: "2026-12-27", ...more });
  return Object.fromEntries(Object.entries(out).map(([k, p]: any) => [k, p.key]));
};

test("a complete step needs nothing, and optional fields never stand in the way", () => {
  for (const step of BLOOD_STEPS) assert.deepEqual(needs(step), {}, step);
  assert.deepEqual(needs("organization", { tradingName: "" }), {});
  assert.deepEqual(needs("licence", { licenceKind: "", doctorName: "", pmdcNumber: "" }), {});
  assert.deepEqual(needs("services", { facilities: [], hospitalBased: null, parentHospital: "", secondPhone: "", email: "", website: "" }), {});
});

test("each step names what is missing or wrong", () => {
  assert.deepEqual(needs("organization", { legalName: " ", legalForm: "", registrationNumber: "#1", registrationAuthority: "x" }, { documents: [] }), { legalName: "needFill", legalForm: "needChoose", registrationNumber: "badReference", registrationAuthority: "badLength", legal_registration: "needDocument" });
  assert.deepEqual(needs("organization", { registrationNumber: "", registrationAuthority: "" }, { registrationRequired: false }), {});
  assert.deepEqual(needs("branch", { branchName: "", phone: "123", province: "", city: "", fullAddress: "abc", location: null }), { branchName: "needFill", phone: "badPhone", province: "needChoose", city: "needChoose", fullAddress: "badLength", location: "needChoose" });
  assert.deepEqual(needs("licence", { issueDate: "28/12/2026", expiryDate: "27/12/2026" }), { issueDate: "badIssueDate", expiryDate: "licenceExpired" });
  assert.deepEqual(needs("licence", { doctorName: "", pmdcNumber: "1" }), { doctorName: "needFill", pmdcNumber: "badLength" });
  assert.deepEqual(needs("representative", { fullName: "Al", cnic: "123", isOwner: null }), { fullName: "badLength", cnic: "badCnic", isOwner: "needChoose" });
  assert.deepEqual(needs("services", { components: [], parentHospital: "", email: "name@bank", website: "bank", opensAt: "25:00", closesAt: "", operatingDays: [] }), { components: "needChoose", parentHospital: "needFill", email: "badEmail", website: "badWebsite", opensAt: "invalidTime", closesAt: "needFill", operatingDays: "needChoose" });
  assert.deepEqual(needs("services", { opensAt: "09:00", closesAt: "9:00" }), { closesAt: "missingHoursSame" });
  assert.deepEqual(needs("services", { open24h: true, opensAt: "", closesAt: "" }), {});
});

test("documents count once the server has them; the letter only for someone who isn't the owner", () => {
  const without = { documents: ["cnic_front", "cnic_back"] };
  assert.deepEqual(needs("representative", { isOwner: true }, without), {});
  assert.deepEqual(needs("representative", { isOwner: false }, without), { authorization_letter: "needDocument" });
  assert.deepEqual(needs("representative", {}, { uploading: { cnic_back: true } }), { cnic_back: "needWait" });
});

test("while corrections are asked for, only what may change is asked for", () => {
  assert.deepEqual(needs("organization", { legalName: "", registrationNumber: "" }, { open: (f: string) => f === "legalName" }), { legalName: "needFill" });
});

test("a blank can be saved in a draft, something wrong can't", () => {
  assert.equal(cantBeSaved({ phone: { key: "needFill" }, licence: { key: "needDocument" } }), false);
  assert.equal(cantBeSaved({ phone: { key: "badPhone" } }), true);
});

test("a value put back isn't a change", () => {
  const f = registrationFormFrom(application());
  assert.equal(stepChanged("organization", f, { ...f, legalName: "  Punjab  Blood Trust" }, 2), false);
  assert.equal(stepChanged("organization", f, { ...f, legalName: "Punjab" }, 2), true);
  assert.equal(stepChanged("organization", f, { ...f, phone: "1" }, 2), false, "another step's field");
  assert.equal(stepChanged("services", f, { ...f, opensAt: "9:00" }, 2), false, "the same time");
  assert.equal(stepChanged("services", f, { ...f, opensAt: "9:0" }, 2), true, "half a time still counts as typed");
  assert.equal(stepChanged("services", f, { ...f, components: [] }, 2), true);
});

// ---- files -------------------------------------------------------------------------------

test("a file is known by what is in it, not by its name", () => {
  const bytes = (...b: number[]) => Uint8Array.from(b);
  assert.equal(typeFromBytes(bytes(0x25, 0x50, 0x44, 0x46, 0x2d)), "application/pdf");
  assert.equal(typeFromBytes(bytes(0xff, 0xd8, 0xff, 0xe0)), "image/jpeg");
  assert.equal(typeFromBytes(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)), "image/png");
  assert.equal(typeFromBytes(bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50)), "image/webp");
  assert.equal(typeFromBytes(bytes(0x50, 0x4b, 3, 4)), null);
  assert.equal(typeFromBytes(bytes()), null);
  assert.equal(fileProblem({ name: "a.pdf", mimeType: "application/pdf", size: 0 }), "orgFileEmpty");
});

test("only a file the server refused asks for another one", () => {
  const err = (code?: string, status = 400) => ({ response: { status, data: { code } } });
  assert.equal(badFile(err("BAD_FILE_TYPE")), "orgFileWrongType");
  assert.equal(badFile(err("BAD_FILE")), "orgFileUnreadable");
  assert.equal(badFile(err(undefined, 413)), "orgFileTooLarge");
  assert.equal(badFile(err("STORAGE_DOWN", 503)), null);
  assert.equal(badFile(new Error("Network Error")), null);
});

test("the page moves only when an input isn't seen whole above the keyboard", () => {
  const page = { offset: 100, top: 80, height: 400 };
  assert.equal(scrollToShow({ ...page, y: 200, tall: 50 }), null);
  assert.equal(scrollToShow({ ...page, y: 450, tall: 50 }), 176, "behind the keyboard");
  assert.equal(scrollToShow({ ...page, y: 90, tall: 50 }), 70, "above the top");
  assert.equal(scrollToShow({ ...page, y: 400, tall: 900 }), 380, "a tall one keeps its first line in view");
});
