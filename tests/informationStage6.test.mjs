// About, Contact, Team, legal pages, Our Heroes, Reviews: only real information is shown.
// Run: npx tsx --test tests/informationStage6.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { LEGAL_TEXT, legalDocument, sectionsOf } from "../src/content/legalText.ts";
import { translations } from "../src/i18n/translations.ts";
import { CONTACT_TOPICS, contactDetails, contactProblems } from "../src/utils/contactForm.ts";

const root = new URL("../", import.meta.url);
const read = (f) => readFileSync(new URL(f, root), "utf8");
const files = (dir) => readdirSync(new URL(dir, root), { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => `${dir}${f}`);
const SCREENS = ["app/about.tsx", "app/contact.tsx", "app/team.tsx", "app/heroes.tsx", "app/hero-detail.tsx", "app/reviews.tsx", "src/components/LegalDoc.tsx"];

test("no unconfirmed address, number, hours or reply time is anywhere in the app", () => {
  const bad = /support@blooddonation|3001122000|working day|کام کے دن|24\/7 helpline|24\/7 ہیلپ|9 AM\s*[–-]\s*7 PM/i;
  for (const f of [...files("app/"), ...files("src/")]) assert.doesNotMatch(read(f), bad, f);
});

test("contact details come from Admin only, and an empty or wrong one stays hidden", () => {
  assert.deepEqual(contactDetails(null), { email: "", hours: "", chat: false });
  assert.deepEqual(contactDetails({ supportEmail: " ", supportHours: "", supportChatEnabled: true }), { email: "", hours: "", chat: true });
  assert.equal(contactDetails({ supportEmail: "not an address" }).email, "");
  assert.deepEqual(contactDetails({ supportEmail: " team@example.com ", supportHours: " Mon ", supportChatEnabled: false }), { email: "team@example.com", hours: "Mon", chat: false });
  assert.doesNotMatch(read("app/contact.tsx"), /tel:|supportPhone/); // support is reached in the app
});

test("the contact form points at what is missing", () => {
  assert.deepEqual(contactProblems({ name: "Saba", email: "saba@example.com", message: "Hello" }), {});
  assert.deepEqual(contactProblems({ name: " ", email: "saba@", message: "" }), { name: "ctNameMissing", email: "accEmailBad", message: "ctMessageMissing" });
  for (const topic of CONTACT_TOPICS) assert.ok(translations.en[topic.label] && translations.ur[topic.label], topic.key);
});

test("legal text: Admin's published text wins, with an honest language", () => {
  assert.equal(legalDocument("terms", "ur", null).language, "ur");
  assert.equal(legalDocument("terms", "en", { contentEn: "  " }).sections, LEGAL_TEXT.terms.en);
  const page = { contentEn: "1. One\nFirst.\n2. Two\nSecond.", updatedAt: "2026-01-01" };
  const doc = legalDocument("privacy", "ur", page);
  assert.equal(doc.language, "en"); // not translated yet: shown in English, and marked so
  assert.deepEqual(doc.sections, [{ title: "One", body: ["First."] }, { title: "Two", body: ["Second."] }]);
  assert.equal(doc.updated, "2026-01-01");
  assert.equal(legalDocument("privacy", "ur", { ...page, contentUr: "متن" }).language, "ur");
  assert.deepEqual(sectionsOf("Just text.\n1. A sentence is not a heading."), [{ title: "", body: ["Just text.", "1. A sentence is not a heading."] }]);
});

test("the app's own legal text is the same in both languages and claims no compliance or period", () => {
  for (const kind of ["terms", "privacy"]) {
    const { en, ur } = LEGAL_TEXT[kind];
    assert.deepEqual(en.map((s) => s.body.length), ur.map((s) => s.body.length), kind);
    const all = JSON.stringify([en, ur]);
    assert.doesNotMatch(all, /GDPR|HIPAA|ISO ?27001|certified|complian|lawyer|\d+ (days|months|years) (after|of)/i, kind);
  }
  const privacy = JSON.stringify(LEGAL_TEXT.privacy.en);
  // What account deletion does today
  assert.match(privacy, new RegExp(translations.en.deletedAccount));
  assert.match(JSON.stringify(LEGAL_TEXT.privacy.ur), new RegExp(translations.ur.deletedAccount));
  assert.match(privacy, /stay with the people you sent them to/);
});

test("no page claims that donors are verified or shows made-up people or ratings", () => {
  for (const lang of ["en", "ur"]) for (const k of ["abBody", "abPrivateSub", "abNeverSoldSub", "teamTagline"]) assert.doesNotMatch(translations[lang][k], /verified|تصدیق شدہ|forever|ہمیشہ|clinician/i, k);
  for (const f of SCREENS) assert.doesNotMatch(read(f), /symbol="verified"|lorem|John Doe/i, f);
  const reviews = read("app/reviews.tsx");
  assert.match(reviews, /useState\(0\)/); // no rating is chosen for the person
  assert.match(reviews, /count > 0 \? <Summary/); // no average without reviews
  assert.match(reviews, /mode === "donor" \? "donor" : "seeker"/);
});

test("every page that loads something has a loading and a failed state, and lists an empty one", () => {
  for (const [f, ids] of Object.entries({
    "app/heroes.tsx": ["heroes-loading", "heroes-failed", "heroes-empty", "heroes-no-match", "heroes-more-failed"],
    "app/hero-detail.tsx": ["hero-loading", "hero-failed", "hero-gone"],
    "app/reviews.tsx": ["reviews-loading", "reviews-failed", "reviews-empty", "reviews-more-failed"],
    "src/components/LegalDoc.tsx": ["legal-loading", "legal-failed"],
  })) for (const id of ids) assert.ok(read(f).includes(`"${id}"`), `${f} ${id}`);
});
