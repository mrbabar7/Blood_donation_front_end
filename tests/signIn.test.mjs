// The rules, messages and Google secret of the sign-in pages.
// Run: node --experimental-strip-types --test tests/signIn.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { nameOf, nameProblem, newPasswordProblem, pakistaniMobile, emailIsWhole } from "../src/account/accountRules.ts";
import { base64Url, sha256 } from "../src/auth/sha256.ts";
import { codeProblem, formProblem, generalNotice, noAnswer, smsProblem } from "../src/auth/problems.ts";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const answer = (status, data = {}) => ({ isAxiosError: true, message: `Request failed with status code ${status}`, response: { status, data } });
const offline = { isAxiosError: true, code: "ERR_NETWORK", message: "Network Error" };

test("names and new passwords follow the server's rules", () => {
  assert.equal(nameProblem(" A "), "authNameShort");
  assert.equal(nameProblem("Al"), null);
  assert.equal(nameProblem("علی"), null);
  assert.equal(nameProblem("a".repeat(60)), null);
  assert.equal(nameProblem("a".repeat(61)), "authNameLong");
  assert.equal(nameOf("  Saba   Khan "), "Saba Khan");
  assert.equal(newPasswordProblem("1234567"), "authPasswordShort");
  assert.equal(newPasswordProblem("12345678"), null);
  assert.equal(newPasswordProblem("a".repeat(128)), null);
  assert.equal(newPasswordProblem("a".repeat(129)), "authPasswordLong");
  assert.ok(emailIsWhole(" Saba@Example.com ") && !emailIsWhole("saba@example"));
});

test("a mobile number is understood however it is typed", () => {
  for (const v of ["300 1234567", "03001234567", "+92 300 1234567", "923001234567", "0092 300-1234567", "۰۳۰۰۱۲۳۴۵۶۷"]) assert.equal(pakistaniMobile(v), "+923001234567", v);
  for (const v of ["", "300123456", "0421234567", "30012345678", "+44 7700 900123"]) assert.equal(pakistaniMobile(v), null, v);
});

test("the Google secret's hash is SHA-256 as the server computes it", () => {
  for (const v of ["", "abc", "a".repeat(55), "a".repeat(56), "a".repeat(64), "a".repeat(200), ...Array.from({ length: 50 }, () => randomBytes(36).toString("hex"))])
    assert.equal(base64Url(sha256(v)), createHash("sha256").update(v).digest("base64url"));
  assert.match(base64Url(sha256("x")), /^[A-Za-z0-9_-]{43}$/);
  assert.match(read("src/auth/pkce.ts"), /uuid\.v4\(\)\}\$\{uuid\.v4\(\)/);
});

test("each problem says what to do, and never shows a technical message", () => {
  assert.equal(formProblem(answer(403, { field: "email", message: "Email not found" })).notice.title, "authWrongTitle");
  assert.equal(formProblem(answer(403, { field: "password" })).notice.title, "authWrongTitle");
  assert.equal(formProblem(answer(403, { field: "email", code: "ACCOUNT_SUSPENDED" })).notice.title, "authSuspendedTitle");
  assert.equal(formProblem(answer(401, { isGoogleUser: true, field: "email" })).notice.title, "authUseGoogleTitle");
  assert.deepEqual(formProblem(answer(400, { field: "email", message: "User already exists" })), { field: "email", text: "User already exists" });
  assert.equal(formProblem(answer(502, "<html>")).notice.title, "authServerTitle");
  assert.equal(formProblem(offline).notice.title, "authOfflineTitle");
  assert.equal(generalNotice(answer(429, { code: "RATE_LIMITED" })).title, "authTooManyTitle");
  assert.equal(noAnswer({ isAxiosError: true, code: "ECONNABORTED" }), true);
  assert.equal(noAnswer(new Error("something in the app")), false);
});

test("codes: a wrong one can be corrected, a cancelled one can't", () => {
  for (const code of ["OTP_INVALID", "OTP_INCORRECT", "OTP_NOT_FOUND", "OTP_EXPIRED", "OTP_ALREADY_USED"]) assert.deepEqual(codeProblem(answer(400, { code })), { code: "authCodeWrong", spent: false });
  assert.deepEqual(codeProblem(answer(429, { code: "OTP_ATTEMPTS_EXCEEDED" })), { code: "authCodeSpent", spent: true });
  assert.equal(codeProblem(offline).notice.tone, "offline");
  assert.deepEqual(smsProblem(answer(429, { code: "OTP_COOLDOWN", retryAfterSeconds: 42 })), { wait: 42 });
  assert.deepEqual(smsProblem(answer(400, { code: "INVALID_PHONE" })), { phone: "authPhoneBad" });
  assert.equal(smsProblem(answer(503, { code: "SMS_NOT_CONFIGURED", message: "developer text" })).notice.title, "authSmsTitle");
  assert.equal(smsProblem(answer(429, { code: "RATE_LIMITED" })).notice.title, "authTooManyTitle");
});

test("nothing about a sign-in is written to the log", () => {
  for (const f of ["app/login.tsx", "app/phone-login.tsx", "app/otp.tsx", "app/forgot-password.tsx", "app/reset-password.tsx", "app/google-auth-success.tsx", "src/auth/googleSignIn.ts", "src/auth/pkce.ts", "src/auth/useFinishSignIn.ts", "src/api/auth.ts"]) assert.doesNotMatch(read(f), /console\./, f);
});

test("code boxes read left to right in Urdu, and Back leaves the code before the page", () => {
  assert.match(read("src/components/AuthKit.tsx"), /boxes: \{ flexDirection: "row"/);
  assert.match(read("src/components/AuthKit.tsx"), /autoComplete="one-time-code"/);
  for (const f of ["app/phone-login.tsx", "app/reset-password.tsx"]) assert.match(read(f), /hardwareBackPress/, f);
});

test("Google sign-in opens the server's own route in each environment, and never another server's", async () => {
  const ts = (await import("typescript")).default;
  const load = (file, need, env) => {
    const module = { exports: {} };
    const js = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    new Function("require", "module", "exports", "process", "__DEV__", js)((id) => need[id] ?? {}, module, module.exports, { env }, false);
    return module.exports;
  };
  const railway = "https://blooddonationbackend-production-d21d4279.up.railway.app";
  const live = "https://blooddonation.pk/api";
  const from = (env) => {
    const config = load("src/config.ts", { "expo-constants": { expoConfig: { extra: { apiUrl: live } } } }, env);
    const posted = [];
    const api = load("src/api/auth.ts", { "../config": config, "../constants/brand": { APP_SCHEME: "blooddonation" }, "./client": { apiClient: { post: (path) => posted.push(path) } } }, env);
    api.authApi.exchangeGoogleCode("c", "v");
    const url = new URL(api.googleAuthUrl("x".repeat(43)).url);
    assert.equal(url.searchParams.get("redirect_uri"), "blooddonation://google-auth-success");
    return { start: url.origin + url.pathname, exchange: config.API_URL.replace(/\/+$/, "") + posted[0], sockets: config.API_URL_SOCKETS };
  };
  const testing = { start: `${railway}/api/auth/google`, exchange: `${railway}/api/auth/google/exchange`, sockets: railway };
  // The live site removes its own /api before the server sees the request
  const production = { start: `${live}/api/auth/google`, exchange: `${live}/api/auth/google/exchange`, sockets: "https://blooddonation.pk" };
  assert.deepEqual(from({ EXPO_PUBLIC_API_URL: railway, EXPO_PUBLIC_API_URL_SOCKETS: railway }), testing);
  assert.deepEqual(from({ EXPO_PUBLIC_API_URL: `${railway}/`, EXPO_PUBLIC_API_URL_SOCKETS: railway }), testing);
  assert.deepEqual(from({ EXPO_PUBLIC_API_URL: live, EXPO_PUBLIC_API_URL_SOCKETS: "https://blooddonation.pk" }), production);
  assert.equal(from({}).start, production.start);
  assert.match(from({ EXPO_PUBLIC_TEST_BUILD: "1" }).start, /\.invalid\//);
});
