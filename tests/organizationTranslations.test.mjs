// Run with:  node --test tests/organizationTranslations.test.mjs
// Every Other Services text has an Urdu version with the same {placeholders}.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const src = fs.readFileSync(new URL("../src/i18n/organizationTranslations.ts", import.meta.url), "utf8");
function entries(start, end) {
  const block = src.slice(src.indexOf(start), src.indexOf(end));
  const out = {};
  for (const m of block.matchAll(/^\s{2}([a-zA-Z0-9_]+):\s*("(?:[^"\\]|\\.)*")\s*,?\s*$/gm)) out[m[1]] = JSON.parse(m[2]);
  return out;
}
const en = entries("const en = {", "export type OrgTextKey");
const ur = entries("const ur:", "export const organizationText");

test("every English text has an Urdu version", () => {
  assert.ok(Object.keys(en).length > 250);
  const missing = Object.keys(en).filter((k) => !(k in ur));
  assert.deepEqual(missing, []);
});

test("Urdu keeps the same placeholders", () => {
  const holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const k of Object.keys(en)) if (ur[k] !== undefined) assert.deepEqual(holes(ur[k]), holes(en[k]), k);
});

test("no Urdu key that English lacks", () => {
  assert.deepEqual(Object.keys(ur).filter((k) => !(k in en)), []);
});

test("text keys built from server values exist (stock, activity, alerts)", () => {
  const ws = fs.readFileSync(new URL("../src/organizations/workspace.ts", import.meta.url), "utf8");
  const stock = fs.readFileSync(new URL("../src/organizations/bloodStock.ts", import.meta.url), "utf8");
  const maps = ["DISCARD_REASON_KEY", "SOURCE_KEY", "BAG_STATE_KEY", "OPERATION_KEY", "ROLE_DESC_KEY"];
  for (const name of maps) {
    const from = ws.includes(`export const ${name}`) ? ws : stock;
    const at = from.indexOf(`export const ${name}`);
    assert.ok(at >= 0, name);
    const body = from.slice(at, from.indexOf("}", at));
    for (const m of body.matchAll(/:\s*"([a-zA-Z0-9_]+)"/g)) assert.ok(m[1] in en, `${name}: ${m[1]}`);
  }
  for (const m of ws.matchAll(/textKey: "([a-zA-Z0-9_]+)"/g)) assert.ok(m[1] in en, m[1]);
  // The stock pages build many keys from server values, so check every text they name.
  const pages = ["app/organization/stock/[orgId]/index.tsx", "app/organization/stock/[orgId]/add.tsx", "app/organization/stock/[orgId]/[batchId].tsx", "src/organizations/BloodStockParts.tsx",
    "app/organization/blood-requests/[orgId]/index.tsx", "app/organization/blood-requests/[orgId]/[requestId].tsx", "app/blood-request/new.tsx", "app/blood-request/[id].tsx",
    "src/organizations/BloodRequestParts.tsx", "src/components/BloodBankRequests.tsx", "src/organizations/bloodRequests.ts",
    "app/organization/branch-services/[orgId].tsx", "app/organization/request-times/[orgId].tsx",
    "app/organization/bank-report/[orgId].tsx", "src/organizations/BankToday.tsx", "src/organizations/BankHome.tsx",
    "app/(tabs)/services.tsx", "app/organization/register.tsx", "app/organization/workplaces.tsx", "src/organizations/workplaces.ts", "src/organizations/ApplicationCard.tsx", "src/organizations/MyServiceRequests.tsx", "src/organizations/PlaceRow.tsx",
    "src/organizations/BankParts.tsx", "src/organizations/BankFormParts.tsx", "src/organizations/BankApply.tsx", "src/organizations/BankAnswers.tsx", "src/organizations/BankApplicationStatus.tsx", "src/organizations/BloodBankFields.tsx", "app/organization/answers/[id].tsx", "src/organizations/BloodFinder.tsx", "src/organizations/BloodFinderParts.tsx", "src/organizations/BloodBankPage.tsx",
    "src/organizations/BankBranches.tsx", "src/organizations/BankBranchFields.tsx", "src/organizations/BankTeam.tsx", "src/organizations/BankOrgRequest.tsx", "src/organizations/BankConversationRow.tsx"];
  const words = fs.readFileSync(new URL("../src/organizations/finder.ts", import.meta.url), "utf8");
  for (const m of words.matchAll(/"(bf[A-Za-z0-9]+)"/g)) assert.ok(m[1] in en, m[1]);
  for (const m of fs.readFileSync(new URL("../src/organizations/workplaces.ts", import.meta.url), "utf8").matchAll(/"((?:paused|branch|org)[A-Z][a-zA-Z]+)"/g)) assert.ok(m[1] in en, m[1]);
  for (const m of fs.readFileSync(new URL("../src/organizations/registration.ts", import.meta.url), "utf8").matchAll(/"(bs[A-Z][a-zA-Z]+)"/g)) assert.ok(m[1] in en, m[1]);
  const bar = fs.readFileSync(new URL("../src/organizations/BankBar.tsx", import.meta.url), "utf8");
  for (const m of bar.matchAll(/label: "([a-zA-Z]+)"/g)) assert.ok(m[1] in en, m[1]);
  for (const p of pages) {
    const page = fs.readFileSync(new URL(`../${p.replaceAll("[", "%5B").replaceAll("]", "%5D")}`, import.meta.url), "utf8");
    for (const m of page.matchAll(/\bt\("([a-zA-Z0-9]+)"/g)) assert.ok(m[1] in en, `${p}: ${m[1]}`);
    for (const m of page.matchAll(/(?:button|title|body|free|held|testing|current|all|history): "([a-z][a-zA-Z]+)"/g)) assert.ok(m[1] in en, `${p}: ${m[1]}`);
  }
  for (const p of pages) for (const m of fs.readFileSync(new URL(`../${p.replaceAll("[", "%5B").replaceAll("]", "%5D")}`, import.meta.url), "utf8").matchAll(/"(br[A-Z][a-zA-Z0-9]+)"/g)) assert.ok(m[1] in en, `${p}: ${m[1]}`);
  for (const m of stock.matchAll(/errors\.\w+ = "([a-zA-Z]+)"/g)) assert.ok(m[1] in en, m[1]);
  for (const m of ws.matchAll(/"(time[A-Z][a-zA-Z]+)"/g)) assert.ok(m[1] in en, m[1]);
  for (const k of ["stockExpired", "expiresToday", "oneDayLeft", "licencePillDays", "batchUsedUp", "chooseBranch", "chooseReason"]) assert.ok(k in en, k);
  for (const m of ws.matchAll(/"(att[A-Z][a-zA-Z]+)"/g)) assert.ok(m[1] in en, m[1]);
  for (const m of ws.matchAll(/: "(act[A-Z][a-zA-Z]+)"/g)) assert.ok(m[1] in en, m[1]);
});
