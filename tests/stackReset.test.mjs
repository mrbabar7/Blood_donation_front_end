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
const { resetTo, goToLogin, signedInStart } = await import("../src/navigation/stackReset.ts");

const TABS = ["home", "requests", "chats", "profile"];
const SCREENS = ["index", "guest-home", "login", "otp", "phone-login", "role-select", "directories", "(tabs)", "organization/index", "organization/org/[orgId]"];
const store = { navigationRef: { isReady: () => true, current: null }, redirects: [], getRouteInfo: () => ({ segments: [] }), linking: { config: {} } };
store.linking.getStateFromPath = (href) => {
  const p = String(href).replace(/^\//, "");
  const leaf = p.startsWith("(tabs)/") ? { name: "(tabs)", state: { routes: [{ name: p.slice(7) }] } } : { name: p === "organization" ? "organization/index" : p };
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
    p.do((r) => resetTo(r, "/organization"));
    assert.deepEqual(p.screens(), ["organization/index"]);
    p.do((r) => resetTo(r, "/(tabs)/home"));
  }
  assert.deepEqual(p.screens(), ["(tabs)"]);
});

test("logout from a tab or from a deeper screen leaves only the guest page", () => {
  for (const open of [["(tabs)"], ["(tabs)", "directories"], ["organization/index", "organization/org/[orgId]"]]) {
    const p = phone(...open);
    p.do((r) => resetTo(r, "/guest-home"));
    assert.deepEqual(p.screens(), ["guest-home"]);
    assert.equal(p.back(), "left the app");
  }
});

test("an ended session shows login with the guest page behind it", () => {
  for (const open of [["(tabs)"], ["(tabs)", "directories"], ["directories"], ["guest-home", "login", "otp"]]) {
    const p = phone(...open);
    p.do((r) => goToLogin(r));
    assert.deepEqual(p.screens(), ["guest-home", "login"]);
    assert.equal(p.back(), "guest-home");
  }
});

test("the start page follows the saved mode", async () => {
  assert.equal(await signedInStart("donor"), "/(tabs)/home");
  assert.equal(await signedInStart(null), "/role-select");
  globalThis.__v.async.set("blood_donation_services_mode", "1");
  assert.equal(await signedInStart("donor"), "/organization");
  globalThis.__v.async.clear();
});

test("no screen crosses between signed in and signed out with a plain replace", () => {
  const allowed = new Set(["app/index.tsx", "app/permissions.tsx", "app/guest/directories.tsx"]); // launch pages, and a guest-to-guest back button
  const walk = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
  const bad = [...walk("app"), ...walk("src")].filter((f) => /\.tsx?$/.test(f) && !allowed.has(f) && f !== "src/navigation/stackReset.ts")
    .filter((f) => /router\.replace\("\/(guest-home|login|role-select)"/.test(fs.readFileSync(path.join(root, f), "utf8")));
  assert.deepEqual(bad, []);
});
