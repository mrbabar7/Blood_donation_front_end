// Main buttons and inputs stay in reach: over the keyboard, over Android's buttons, in every sheet.
// Run: node --experimental-strip-types --test tests/sheetsAndKeyboard.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { keyboardOverlap } from "../src/utils/keyboardOverlap.ts";
import { scrollToShow } from "../src/utils/keyboardScroll.ts";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const files = ["app", "src"].flatMap((dir) => readdirSync(new URL(`${dir}/`, root), { recursive: true }).filter((f) => f.endsWith(".tsx")).map((f) => `${dir}/${f.replaceAll("\\", "/")}`));
const using = (pattern) => files.filter((f) => pattern.test(read(f))).sort();

test("only the part the keyboard really covers is added below a form", () => {
  assert.equal(keyboardOverlap(844, 544), 300); // Android draws behind the keyboard
  assert.equal(keyboardOverlap(544, 544), 0); // the window was already made smaller
  assert.equal(keyboardOverlap(780, 544), 236); // a tab bar is below the form
  assert.equal(keyboardOverlap(500, 544), 0); // the form ends above the keyboard
  assert.equal(keyboardOverlap(844, null), 0); // closed
  assert.equal(keyboardOverlap(844, 0), 0); // iOS cross-fade transitions report a top of 0
  assert.equal(keyboardOverlap(NaN, 544), 0);
});

test("an input behind the keyboard is scrolled to, and one in view is left alone", () => {
  const page = { offset: 0, top: 100, height: 400, tall: 60 };
  assert.equal(scrollToShow({ ...page, y: 200 }), null);
  const to = scrollToShow({ ...page, y: 600 });
  assert.ok(to > 0 && 600 - to >= 100 && 600 - to + 60 <= 500, `scrolls to ${to}`);
  assert.ok(scrollToShow({ ...page, offset: 300, y: 60 }) < 300);
});

test("a pop-up from the bottom is always the shared sheet", () => {
  // These fill the screen or stand in its middle. Anything else belongs in BottomSheet
  assert.deepEqual(using(/<Modal\b/), [
    "app/donor-card.tsx",
    "src/calls/ui/CallHost.tsx",
    "src/components/AnnouncementModal.tsx",
    "src/components/AppModal.tsx",
    "src/components/BottomSheet.tsx",
    "src/components/CoachMarks.tsx",
    "src/components/FirstRunPermissions.tsx",
    "src/components/LifecycleUnitHistory.tsx",
    "src/components/SideDrawer.tsx",
    "src/components/WhatsNewModal.tsx",
    "src/components/chat/PhotoScreens.tsx",
  ]);
});

test("forms keep clear of the keyboard in the one shared way", () => {
  // The two chats size their list around the composer themselves
  assert.deepEqual(using(/<KeyboardAvoidingView\b/), ["src/components/HelpChat.tsx", "src/components/chat/ConversationScreen.tsx"]);
  for (const f of ["app/login.tsx", "app/otp.tsx", "app/forgot-password.tsx", "app/reset-password.tsx", "app/phone-login.tsx"]) assert.match(read(f), /<AuthPage\b/, f);
  assert.match(read("src/components/AuthKit.tsx"), /<KeyboardFormView\b/);
  for (const f of ["app/lifecycle/new.tsx", "app/organization/apply/[id].tsx", "src/components/KeyboardFormView.tsx", "src/components/BottomSheet.tsx"]) assert.match(read(f), /<KeyboardSafeView\b/, f);
});

test("a sheet closes with Android's Back, its X and a tap outside, but not while it is saving", () => {
  const sheet = read("src/components/BottomSheet.tsx");
  assert.match(sheet, /onRequestClose=/);
  assert.match(sheet, /testID=\{`\$\{testID\}-scrim`\}[^>]*disabled=\{busy\}/);
  assert.match(sheet, /testID=\{`\$\{testID\}-close`\}[^>]*disabled=\{busy\}/);
  assert.match(sheet, /!live\.current\.busy/);
});

test("the keyboard opens over the main buttons: they never move up with the form", () => {
  const safe = read("src/components/KeyboardSafeView.tsx");
  assert.match(safe, /\{content\}\s*\{footer\}/); // beside the part that rises, not inside it
  assert.match(safe, /overlap - under/);
  assert.match(safe, /\.measure\(/); // from the top of the screen, like the keyboard's own place
  assert.match(read("src/components/BottomSheet.tsx"), /<KeyboardSafeView under=\{foot\}/);
  assert.doesNotMatch(read("src/components/StickyFooter.tsx"), /useKeyboardShown/);
  // No form puts its bar inside the rising part
  for (const f of using(/<KeyboardSafeView\b/)) {
    const inside = read(f).match(/<KeyboardSafeView\b(?:[^>{]|\{(?:[^{}]|\{[^{}]*\})*\})*>([\s\S]*?)<\/KeyboardSafeView>/)?.[1] ?? "";
    assert.doesNotMatch(inside, /<(FooterBar|BankFooter)\b/, f);
  }
});
