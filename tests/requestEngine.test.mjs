// Which request engine the app follows, and what it shows when the check fails or the
// switch goes off after requests were made (audit issues 2 and 10).
// Run: node --experimental-strip-types --test tests/requestEngine.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as e from "../src/utils/requestEngine.ts";

const read = (p) => readFileSync(p, "utf8");
const translations = read("src/i18n/translations.ts");
const hasBoth = (k) => (translations.match(new RegExp(`\\b${k}:`, "g")) || []).length === 2;
const http = (status) => ({ response: { status } });

test("the server's answer decides; anything unknown is classic", () => {
  assert.deepEqual(e.engineFromAnswer({ engine: "v2", manageV2: true }), { engine: "v2", manageV2: true, ok: true, failure: null });
  assert.equal(e.engineFromAnswer({ engine: "v2" }).manageV2, true);
  assert.deepEqual(e.engineFromAnswer({ engine: "legacy" }), e.LEGACY, "an older server without manageV2");
  assert.deepEqual(e.engineFromAnswer(null), e.LEGACY);
  assert.equal(e.engineFromAnswer({ engine: "V2" }).engine, "legacy");
});

test("switch off after use: new requests are classic, existing new-engine ones stay reachable", () => {
  const s = e.engineFromAnswer({ engine: "legacy", manageV2: true });
  assert.equal(s.engine, "legacy");
  assert.equal(e.showsV2(s), true);
  assert.equal(e.showsV2(e.LEGACY), false);
});

test("a failed check names its reason and never flips a known engine on a dropped connection", () => {
  assert.equal(e.engineFailure({ message: "Network Error" }), "offline");
  assert.equal(e.engineFailure(http(404)), "not_found");
  assert.equal(e.engineFailure(http(401)), "sign_in");
  assert.equal(e.engineFailure(http(500)), "server");
  const v2 = e.engineFromAnswer({ engine: "v2", manageV2: true });
  assert.deepEqual(e.engineAfterFailure(v2, "offline"), { engine: "v2", manageV2: true, ok: false, failure: "offline" });
  assert.equal(e.engineAfterFailure(null, "offline").engine, "legacy", "no answer yet: classic");
  assert.equal(e.engineAfterFailure(v2, "not_found").engine, "legacy");
  assert.equal(e.engineAfterFailure(v2, "sign_in").engine, "legacy");
});

test("About shows the server and the engine on every build, with a reason and a retry", () => {
  for (const f of ["offline", "not_found", "sign_in", "server"]) {
    assert.ok(hasBoth(e.engineFailureKey(f)), f);
    assert.equal(e.engineNameKey(e.engineAfterFailure(null, f)), "lc2EngineUnknown");
  }
  for (const k of ["lc2EngineNew", "lc2EngineClassic", "lc2EngineClassicManage", "lc2EngineUnknown", "lc2EngineChecking", "lc2EngineRetry", "lc2ServerLabel", "lc2EngineLabel",
    "lc2EngineCheckFailed", "lc2ManageNotice", "lc2ManageOpen", "lc2ManageBack", "lc2EarlierOpen", "lc2EarlierOpenAction"]) assert.ok(hasBoth(k), k);
  assert.equal(e.serverHost("https://staging.example.com/api"), "staging.example.com");
  assert.equal(e.serverHost(""), "-");
  assert.match(read("app/about.tsx"), /\n\s+<ServerInfo \/>/);
  assert.doesNotMatch(read("src/components/ServerInfo.tsx"), /blooddonation\\?\.pk/, "not hidden on any server");
});

test("the Requests tab shows a failed check and both ways between the lists", () => {
  const tab = read("app/(tabs)/requests.tsx");
  for (const id of ["lc-engine-failed", "lc-manage-open", "lc-manage-notice", "lc-earlier-open"]) assert.ok(tab.includes(id), id);
});
