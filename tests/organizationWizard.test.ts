// Run with:  node --experimental-strip-types --test tests/organizationWizard.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  displayDateToIso,
  documentRequired,
  fileProblem,
  firstIncompleteStep,
  formatBytes,
  formatClock,
  formatCnicInput,
  isoToDisplayDate,
  missingByStep,
  parseClock,
  statusMeta,
  stepForSection,
  fieldErrors,
  errorMessage,
  correctionLabelKey,
  correctionSteps,
  documentOpen,
  formFieldOpen,
  formatWhen,
  isEditableStatus,
  // Node needs the ".ts" extension to run this file; the app's tsconfig doesn't allow it.
  // @ts-ignore TS5097
} from "../src/organizations/wizard.ts";

test("missing items go to the step where they are fixed", () => {
  assert.equal(stepForSection("organization"), "organization");
  assert.equal(stepForSection("branch"), "branch");
  assert.equal(stepForSection("representative"), "representative");
  assert.equal(stepForSection("licence"), "documents");
  assert.equal(stepForSection("documents"), "documents");
  const missing = [
    { section: "branch", field: "city", message: "City" },
    { section: "licence", field: "number", message: "Licence number" },
    { section: "documents", field: "cnic_front", message: "CNIC" },
  ];
  const grouped = missingByStep(missing);
  assert.equal(grouped.branch?.length, 1);
  assert.equal(grouped.documents?.length, 2);
  assert.equal(firstIncompleteStep(missing), "branch");
  assert.equal(firstIncompleteStep([]), "review");
  assert.equal(firstIncompleteStep(undefined), "review");
});

test("authorization letter is only needed when the applicant is not the owner", () => {
  assert.equal(documentRequired("authorization_letter", true), false);
  assert.equal(documentRequired("authorization_letter", null), false);
  assert.equal(documentRequired("authorization_letter", false), true);
  assert.equal(documentRequired("licence", true), true);
});

test("24-hour clock round trip", () => {
  assert.equal(parseClock("09:30"), 570);
  assert.equal(parseClock("9:05"), 545);
  assert.equal(parseClock("23:59"), 1439);
  assert.equal(parseClock("24:00"), null);
  assert.equal(parseClock("12:60"), null);
  assert.equal(parseClock("noon"), null);
  assert.equal(formatClock(570), "09:30");
  assert.equal(formatClock(0), "00:00");
  assert.equal(formatClock(null), "");
  assert.equal(formatClock(1440), "");
});

test("DD/MM/YYYY dates convert to real ISO dates only", () => {
  assert.equal(displayDateToIso("31/12/2027"), "2027-12-31");
  assert.equal(displayDateToIso("1/2/2026"), "2026-02-01");
  assert.equal(displayDateToIso("31/02/2026"), null);
  assert.equal(displayDateToIso("2026-02-01"), null);
  assert.equal(displayDateToIso(""), "");
  assert.equal(isoToDisplayDate("2027-12-31"), "31/12/2027");
  assert.equal(isoToDisplayDate(undefined), "");
});

test("CNIC is formatted while typing", () => {
  assert.equal(formatCnicInput("35202"), "35202");
  assert.equal(formatCnicInput("352021234"), "35202-1234");
  assert.equal(formatCnicInput("3520212345671"), "35202-1234567-1");
  assert.equal(formatCnicInput("35202-1234567-19999"), "35202-1234567-1");
});

test("file checks match the server's rules", () => {
  assert.equal(fileProblem({ mimeType: "application/pdf", size: 1000 }), null);
  assert.equal(fileProblem({ name: "scan.JPG", size: 1000 }), null);
  assert.equal(fileProblem({ mimeType: "image/png", size: 11 * 1024 * 1024 }), "orgFileTooLarge");
  assert.equal(fileProblem({ mimeType: "application/msword" }), "orgFileWrongType");
  assert.equal(fileProblem({ name: "notes.txt" }), "orgFileWrongType");
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(2048), "2 KB");
  assert.equal(formatBytes(3 * 1024 * 1024), "3.0 MB");
});

test("status labels", () => {
  assert.equal(statusMeta("draft").labelKey, "orgStatusDraft");
  assert.equal(statusMeta("submitted").labelKey, "orgStatusSubmitted");
  assert.equal(statusMeta("in_review").labelKey, "orgStatusInReview");
  assert.equal(statusMeta("changes_requested").labelKey, "orgStatusChangesRequested");
  assert.equal(statusMeta("approved", "verified").labelKey, "orgStatusApproved");
  assert.equal(statusMeta("approved", "suspended").labelKey, "orgStatusSuspended");
  assert.equal(statusMeta("rejected").labelKey, "orgStatusRejected");
  assert.equal(statusMeta("withdrawn").kind, "neutral");
});

test("server errors are read safely", () => {
  const err = { response: { data: { message: "Licence already registered.", errors: { number: "Taken" } } } };
  assert.deepEqual(fieldErrors(err), { number: "Taken" });
  assert.equal(errorMessage(err, "x"), "Licence already registered.");
  assert.deepEqual(fieldErrors(new Error("network")), {});
  assert.equal(errorMessage(new Error("network"), "Try again"), "Try again");
});

test("while corrections are requested only the sent-back items can change", () => {
  const items = [
    { section: "branch", field: "hours" },
    { section: "licence", field: "number" },
    { section: "documents", field: "licence" },
  ];
  // A draft: everything is open.
  assert.equal(formFieldOpen(null, "legalName"), true);
  assert.equal(documentOpen(null, "cnic_front"), true);
  assert.deepEqual(correctionSteps(null), ["organization", "branch", "representative", "documents", "review"]);
  // Opening hours come back as one item covering the 24-hour switch and both times.
  for (const f of ["open24h", "opensAt", "closesAt", "licenceNumber"]) assert.equal(formFieldOpen(items, f), true, f);
  for (const f of ["legalName", "phone", "cnic", "issueDate", "operatingDays"]) assert.equal(formFieldOpen(items, f), false, f);
  assert.equal(documentOpen(items, "licence"), true);
  assert.equal(documentOpen(items, "cnic_front"), false);
  assert.deepEqual(correctionSteps(items), ["branch", "documents", "review"]);
  assert.equal(correctionLabelKey({ section: "branch", field: "hours" }), "openingHours");
  assert.equal(correctionLabelKey({ section: "documents", field: "cnic_back" }), "docCnicBack");
  assert.equal(correctionLabelKey({ section: "x", field: "y" }), null);
  assert.equal(isEditableStatus("changes_requested"), true);
  assert.equal(isEditableStatus("in_review"), false);
});

test("the video call time is shown as a local date and time", () => {
  const iso = new Date(2026, 11, 23, 15, 5).toISOString();
  assert.equal(formatWhen(iso), "23/12/2026, 15:05");
  assert.equal(formatWhen(""), "");
  assert.equal(formatWhen("nonsense"), "");
});
