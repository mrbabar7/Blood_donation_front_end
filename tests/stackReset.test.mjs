// Run: VERIFY_NODE_MODULES=$PWD/node_modules node --experimental-strip-types --import ./tests/mocks/verify/register.mjs --test tests/stackReset.test.mjs
// Signed-in and signed-out screens must never share a back stack. The helpers run against
// the REAL expo-router actions and the REAL React Navigation stack and tab routers; only
// the device side (react-native, linking) is stubbed.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import Module, { createRequire } from "node:module";

const root = path.resolve(import.meta.dirname, "..");
const require = createRequire(path.join(root, "x.js"));
globalThis.__v = { async: new Map() };
const { resetTo, goToLogin, closeScreensBelow } = await import("../src/navigation/stackReset.ts");
const { currentLink, signedInStart, loadWorkspace, saveWorkspace, loginStart, forgetWorkspace, modeOf, withMode } = await import("../src/navigation/workspaceStore.ts");

const TABS = ["home", "requests", "chats", "profile"];
const SCREENS = ["index", "guest-home", "login", "otp", "phone-login", "role-select", "(tabs)", "organization/workplaces", "organization/org/[orgId]"];
const store = { navigationRef: { isReady: () => true, current: null }, redirects: [], getRouteInfo: () => ({ segments: [] }), linking: { config: {} } };
store.linking.getStateFromPath = (href) => {
  const p = String(href).replace(/^\//, "");
  const leaf = p.startsWith("(tabs)/") ? { name: "(tabs)", state: { routes: [{ name: p.slice(7) }] } } : { name: p };
  return { routes: [{ name: "__root", state: { routes: [leaf] } }] };
};
const stubs = {
  "expo/dom": { IS_DOM: false }, "expo-linking": {}, "react-native": { Platform: { OS: "android" } },
  "./router-store": { store }, "../domComponents/emitDomEvent": new Proxy({}, { get: () => () => false }),
};
const load = Module._load;
Module._load = (id, ...rest) => stubs[id] ?? load(id, ...rest);
const routing = require(path.join(root, "node_modules/expo-router/build/global-state/routing.js"));
const { StackRouter, TabRouter, CommonActions } = require("@react-navigation/routers");
Module._load = load;

// A phone: the root stack, with the tab bar nested in "(tabs)".
function phone(...names) {
  const stack = StackRouter({});
  const tabs = TabRouter({ backBehavior: "firstRoute" });
  const o = { routeNames: SCREENS, routeParamList: {}, routeGetIdList: {} };
  const to = { routeNames: TABS, routeParamList: {}, routeGetIdList: {} };
  const fill = (s) => ({
    ...s,
    routes: s.routes.map((r) => (r.name === "(tabs)" && !r.state ? { ...r, state: tabs.getStateForAction(tabs.getInitialState(to), CommonActions.navigate(r.params?.screen ?? "home"), to) } : r)),
  });
  let s = fill({ ...stack.getInitialState(o), index: names.length - 1, routes: names.map((name, i) => ({ key: `${name}-${i}`, name })) });
  let left = false;
  const rootState = () => ({ key: "root", type: "stack", index: 0, routes: [{ name: "__root", key: "r", state: s }] });
  const dispatch = (a) => {
    const nested = s.routes[s.index].state;
    if (nested && (!a.target || a.target === nested.key)) {
      const n = tabs.getStateForAction(nested, a, to);
      if (n) return void (s = { ...s, routes: s.routes.map((r, i) => (i === s.index ? { ...r, state: n } : r)) });
    }
    const n = stack.getStateForAction(s, a, o);
    if (n) s = fill(n);
    else if (a.type === "GO_BACK") left = true;
    else assert.fail(`the router ignored ${a.type}`);
  };
  store.navigationRef.current = { getRootState: rootState, dispatch, canGoBack: () => s.index > 0 };
  Object.defineProperty(store, "state", { get: rootState, configurable: true });
  const run = () => routing.routingQueue.run(store.navigationRef);
  return {
    do: (fn) => { fn(routing); run(); },
    screens: () => s.routes.map((r) => r.name),
    back: () => { routing.goBack(); run(); return left ? "left the app" : s.routes[s.index].name; },
  };
}

test("the old way really left the guest page under Home", () => {
  const p = phone("guest-home", "login");
  p.do((r) => r.replace("/role-select"));
  p.do((r) => r.replace("/(tabs)/home"));
  assert.deepEqual(p.screens(), ["guest-home", "(tabs)"]);
});

for (const via of [["guest-home", "login"], ["guest-home", "login", "otp"], ["guest-home", "login", "phone-login"], ["login"]]) {
  test(`login from ${via.join(" > ")}: Back from Home leaves the app, never the guest page`, () => {
    const p = phone(...via);
    p.do((r) => resetTo(r, "/role-select"));
    assert.deepEqual(p.screens(), ["role-select"]);
    p.do((r) => resetTo(r, "/(tabs)/home"));
    assert.deepEqual(p.screens(), ["(tabs)"]);
    assert.equal(p.back(), "left the app");
  });
}

test("changing mode ten times leaves exactly one screen open", () => {
  const p = phone("(tabs)");
  for (let i = 0; i < 10; i++) {
    p.do((r) => r.push("/role-select"));
    p.do((r) => resetTo(r, "/(tabs)/home"));
    assert.deepEqual(p.screens(), ["(tabs)"]);
    p.do((r) => r.push("/organization/workplaces"));
    p.do((r) => resetTo(r, "/(tabs)/services"));
    assert.deepEqual(p.screens(), ["(tabs)"]);
  }
  assert.deepEqual(p.screens(), ["(tabs)"]);
});

test("logout from a tab or from a deeper screen leaves only the guest page", () => {
  for (const open of [["(tabs)"], ["(tabs)", "organization/workplaces", "organization/org/[orgId]"]]) {
    const p = phone(...open);
    p.do((r) => resetTo(r, "/guest-home"));
    assert.deepEqual(p.screens(), ["guest-home"]);
    assert.equal(p.back(), "left the app");
  }
});

test("an ended session shows login with the guest page behind it", () => {
  for (const open of [["(tabs)"], ["(tabs)", "organization/workplaces"], ["organization/workplaces"], ["guest-home", "login", "otp"]]) {
    const p = phone(...open);
    p.do((r) => goToLogin(r));
    assert.deepEqual(p.screens(), ["guest-home", "login"]);
    assert.equal(p.back(), "guest-home");
  }
});

test("leaving an organization's page returns to the tabs, also when it was opened first", () => {
  for (const open of [["(tabs)", "organization/workplaces", "organization/org/[orgId]"], ["organization/org/[orgId]"]]) {
    const p = phone(...open);
    p.do((r) => r.dismissTo("/(tabs)/services"));
    assert.deepEqual(p.screens(), ["(tabs)"]);
  }
});

test("switching from the tabs with Other Services behind them keeps only the tabs", () => {
  const p = phone("organization/workplaces", "(tabs)");
  p.do(() => closeScreensBelow(store.navigationRef.current));
  p.do((r) => r.navigate("/(tabs)/home"));
  assert.deepEqual(p.screens(), ["(tabs)"]);
  assert.equal(p.back(), "left the app");
  p.do(() => closeScreensBelow(store.navigationRef.current)); // nothing behind: no change
  assert.deepEqual(p.screens(), ["(tabs)"]);
});

const db = globalThis.__v.async;
test("the start page follows the mode", () => {
  assert.equal(signedInStart("donor"), "/(tabs)/home");
  assert.equal(signedInStart("seeker"), "/(tabs)/home");
  assert.equal(signedInStart("services"), "/(tabs)/services");
  for (const old of ["/organization", "/directories", "/organization?x=1"]) assert.equal(currentLink(old), "/(tabs)/services");
  for (const link of ["/organization/org/1", "/directory/bloodbanks", "/(tabs)/chats"]) assert.equal(currentLink(link), link);
  assert.equal(signedInStart(null), "/role-select");
});

test("Other Services keeps the Donor or Seeker choice underneath", () => {
  const w = withMode({ role: "seeker", services: false }, "services");
  assert.deepEqual(w, { role: "seeker", services: true });
  assert.equal(modeOf(w), "services");
  assert.deepEqual(withMode(w, "donor"), { role: "donor", services: false });
});

test("app update: what the old version saved moves into the account, so nobody chooses again", async () => {
  db.clear();
  db.set("blood_donation_role", "donor").set("blood_donation_services_mode", "1");
  assert.deepEqual(await loadWorkspace("u1"), { role: "donor", services: true });
  assert.deepEqual([...db.keys()], ["blood_donation_workspace:u1"]);
  assert.deepEqual(await loadWorkspace("u1"), { role: "donor", services: true });
});

test("two people on one phone never see each other's mode", async () => {
  db.clear();
  await saveWorkspace("u1", { role: "seeker", services: true });
  assert.deepEqual(await loadWorkspace("u2"), { role: null, services: false });
  assert.equal(await loginStart("u2"), "/role-select");
  assert.equal(await loginStart("u1"), "/(tabs)/services");
});

test("login: a returning account goes back to its mode; a guest's new pick is confirmed first", async () => {
  db.clear();
  await saveWorkspace("u1", { role: "seeker", services: false });
  assert.equal(await loginStart("u1"), "/(tabs)/home");
  assert.equal(await loginStart(undefined), "/role-select");
  await saveWorkspace(null, { role: "donor", services: false });
  assert.equal(await loginStart("u1"), "/role-select");
  assert.deepEqual(await loadWorkspace("u1"), { role: "donor", services: false });
  assert.equal(db.has("blood_donation_role"), false);
});

test("deleting the account forgets its mode; damaged or unreadable storage means no mode", async () => {
  await forgetWorkspace("u1");
  assert.equal(db.size, 0);
  db.set("blood_donation_workspace:u1", "{broken");
  assert.deepEqual(await loadWorkspace("u1"), { role: null, services: false });
  globalThis.__v.asyncFail = true;
  assert.deepEqual(await loadWorkspace("u1"), { role: null, services: false });
  globalThis.__v.asyncFail = false;
  db.clear();
});

test("no screen crosses between signed in and signed out with a plain replace", () => {
  const allowed = new Set(["app/index.tsx", "app/permissions.tsx", "app/guest/directories.tsx"]); // launch pages, and a guest-to-guest back button
  const walk = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
  const bad = [...walk("app"), ...walk("src")].filter((f) => /\.tsx?$/.test(f) && !allowed.has(f) && f !== "src/navigation/stackReset.ts")
    .filter((f) => /router\.replace\("\/(guest-home|login|role-select)"/.test(fs.readFileSync(path.join(root, f), "utf8")));
  assert.deepEqual(bad, []);
});
