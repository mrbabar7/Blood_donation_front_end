// Profile: what each mode shows, donor registration states, the confirmation after changing
// mode, the registration form's checks, one logout everywhere, and the account's push switch.
// Run: node --experimental-strip-types --test tests/profileStage1.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addressText, donorAfter, primaryAddress, profileSections, showsDonorBadge } from "../src/profile/profileModel.ts";
import { GENDERS, missingField, phoneFrom, phonePrefix, phoneTyped } from "../src/profile/registrationRules.ts";
import { modeFailedToast, modeToast } from "../src/navigation/modeToast.ts";
import { translations } from "../src/i18n/translations.ts";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const loading = { status: "loading" };
const registered = { status: "registered", donor: { bloodType: "A+" } };

test("only Donor mode shows donor content, whatever the account is registered as", () => {
  for (const status of ["loading", "failed", "unregistered", "registered"]) {
    assert.deepEqual(profileSections("seeker", status), ["request"]);
    assert.deepEqual(profileSections("services", status), ["details"]);
    assert.deepEqual(profileSections(null, status), ["details"]);
    assert.equal(showsDonorBadge("seeker", status), false);
    assert.equal(showsDonorBadge("services", status), false);
  }
  assert.deepEqual(profileSections("donor", "registered"), ["identity"]);
  assert.deepEqual(profileSections("donor", "unregistered"), ["invitation", "details"]);
  assert.deepEqual(profileSections("donor", "loading"), ["donorLoading"]);
  assert.deepEqual(profileSections("donor", "failed"), ["donorFailed"]);
  assert.deepEqual(["loading", "failed", "unregistered", "registered"].filter((s) => showsDonorBadge("donor", s)), ["registered"]);
});

test("a failed request never means 'not a donor'", () => {
  assert.deepEqual(donorAfter(loading, null), { status: "failed" });
  assert.deepEqual(donorAfter(loading, {}), { status: "failed" });
  assert.deepEqual(donorAfter(registered, null), registered);
  assert.deepEqual(donorAfter({ status: "unregistered" }, null), { status: "unregistered" });
  assert.deepEqual(donorAfter({ status: "failed" }, { registered: true, donor: { bloodType: "A+" } }), registered);
  assert.deepEqual(donorAfter(registered, { registered: false, donor: null }), { status: "unregistered" });
});

test("primary address: the marked one, else the first; the city is not said twice", () => {
  const list = [{ _id: "1" }, { _id: "2", isPrimary: true }];
  assert.equal(primaryAddress(list)._id, "2");
  assert.equal(primaryAddress([{ _id: "1" }])._id, "1");
  for (const none of [[], null, undefined]) assert.equal(primaryAddress(none), null);
  assert.equal(addressText({ addressLine: "House 12", city: "Lahore" }), "House 12, Lahore");
  assert.equal(addressText({ addressLine: "House 12, lahore", city: "Lahore" }), "House 12, lahore");
  assert.equal(addressText({ addressLine: "", city: "Lahore" }), "Lahore");
});

test("registration asks for each answer in turn, and only accepts 18 to 65", () => {
  const all = { fullName: "Saba", age: "30", gender: "Female", bloodType: "A+", mobileNumber: "+92 3001234567" };
  assert.equal(missingField(all), null);
  for (const age of ["18", "65"]) assert.equal(missingField({ ...all, age }), null);
  for (const age of ["", "17", "66"]) assert.equal(missingField({ ...all, age }).body, "validAge18to65");
  assert.equal(missingField({ ...all, fullName: "  " }).body, "fillFullName");
  assert.equal(missingField({ ...all, gender: "" }).body, "selectYourGender");
  assert.equal(missingField({ ...all, bloodType: "" }).body, "selectYourBloodGroup");
  for (const mobileNumber of ["", "+92 "]) assert.equal(missingField({ ...all, mobileNumber }).body, "enterMobileNumber");
  assert.deepEqual(GENDERS, ["Male", "Female", "Other"]); // what is saved, also when the page is in Urdu
});

test("mobile number: +92 is added once, another country's code is kept", () => {
  assert.equal(phoneFrom("3001234567"), "+92 3001234567");
  assert.equal(phoneFrom("+92 300"), "+92 300");
  assert.equal(phoneTyped("+92 300"), "300");
  assert.equal(phoneFrom("+44 20"), "+44 20");
  assert.equal(phonePrefix("+44 20"), undefined);
  assert.equal(phonePrefix(""), "+92");
});

test("changing mode is confirmed, and a failure says which mode is still on and offers Retry", () => {
  for (const lang of ["en", "ur"]) {
    const t = (k) => translations[lang][k];
    const titles = ["donor", "seeker", "services"].map((m) => modeToast(t, m)).map((m) => (assert.ok(m.title && m.body && !m.action), m.title));
    assert.equal(new Set(titles).size, 3);
    let retried = 0;
    const failed = modeFailedToast(t, "seeker", () => retried++);
    assert.equal(failed.body, translations[lang].modeStillSeeker);
    assert.equal(failed.tone, "failed");
    failed.action.onPress();
    assert.equal(retried, 1);
  }
  assert.equal(modeFailedToast((k) => k, null, () => {}).body, undefined);
});

test("the confirmation is shown only after the mode is saved", () => {
  const s = read("src/navigation/useModeSwitch.ts");
  assert.ok(s.indexOf("await setMode(next)") < s.indexOf("showToast(modeToast("));
});

test("there is one logout, it asks first, and Profile and the drawer both use it", () => {
  for (const f of ["app/(tabs)/profile.tsx", "src/components/SideDrawer.tsx"]) {
    const s = read(f);
    assert.match(s, /useLogout\(\)/, f);
    assert.doesNotMatch(s, /authApi|signOut/, f);
  }
  const s = read("src/context/LogoutContext.tsx");
  assert.match(s, /label: t\("logOut"\), variant: "danger", onPress: leave/);
});

test("the main push switch is saved on the account, not on the donor profile", () => {
  const s = read("app/notification-preferences.tsx");
  assert.doesNotMatch(s, /donorApi/);
  assert.match(s, /\["pushEnabled", "pushNotifications"/);
  assert.match(s, /updatePreferences\(\{ notificationPrefs: \{ \[key\]: value \} \}\)/);
});

test("Profile claims no verification", () => {
  for (const f of ["app/(tabs)/profile.tsx", "src/profile/ProfileSections.tsx"]) assert.doesNotMatch(read(f), /verified/i, f);
});

test("while logging out, the text keeps its space inside the dialog", () => {
  const modal = readFileSync(new URL("../src/components/AppModal.tsx", import.meta.url), "utf8");
  assert.match(modal, /contentContainerStyle=\{\[styles\.body, busy && styles\.bodyAlone\]\}/);
  assert.match(modal, /bodyAlone: \{ paddingBottom: 2\d \}/);
});
