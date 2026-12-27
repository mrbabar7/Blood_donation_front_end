// Filling in a blood bank's registration, with the real form logic under real React: a step can't
// be left before it is complete, changing one step from the review, files that can't be used, and
// sending it. The server is a small stand-in that keeps one application.
// Run: node --experimental-strip-types --import ./tests/mocks/application/register.mjs --test tests/organizationForm.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { mount, settle, React } from "./mocks/verify/render.mjs";
import { useApplicationForm } from "../src/organizations/useApplicationForm.ts";
import { applicationsChanged } from "../src/api/organizations.ts";

const DAYS = ["Mon", "Tue"];
const doc = (kind) => ({ id: `d-${kind}`, kind, mimeType: "application/pdf", bytes: 10, originalName: `${kind}.pdf` });
const complete = () => ({
  id: "a1", type: "bloodbank", form: 2, status: "draft", revision: 1, editableItems: null, missing: [], canEdit: true, canSubmit: true, canWithdraw: false,
  organization: { legalName: "City Trust", tradingName: "", legalForm: "trust", registrationNumber: "TR-1", registrationAuthority: "Registrar" },
  branch: { name: "Main", phone: "+924211122233", province: "Punjab", city: "Lahore", fullAddress: "1 Mall Road", location: { latitude: 31.5, longitude: 74.3 }, open24h: false, openMinutes: 540, closeMinutes: 1260, operatingDays: DAYS },
  licence: { number: "PBTA-1", issueDate: "2020-01-01", expiryDate: "2090-01-01", kind: "regular" },
  representative: { fullName: "Sana Malik", designation: "Director", cnic: "35202-1234567-1", isOwner: true },
  services: { components: ["platelets"] }, doctor: {},
  documents: ["legal_registration", "licence", "cnic_front", "cnic_back"].map(doc),
});
const config = { legalForms: [{ key: "trust", label: "Trust", registrationRequired: true }, { key: "government", label: "Government", registrationRequired: false }], provinces: [], documentKinds: [], bloodBank: { components: [], facilities: [], licenceKinds: [] } };
const offline = () => new Error("Network Error");
const refused = (status, code, message = "") => Object.assign(new Error(code), { response: { status, data: { code, message } } });

async function open(app, params = {}) {
  const w = {
    app, params: { id: "a1", ...params }, went: [], alerts: [], calls: [], fail: {}, picked: null,
    alert: (title, body, buttons) => w.alerts.push({ title, body, press: (text) => buttons.find((b) => b.text === text).onPress?.() }),
    http: async (method, url, body) => {
      const what = url.split("/").slice(4).join("/") || (url.endsWith("config") ? "config" : "application");
      w.calls.push([method, what, body]);
      await new Promise((r) => setTimeout(r, 2));
      const fail = method === "get" ? null : w.fail[what];
      if (fail?.before) { delete w.fail[what]; throw fail.before; }
      if (what === "config") return { data: { config } };
      if (what.startsWith("sections/")) {
        const name = what.slice(9);
        assert.equal(body.revision, w.app.revision, "saved on the latest revision");
        w.app = { ...w.app, revision: w.app.revision + 1, [name]: { ...w.app[name], ...body.data } };
      } else if (what.startsWith("documents/") && method === "put") {
        const kind = what.slice(10);
        w.app = { ...w.app, revision: w.app.revision + 1, documents: [...w.app.documents.filter((d) => d.kind !== kind), { ...doc(kind), id: `d-${w.calls.length}` }] };
      } else if (what === "submit") {
        assert.equal(body.revision, w.app.revision);
        w.app = { ...w.app, status: "submitted" };
      }
      if (fail?.after) { delete w.fail[what]; throw fail.after; }
      return { data: { application: structuredClone(w.app) } };
    },
  };
  w.router = { replace: (x) => w.went.push(x.pathname ?? x), back: () => w.went.push("back"), canGoBack: () => true };
  globalThis.__world = w;
  let now;
  const Probe = () => { now = useApplicationForm(); return null; };
  const page = await mount(React.createElement(Probe));
  await settle(20);
  return {
    w, get form() { return now; }, close: page.unmount,
    act: async (fn) => { await React.act(async () => { await fn(now); }); await settle(20); },
    sent: (what) => w.calls.filter(([, x]) => x === what).length,
  };
}

test("a step stays until everything it needs is there, however it is tapped", async () => {
  const app = complete();
  app.organization = { legalForm: "trust" };
  app.documents = [];
  app.missing = [{ section: "organization", field: "legalName", message: "x" }];
  const p = await open(app, { step: "services" });
  assert.equal(p.form.step, "organization", "a link can't open a later step");
  assert.deepEqual(p.form.needs, ["legalName", "registrationNumber", "registrationAuthority", "docLegalRegistration"]);
  assert.deepEqual(p.form.errors, {}, "nothing is red before it was touched");
  await p.act((f) => { f.next(); f.next(); });
  assert.equal(p.form.step, "organization");
  assert.equal(p.form.errors.legalName, "needFill");
  assert.equal(p.form.errors.legal_registration, "needDocument");
  assert.equal(p.sent("sections/organization"), 0);

  await p.act((f) => { f.set("legalName", "City Trust"); f.set("registrationNumber", "TR#1"); f.set("registrationAuthority", "Registrar"); });
  assert.equal(p.form.errors.registrationNumber, undefined, "not while it is being typed");
  await p.act((f) => f.touch(["registrationNumber"]));
  assert.equal(p.form.errors.registrationNumber, "badReference");
  await p.act((f) => f.set("registrationNumber", "TR-1"));
  p.w.picked = { file: { uri: "file:1", name: "a.pdf", mimeType: "application/pdf" } };
  await p.act((f) => f.chooseFile("legal_registration"));
  assert.ok(p.form.complete, "optional fields don't stand in the way");
  p.w.app.missing = [];
  await p.act((f) => { f.next(); f.next(); });
  assert.equal(p.form.step, "branch", "two quick taps are one step");
  assert.equal(p.w.app.organization.legalName, "City Trust");
  await p.close();
});

test("a government body isn't asked for a registration, and none is kept", async () => {
  const p = await open(complete(), { step: "organization" });
  await p.act((f) => f.set("legalForm", "government"));
  assert.ok(p.form.complete);
  await p.act((f) => f.next());
  assert.equal(p.w.app.organization.registrationNumber, "");
  await p.close();
});

test("changing one step from the review comes back to the review", async () => {
  const p = await open(complete());
  assert.equal(p.form.step, "review");
  await p.act((f) => f.edit("organization"));
  assert.deepEqual([p.form.step, p.form.editing, p.form.changed], ["organization", true, false]);
  await p.act((f) => f.set("legalName", "Other"));
  assert.ok(p.form.changed);
  await p.act((f) => f.set("legalName", " City Trust "));
  assert.equal(p.form.changed, false, "typed back to what it was");
  await p.act((f) => f.set("legalName", "New Trust"));

  p.w.fail["sections/organization"] = { before: offline() };
  await p.act((f) => f.saveEdit());
  assert.deepEqual([p.form.step, p.form.form.legalName, p.w.alerts.at(-1).title], ["organization", "New Trust", "couldntSave"], "a failed save keeps the page and what was typed");
  await p.act((f) => { f.saveEdit(); f.saveEdit(); });
  assert.deepEqual([p.form.step, p.form.editing], ["review", false]);
  assert.equal(p.sent("sections/organization"), 2, "one that failed and one that was saved");
  assert.equal(p.w.app.organization.legalName, "New Trust");
  assert.equal(p.w.app.organization.registrationNumber, "TR-1");
  assert.equal(p.sent("submit"), 0, "changing a step never sends the registration");

  await p.act((f) => f.edit("services"));
  await p.act((f) => f.set("components", []));
  await p.act((f) => f.saveEdit());
  assert.equal(p.form.step, "services", "a change that isn't complete isn't saved");
  await p.act((f) => f.closeEdit());
  assert.equal(p.w.alerts.at(-1).title, "discardChangesTitle");
  await p.act(() => p.w.alerts.at(-1).press("discardChanges"));
  assert.deepEqual([p.form.step, p.form.form.components], ["review", ["platelets"]]);
  assert.equal(p.sent("sections/services"), 0);
  await p.close();
});

test("a file that can't be used asks for another one; only a lost connection offers the same again", async () => {
  const p = await open(complete(), { step: "organization" });
  p.w.picked = { problem: "orgFileWrongType", name: "a.docx" };
  await p.act((f) => f.chooseFile("legal_registration"));
  assert.deepEqual(p.form.failedUploads.legal_registration, { name: "a.docx", message: "orgFileWrongType" });
  assert.equal(p.sent("documents/legal_registration"), 0, "never sent");
  assert.ok(p.form.complete, "the good file from before still counts");
  await p.act((f) => f.clearFailed("legal_registration"));
  assert.equal(p.form.failedUploads.legal_registration, undefined);

  p.w.picked = { file: { uri: "file:1", name: "b.pdf", mimeType: "application/pdf" } };
  p.w.fail["documents/legal_registration"] = { before: refused(400, "BAD_FILE", "Bad") };
  await p.act((f) => f.chooseFile("legal_registration"));
  assert.equal(p.form.failedUploads.legal_registration.file, undefined);
  p.w.fail["documents/legal_registration"] = { before: offline() };
  await p.act((f) => f.chooseFile("legal_registration"));
  assert.ok(p.form.failedUploads.legal_registration.file);
  await p.act((f) => f.upload("legal_registration", f.failedUploads.legal_registration.file));
  assert.equal(p.form.failedUploads.legal_registration, undefined);
  p.w.fail["documents/legal_registration"] = { after: offline() };
  await p.act((f) => f.chooseFile("legal_registration"));
  assert.equal(p.form.failedUploads.legal_registration, undefined, "it had arrived; only the answer was lost");
  assert.equal(p.form.app.documents.filter((d) => d.kind === "legal_registration").length, 1);
  await p.close();
});

test("sent is shown only after the server has it, and once", async () => {
  const p = await open(complete());
  p.w.fail.submit = { before: offline() };
  await p.act((f) => f.submit());
  assert.deepEqual([p.form.sent, p.form.submitProblem, p.form.step], [null, "sendFailedRetry", "review"]);
  p.w.fail.submit = { before: refused(409, "DUPLICATE_LICENCE", "Already registered") };
  await p.act((f) => f.submit());
  assert.deepEqual([p.form.sent, p.form.submitProblem], [null, "Already registered"]);
  p.w.fail.submit = { after: offline() };
  await p.act((f) => { f.submit(); f.submit(); });
  assert.equal(p.form.sent, "first", "it had arrived; only the answer was lost");
  assert.equal(p.sent("submit"), 3);
  await p.close();
});

test("a list drawn before a change is known to be old", async () => {
  applicationsChanged();
  const p = await open(complete());
  assert.equal(applicationsChanged(), false, "reading changes nothing");
  await p.act((f) => f.submit());
  assert.equal(applicationsChanged(), true);
  assert.equal(applicationsChanged(), false);
  await p.close();
});
