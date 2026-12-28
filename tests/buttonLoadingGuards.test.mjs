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
  assert.match(appButton, /height = 54/);
  assert.match(appButton, /busy: isLoading/);
  assert.match(appButton, /row-reverse/);
  assert.match(appButton, /createPressLock/);
  assert.match(appButton, /variant="buttonText"/);
});

test("AppButton never fades a loading button (no blur-only feedback)", () => {
  assert.match(appButton, /const off = disabled && !isLoading;/);
  assert.doesNotMatch(appButton, /opacity:/);
  assert.doesNotMatch(appButton, /opacity:\s*isLoading\s*\?/);
  assert.doesNotMatch(appButton, /(?<!!)isLoading\s*\?\s*0\.\d/);
});

test("the other main buttons are AppButton under their own names, so they share its lock and spinner", () => {
  assert.match(button, /loading\?: boolean/);
  assert.match(button, /loadingLabel\?: string/);
  assert.match(button, /<AppButton [^>]*isLoading=\{loading\}/);
  assert.match(read("src/components/DesignKit.tsx"), /export function LargeButton[\s\S]{0,1200}<AppButton/);
  assert.match(read("src/components/AuthKit.tsx"), /export function PrimaryButton[\s\S]{0,1200}<AppButton/);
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

test("Continue as Donor/Seeker: real async setMode, loading reset in finally, error surfaced", () => {
  assert.match(role, /isLoading=\{submitting\}/);
  assert.match(role, /await setMode\(selected\)/);
  assert.match(role, /catch \(err: any\)/);
  assert.match(role, /finally \{\s*setSubmitting\(false\);/);
  assert.match(role, /disabled=\{submitting\}/);
});

test("RequireMode switch button is loading-aware and recovers in finally", () => {
  assert.match(requireMode, /isLoading=\{switching\}/);
  assert.match(requireMode, /finally \{\s*setSwitching\(false\);/);
});
