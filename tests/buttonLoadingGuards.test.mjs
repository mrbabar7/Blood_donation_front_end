// Source guards for Issue 9 (button loading). Run: node --test tests/buttonLoadingGuards.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const appButton = read("src/components/AppButton.tsx");
const button = read("src/components/Button.tsx");
const login = read("app/login.tsx");
const role = read("app/role-select.tsx");
const requireMode = read("src/components/RequireMode.tsx");

test("AppButton: inline spinner, loadingLabel, stable height, busy a11y, RTL, press lock", () => {
  assert.match(appButton, /ActivityIndicator/);
  assert.match(appButton, /loadingLabel/);
  assert.match(appButton, /height = 56/);
  assert.match(appButton, /busy: isLoading/);
  assert.match(appButton, /row-reverse/);
  assert.match(appButton, /createPressLock/);
  assert.match(appButton, /variant="buttonText"/);
});

test("AppButton never fades a loading button (no blur-only feedback)", () => {
  assert.match(appButton, /disabled && !isLoading \? 0\.5/);
  assert.doesNotMatch(appButton, /opacity:\s*isLoading\s*\?/);
  assert.doesNotMatch(appButton, /(?<!!)isLoading\s*\?\s*0\.\d/);
});

test("shared Button keeps `loading`, adds isLoading/loadingLabel, inline spinner, press lock", () => {
  assert.match(button, /loading\?: boolean/);
  assert.match(button, /isLoading\?: boolean/);
  assert.match(button, /loadingLabel\?: string/);
  assert.match(button, /createPressLock/);
  assert.doesNotMatch(button, /\(disabled \|\| loading\) && \{ opacity: 0\.5 \}/);
});

test("Login + Sign Up submit and Google use AppButton bound to the real async state", () => {
  assert.match(login, /import AppButton/);
  assert.doesNotMatch(login, /function ActionButton/);
  assert.match(login, /isLoading=\{loading\}/);
  assert.match(login, /isLoading=\{googleLoading\}/);
  assert.match(login, /loggingIn/);
  assert.match(login, /creatingAccountLoading/);
  // loading is always reset in finally
  assert.match(login, /finally \{\s*setLoading\(false\);/);
  assert.match(login, /finally \{\s*setGoogleLoading\(false\);/);
});

test("Continue as Donor/Seeker: real async setRole, loading reset in finally, error surfaced", () => {
  assert.match(role, /isLoading=\{submitting\}/);
  assert.match(role, /await setRole\(selected\)/);
  assert.match(role, /catch \(err: any\)/);
  assert.match(role, /finally \{\s*setSubmitting\(false\);/);
  assert.match(role, /disabled=\{submitting\}/);
});

test("RequireMode switch button is loading-aware and recovers in finally", () => {
  assert.match(requireMode, /isLoading=\{switching\}/);
  assert.match(requireMode, /finally \{\s*setSwitching\(false\);/);
});
