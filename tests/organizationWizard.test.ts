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
  assert.deepEqual(statusMeta("draft"), { kind: "warn", labelKey: "orgStatusDraft" });
  assert.deepEqual(statusMeta("submitted"), { kind: "ok", labelKey: "orgStatusSubmitted" });
  assert.deepEqual(statusMeta("withdrawn"), { kind: "neutral", labelKey: "orgStatusWithdrawn" });
});

test("server errors are read safely", () => {
  const err = { response: { data: { message: "Licence already registered.", errors: { number: "Taken" } } } };
  assert.deepEqual(fieldErrors(err), { number: "Taken" });
  assert.equal(errorMessage(err, "x"), "Licence already registered.");
  assert.deepEqual(fieldErrors(new Error("network")), {});
  assert.equal(errorMessage(new Error("network"), "Try again"), "Try again");
});
