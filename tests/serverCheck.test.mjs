// About screen: why the server could not be reached, and its address.
// Run: node --experimental-strip-types --test tests/serverCheck.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { serverFailure, serverFailureKey, serverHost } from "../src/utils/serverCheck.ts";

test("each failure has its own reason, in English and Urdu", () => {
  const of = (status) => serverFailure(status ? { response: { status } } : new Error("network"));
  assert.deepEqual([0, 404, 401, 403, 500].map(of), ["offline", "not_found", "sign_in", "sign_in", "server"]);
  const tr = readFileSync(`${process.cwd()}/src/i18n/translations.ts`, "utf8");
  for (const f of ["offline", "not_found", "sign_in", "server"]) assert.equal(tr.match(new RegExp(`\\b${serverFailureKey(f)}:`, "g"))?.length, 2, f);
});

test("the host is read from the API address", () => {
  assert.equal(serverHost("https://example.up.railway.app/api"), "example.up.railway.app");
  assert.equal(serverHost(""), "-");
});
