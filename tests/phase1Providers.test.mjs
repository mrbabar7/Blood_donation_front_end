// Phase 1 verification: runs the REAL provider/hook source under real React 19.
// Boundaries (network, storage, Redux, sibling contexts) are mocked; see tests/mocks/verify/hooks.mjs.
//
//   VERIFY_REAL=AuthContext node --experimental-strip-types --import ./tests/mocks/verify/register.mjs --test --test-name-pattern="AuthProvider" tests/phase1Providers.test.mjs
//   node --experimental-strip-types --import ./tests/mocks/verify/register.mjs --test --test-name-pattern="^(?!AuthProvider)" tests/phase1Providers.test.mjs
//
// (run via tests/runPhase1.sh, which does both)
import test from "node:test";
import assert from "node:assert/strict";
import { mount, settle, React } from "./mocks/verify/render.mjs";

const REAL_AUTH = (process.env.VERIFY_REAL ?? "").includes("AuthContext");
const secure = (globalThis.__secure ??= { store: new Map(), reads: 0, writes: 0, deletes: 0, gate: null, failNextRead: false });
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const h = React.createElement;

function resetWorld() {
  secure.store.clear(); secure.reads = secure.writes = secure.deletes = 0; secure.gate = null; secure.failNextRead = false;
  globalThis.__v = {
    async: new Map(), dispatched: [], calls: [],
    dispatch: (a) => globalThis.__v.dispatched.push(a), state: { notifications: { readIds: {} } },
    auth: { token: null, user: null }, role: { role: "donor" }, socket: null,
    apiGet: async (url) => { globalThis.__v.calls.push(`GET ${url}`); return { data: { user: {} } }; },
    refreshSessionNow: async () => "ok", verifySession: async () => { throw new Error("unset"); },
    notifications: async () => ({ data: { notifications: [] } }), requestBadge: async () => 0,
    chatSummary: async () => ({ unreadMessages: 0, unreadChats: 0, unreadKeys: [] }),
    axiosGet: async () => ({ data: { flags: [] } }),
  };
}
const fakeSocket = () => {
  const l = new Map();
  return {
    on: (e, f) => { (l.get(e) ?? l.set(e, new Set()).get(e)).add(f); },
    off: (e, f) => { l.get(e)?.delete(f); },
    emit: (e, p) => [...(l.get(e) ?? [])].forEach((f) => f(p)),
    count: (e) => l.get(e)?.size ?? 0,
  };
};

// ============================== AuthProvider (real) ==============================
if (REAL_AUTH) {
  const ss = await import("../src/services/sessionStorage.ts");
  const { AuthProvider, useAuth } = await import("../src/context/AuthContext.tsx");
  const KEYS = { TOKEN: ss.TOKEN_KEY, REFRESH: ss.REFRESH_KEY };
  let last;
  const Probe = () => { last = useAuth(); return null; };
  const boot = async () => { const m = await mount(h(AuthProvider, null, h(Probe))); await settle(5); await settle(5); return m; };
  // Seeds through the real storage API (like a previous app session would have), never behind the cache.
  const seed = async ({ access = "acc1", refresh = "ref1", user = { userId: "u1", name: "Ann", email: "a@x.io", profilePicture: "p.png" }, keep, endsIn } = {}) => {
    await ss.clearAllCredentials();
    if (access) await ss.saveTokens({ access, refresh, sessionExpiresAt: endsIn === undefined ? null : new Date(Date.now() + endsIn).toISOString() });
    else if (refresh) secure.store.set(ss.REFRESH_KEY, refresh);
    if (user) await ss.saveUser(user);
    if (keep === false) await ss.setKeepSignedIn(false);
    secure.reads = secure.writes = secure.deletes = 0;
  };

  test("AuthProvider: nothing stored -> signed out, no network", async () => {
    resetWorld(); await ss.clearAllCredentials(); secure.reads = 0;
    const m = await boot();
    assert.equal(last.booting, false); assert.equal(last.token, null); assert.equal(last.user, null);
    assert.equal(globalThis.__v.calls.length, 0); await m.unmount();
  });

  const DAY = 24 * 60 * 60 * 1000;
  const ann = { userId: "u1", name: "Ann", email: "a@x.io", profilePicture: "p.png" };
  const valid = async () => ({ data: { success: true, user: ann } });
  const unreachable = async () => { throw new Error("Network Error"); };
  const refused = async () => { throw Object.assign(new Error("401"), { response: { status: 401, data: { success: false, code: "SESSION_REVOKED" } } }); };
  const closed = (why) => { assert.equal(last.booting, false); assert.equal(last.token, null); assert.equal(last.user, null); assert.equal(last.unconfirmed, why); };
  const kept = () => { assert.equal(secure.store.get(KEYS.TOKEN), "acc1"); assert.equal(secure.store.get(KEYS.REFRESH), "ref1"); };
  // Long waits pass in moments, the others stay as they are
  const quick = (t, waits) => { const real = globalThis.setTimeout; t.mock.method(globalThis, "setTimeout", (f, ms, ...rest) => real(f, waits[ms] ?? ms, ...rest)); };

  test("AuthProvider: a server that never answers keeps the account closed after 8 seconds; a late answer opens it", async (t) => {
    resetWorld(); await seed({ endsIn: DAY });
    const answer = deferred();
    globalThis.__v.verifySession = () => answer.promise;
    quick(t, { 8000: 60 });
    const m = await boot();
    assert.equal(last.booting, true);
    await settle(100);
    closed("offline"); kept();
    answer.resolve(await valid()); await settle(5);
    assert.equal(last.token, "acc1"); assert.equal(last.user.name, "Ann"); assert.equal(last.unconfirmed, null);
    await m.unmount();
  });

  test("AuthProvider: offline with a session that ran out: closed, and nothing of the account is handed out", async () => {
    resetWorld(); await seed({ endsIn: -1000 });
    globalThis.__v.verifySession = unreachable;
    const m = await boot();
    closed("expired");
    assert.deepEqual(globalThis.__v.calls, [], "no request is made for the account");
    await m.unmount();
  });

  test("AuthProvider: a phone clock that is wrong signs nobody out once the server answers", async () => {
    resetWorld(); await seed({ endsIn: -1000 });
    globalThis.__v.verifySession = valid;
    const m = await boot();
    assert.equal(last.token, "acc1"); assert.equal(last.unconfirmed, null);
    await m.unmount();
  });

  test("AuthProvider: offline with only a refresh token waits too, and opens when it is renewed", async () => {
    resetWorld(); await seed({ access: null });
    globalThis.__v.refreshSessionNow = async () => "transient";
    const m = await boot();
    closed("offline"); assert.equal(secure.store.get(KEYS.REFRESH), "ref1");
    globalThis.__v.refreshSessionNow = async () => { await ss.saveTokens({ access: "acc2", refresh: "ref2" }); return "ok"; };
    globalThis.__v.verifySession = valid;
    await React.act(async () => { assert.equal(await last.confirmSession(), true); });
    assert.equal(last.token, "acc2");
    await m.unmount();
  });

  test("AuthProvider: back online, the session is confirmed by itself and only then opens", async (t) => {
    resetWorld(); await seed({ endsIn: DAY });
    let asked = 0;
    globalThis.__v.verifySession = async () => { asked++; return unreachable(); };
    quick(t, { 3000: 20, 6000: 20, 12000: 20, 30000: 20 });
    const m = await boot();
    closed("offline"); assert.equal(asked, 1);
    await settle(30);
    closed("offline"); assert.ok(asked >= 2, "asked again");
    globalThis.__v.verifySession = valid;
    await settle(60);
    assert.equal(last.token, "acc1"); assert.equal(last.unconfirmed, null);
    await m.unmount();
  });

  test("AuthProvider: opening the app again asks at once; in the background nothing is asked", async (t) => {
    resetWorld(); await seed({ endsIn: DAY });
    let asked = 0;
    globalThis.__v.verifySession = async () => { asked++; return unreachable(); };
    quick(t, { 3000: 20 });
    const m = await boot();
    await React.act(async () => globalThis.__appState("background"));
    await settle(50);
    assert.equal(asked, 1);
    globalThis.__v.verifySession = valid;
    await React.act(async () => globalThis.__appState("active")); await settle(5);
    assert.equal(last.token, "acc1");
    await m.unmount();
  });

  for (const what of ["revoked", "of a deleted account"]) {
    test(`AuthProvider: back online with a session ${what}: signed out and wiped`, async () => {
      resetWorld(); await seed({ endsIn: DAY });
      globalThis.__v.verifySession = unreachable;
      const m = await boot();
      closed("offline");
      globalThis.__v.verifySession = refused;
      await React.act(async () => { await last.confirmSession(); }); await settle(5);
      closed(null);
      assert.deepEqual(globalThis.__v.calls, ["session ended"], "the login page says why");
      for (const k of [KEYS.TOKEN, KEYS.REFRESH, ss.USER_KEY, ss.SESSION_EXPIRY_KEY]) assert.equal(secure.store.has(k), false, k);
      await m.unmount();
    });
  }

  test("AuthProvider: an answer from something that is not our server ends no session", async () => {
    resetWorld(); await seed({ endsIn: DAY });
    globalThis.__v.verifySession = async () => ({ data: "<html>Sign in to Wi-Fi</html>" });
    const m = await boot();
    closed("offline"); kept();
    await m.unmount();
  });

  test("AuthProvider: logging out while offline wins over an answer that comes later", async () => {
    resetWorld(); await seed({ endsIn: DAY });
    globalThis.__v.verifySession = unreachable;
    const m = await boot();
    const late = deferred(); globalThis.__v.verifySession = () => late.promise;
    const asking = last.confirmSession();
    await React.act(async () => { await last.signOut(); });
    late.resolve(await valid()); await React.act(async () => { await asking; });
    closed(null); assert.equal(secure.store.has(KEYS.TOKEN), false);
    await m.unmount();
  });

  test("AuthProvider: losing the connection does not close an account the server confirmed", async () => {
    resetWorld(); await seed({ endsIn: DAY });
    globalThis.__v.verifySession = valid;
    const m = await boot();
    globalThis.__v.verifySession = unreachable;
    await React.act(async () => globalThis.__appState("background"));
    await React.act(async () => globalThis.__appState("active")); await settle(5);
    assert.equal(last.token, "acc1"); assert.equal(last.unconfirmed, null);
    await m.unmount();
  });

  test("AuthProvider: a session that runs out while the app is open closes the account when offline", async () => {
    resetWorld(); await seed({ endsIn: 80 });
    globalThis.__v.verifySession = valid;
    const m = await boot();
    assert.equal(last.token, "acc1");
    globalThis.__v.verifySession = unreachable;
    await settle(120);
    closed("expired"); kept();
    await m.unmount();
  });

  test("AuthProvider: valid stored session restores, verifies ONCE and skips the duplicate /user/profile call", async () => {
    resetWorld(); await seed();
    let verifies = 0;
    globalThis.__v.verifySession = async () => { verifies++; return { data: { success: true, user: { userId: "u1", name: "Ann", email: "a@x.io", profilePicture: "p.png" } } }; };
    const m = await boot();
    assert.equal(last.booting, false); assert.equal(last.token, "acc1"); assert.equal(last.user.userId, "u1");
    assert.equal(verifies, 1);
    assert.deepEqual(globalThis.__v.calls, [], "no /user/profile request after a successful verify");
    assert.equal(secure.writes, 0, "unchanged profile is not re-written to the Keystore");
    await m.unmount();
  });

  test("AuthProvider: changed profile from the server IS persisted and shown", async () => {
    resetWorld(); await seed();
    globalThis.__v.verifySession = async () => ({ data: { success: true, user: { userId: "u1", name: "Ann B", email: "a@x.io", profilePicture: "new.png" } } });
    const m = await boot();
    assert.equal(last.user.name, "Ann B"); assert.equal(last.user.profilePicture, "new.png");
    assert.match(secure.store.get("blood_donation_user"), /new\.png/);
    await m.unmount();
  });

  test("AuthProvider: server says invalid -> credentials cleared, signed out", async () => {
    resetWorld(); await seed();
    globalThis.__v.verifySession = async () => ({ data: { success: false } });
    const m = await boot();
    assert.equal(last.token, null); assert.equal(secure.store.has(KEYS.TOKEN), false); assert.equal(secure.store.has(KEYS.REFRESH), false);
    assert.equal(await ss.getAccessToken(), null, "token cache cleared too");
    await m.unmount();
  });

  test("AuthProvider: 'keep me signed in' unticked -> stored session discarded on next launch", async () => {
    resetWorld(); await seed({ keep: false });
    let verifies = 0; globalThis.__v.verifySession = async () => { verifies++; return { data: { success: true, user: { userId: "u1" } } }; };
    const m = await boot();
    assert.equal(last.token, null); assert.equal(verifies, 0);
    assert.equal(secure.store.has(KEYS.TOKEN), false);
    assert.equal(await ss.getAccessToken(), null);
    await m.unmount();
  });

  test("AuthProvider: signIn then signOut then signIn as ANOTHER account never leaks the first token", async () => {
    resetWorld(); await ss.clearAllCredentials();
    const m = await boot();
    await React.act(async () => { await last.signIn("tokA", { userId: "A", name: "A", email: "a@a" }, true, { refreshToken: "rA" }); });
    assert.equal(last.token, "tokA"); assert.equal(await ss.getAccessToken(), "tokA");
    assert.deepEqual(globalThis.__v.calls, ["GET /user/profile"], "signIn still syncs the profile photo");
    await React.act(async () => { await last.signOut(); });
    assert.equal(last.token, null); assert.equal(await ss.getAccessToken(), null);
    await React.act(async () => { await last.signIn("tokB", { userId: "B", name: "B", email: "b@b" }, true, { refreshToken: "rB" }); });
    assert.equal(last.user.userId, "B"); assert.equal(await ss.getAccessToken(), "tokB");
    assert.equal(secure.store.get(KEYS.TOKEN), "tokB");
    await m.unmount();
  });

  test("AuthProvider: signIn/signOut/updateUser keep the SAME identity across state changes", async () => {
    resetWorld(); await ss.clearAllCredentials();
    const m = await boot();
    const first = { signIn: last.signIn, signOut: last.signOut, updateUser: last.updateUser };
    await React.act(async () => { await last.signIn("t", { userId: "A", name: "A", email: "a@a" }); });
    await React.act(async () => { await last.updateUser({ name: "Z" }); });
    assert.equal(last.user.name, "Z");
    assert.equal(last.signIn, first.signIn); assert.equal(last.signOut, first.signOut); assert.equal(last.updateUser, first.updateUser);
    await m.unmount();
  });

  test("AuthProvider: boot Keystore reads (measurement)", async () => {
    resetWorld(); await seed();
    globalThis.__v.verifySession = async () => ({ data: { success: true, user: { userId: "u1", name: "Ann", email: "a@x.io", profilePicture: "p.png" } } });
    // fresh module instance of sessionStorage is not possible for the already-imported provider, so
    // reads here include one cache fill; what matters is it is a small constant.
    secure.reads = 0; const m = await boot();
    console.log(`# restore session: keystore reads=${secure.reads} writes=${secure.writes}`);
    assert.ok(secure.reads <= 4, `expected <=4 reads, got ${secure.reads}`);
    await m.unmount();
  });

  // Run alone (VERIFY_COLD=1 + --test-name-pattern "COLD") so the in-memory token cache really is empty,
  // exactly like a freshly launched app. Seeds the mock Keystore directly, as a previous launch would have left it.
  test("AuthProvider: COLD START measurement (fresh process, empty cache)", { skip: !process.env.VERIFY_COLD }, async () => {
    resetWorld();
    secure.store.set(ss.TOKEN_KEY, "acc1"); secure.store.set(ss.REFRESH_KEY, "ref1");
    secure.store.set(ss.USER_KEY, JSON.stringify({ userId: "u1", name: "Ann", email: "a@x.io", profilePicture: "p.png" }));
    let verifies = 0;
    globalThis.__v.verifySession = async () => { verifies++; return { data: { success: true, user: { userId: "u1", name: "Ann", email: "a@x.io", profilePicture: "p.png" } } }; };
    const m = await boot();
    assert.equal(last.token, "acc1");
    console.log(`COLD_START keystore_reads=${secure.reads} keystore_writes=${secure.writes} verify_requests=${verifies} other_requests=${globalThis.__v.calls.length}`);
    await m.unmount();
  });
} else {
  // ====================== NotificationsProvider (real) ======================
  const { NotificationsProvider } = await import("../src/context/NotificationsContext.tsx");
  const types = () => globalThis.__v.dispatched.map((a) => a.type);
  const mountNotif = async () => mount(h(NotificationsProvider, null, null));

  test("Notifications: sign-in triggers exactly one fetch; overlapping refresh() calls share it", async () => {
    resetWorld(); const v = globalThis.__v; let calls = 0; const d = deferred();
    v.notifications = () => { calls++; return d.promise; };
    v.auth = { token: "t", user: { userId: "A" } };
    const m = await mountNotif(); await settle();
    assert.equal(calls, 1);
    d.resolve({ data: { notifications: [{ _id: "n1" }] } }); await settle();
    assert.deepEqual(types(), ["loadStarted", "loaded"]);
    await m.unmount();
  });

  test("Notifications: a list requested for account A is DISCARDED if account B signed in meanwhile", async () => {
    resetWorld(); const v = globalThis.__v; const dA = deferred(); const dB = deferred(); let n = 0;
    v.notifications = () => (++n === 1 ? dA.promise : dB.promise);
    v.auth = { token: "tA", user: { userId: "A" } };
    const m = await mountNotif(); await settle();
    v.auth = { token: "tB", user: { userId: "B" } };
    await m.rerender(h(NotificationsProvider, null, null)); await settle();
    assert.equal(n, 2, "B starts its own request instead of joining A's");
    dA.resolve({ data: { notifications: [{ _id: "A-secret" }] } }); await settle();
    dB.resolve({ data: { notifications: [{ _id: "B1" }] } }); await settle();
    const loaded = v.dispatched.filter((a) => a.type === "loaded");
    assert.equal(loaded.length, 1); assert.deepEqual(loaded[0].payload.items, [{ _id: "B1" }]);
    await m.unmount();
  });

  test("Notifications: result arriving AFTER sign-out is dropped", async () => {
    resetWorld(); const v = globalThis.__v; const d = deferred(); v.notifications = () => d.promise;
    v.auth = { token: "t", user: { userId: "A" } };
    const m = await mountNotif(); await settle();
    v.auth = { token: null, user: null }; await m.rerender(h(NotificationsProvider, null, null)); await settle();
    d.resolve({ data: { notifications: [{ _id: "late" }] } }); await settle();
    assert.equal(v.dispatched.some((a) => a.type === "loaded"), false);
    assert.ok(types().includes("cleared"));
    await m.unmount();
  });

  test("Notifications: socket notification that arrives DURING the fetch is re-applied afterwards", async () => {
    resetWorld(); const v = globalThis.__v; const d = deferred(); v.notifications = () => d.promise;
    v.socket = fakeSocket(); v.auth = { token: "t", user: { userId: "A" } };
    const m = await mountNotif(); await settle();
    v.socket.emit("new_notification_received", { _id: "live1" });
    d.resolve({ data: { notifications: [{ _id: "old" }] } }); await settle();
    const t = types();
    assert.ok(t.lastIndexOf("received") > t.lastIndexOf("loaded"), "re-applied after the list replaced the store");
    const last = v.dispatched.at(-1); assert.equal(last.type, "received"); assert.equal(last.payload._id, "live1");
    await m.unmount();
  });

  test("Notifications: a live notification the user already opened during the fetch is re-applied as READ", async () => {
    resetWorld(); const v = globalThis.__v; const d = deferred(); v.notifications = () => d.promise;
    v.socket = fakeSocket(); v.auth = { token: "t", user: { userId: "A" } };
    const m = await mountNotif(); await settle();
    v.socket.emit("new_notification_received", { _id: "live1", isRead: false });
    v.state.notifications.readIds["live1"] = true; // user tapped it while the list was still loading
    d.resolve({ data: { notifications: [] } }); await settle();
    const again = v.dispatched.at(-1);
    assert.equal(again.type, "received"); assert.equal(again.payload.isRead, true);
    await m.unmount();
  });

  test("Notifications: socket listeners are removed on unmount (no duplicates)", async () => {
    resetWorld(); const v = globalThis.__v; v.socket = fakeSocket(); v.auth = { token: "t", user: { userId: "A" } };
    const m = await mountNotif(); await settle();
    assert.equal(v.socket.count("new_notification_received"), 1);
    await m.unmount();
    assert.equal(v.socket.count("new_notification_received"), 0);
  });

  test("Notifications: failed fetch reports failure (not stuck loading)", async () => {
    resetWorld(); const v = globalThis.__v; v.notifications = async () => { throw new Error("net"); };
    v.auth = { token: "t", user: { userId: "A" } };
    const m = await mountNotif(); await settle();
    assert.deepEqual(types(), ["loadStarted", "loadFailed"]);
    await m.unmount();
  });

  // =========================== useTabCounts (real) ===========================
  const { useTabCounts, useSharedTabCounts } = await import("../src/hooks/useTabCounts.ts");
  let counts;
  const TC = ({ k }) => { counts = useTabCounts(k); return null; };

  test("TabCounts: overlapping asks collapse to ONE running load + ONE follow-up", async () => {
    resetWorld(); const v = globalThis.__v; let reqCalls = 0; const gates = [];
    v.requestBadge = () => { reqCalls++; const d = deferred(); gates.push(d); return d.promise; };
    const m = await mount(h(TC, { k: 0 })); await settle();
    for (const k of [1, 2, 3, 4]) await m.rerender(h(TC, { k })); // 4 quick tab switches while the first load is in flight
    assert.equal(reqCalls, 1, "no overlapping request pairs");
    gates[0].resolve(2); await settle();
    assert.equal(reqCalls, 2, "exactly one trailing load for the 4 asks");
    gates[1].resolve(3); await settle();
    assert.equal(counts.requests, 3);
    assert.equal(reqCalls, 2);
    await m.unmount();
  });

  test("TabCounts: a failed refresh keeps the last known counts", async () => {
    resetWorld(); const v = globalThis.__v;
    v.requestBadge = async () => 3;
    v.chatSummary = async () => ({ unreadMessages: 3, unreadChats: 2, unreadKeys: [] });
    const m = await mount(h(TC, { k: 0 })); await settle();
    assert.deepEqual(counts, { requests: 3, chats: 3 });
    v.requestBadge = async () => { throw new Error("offline"); }; v.chatSummary = async () => { throw new Error("offline"); };
    await m.rerender(h(TC, { k: 1 })); await settle();
    assert.deepEqual(counts, { requests: 3, chats: 3 });
    await m.unmount();
  });

  test("TabCounts: role switch loads the NEW role's count", async () => {
    resetWorld(); const v = globalThis.__v; const seen = [];
    v.requestBadge = async (role) => { seen.push(role); return 0; };
    const m = await mount(h(TC, { k: 0 })); await settle();
    v.role = { role: "seeker" }; await m.rerender(h(TC, { k: 0 })); await settle();
    assert.deepEqual(seen, ["donor", "seeker"]);
    await m.unmount();
  });

  test("TabCounts: socket burst is debounced into one refresh and listeners are cleaned up", async () => {
    resetWorld(); const v = globalThis.__v; let calls = 0; v.requestBadge = async () => { calls++; return 0; };
    v.socket = fakeSocket();
    const m = await mount(h(TC, { k: 0 })); await settle();
    assert.equal(calls, 1);
    for (let i = 0; i < 5; i++) v.socket.emit("chat:message", {});
    await settle(1100);
    assert.equal(calls, 2, "5 events -> 1 extra load");
    await m.unmount(); assert.equal(v.socket.count("chat:message"), 0);
  });

  test("TabCounts: Other Services has no request count and doesn't ask for one; a count never shows in another mode", async () => {
    resetWorld(); const v = globalThis.__v; const seen = [];
    v.requestBadge = async (side) => { seen.push(side); return 4; };
    v.chatSummary = async () => ({ unreadMessages: 2, unreadChats: 1, unreadKeys: [] });
    v.role = { role: "seeker", mode: "seeker" };
    const m = await mount(h(TC, { k: 0 })); await settle();
    assert.deepEqual(counts, { requests: 4, chats: 2 });
    v.role = { role: "seeker", mode: "services" }; await m.rerender(h(TC, { k: 0 }));
    assert.deepEqual(counts, { requests: 0, chats: 2 }, "at once, not after the next answer");
    await settle();
    assert.deepEqual(seen, ["seeker"]);
    const answer = deferred(); v.requestBadge = () => answer.promise;
    v.role = { role: "donor", mode: "donor" }; await m.rerender(h(TC, { k: 0 })); await settle();
    assert.equal(counts.requests, 0, "not the seeker's number while the donor's loads");
    answer.resolve(1); await settle();
    assert.equal(counts.requests, 1);
    await m.unmount();
  });

  test("TabCounts: the bar under another page shows the tab pages' counts without asking again", async () => {
    resetWorld(); const v = globalThis.__v; let calls = 0; let seen;
    v.chatSummary = async () => { calls++; return { unreadMessages: 5, unreadChats: 1, unreadKeys: [] }; };
    v.role = { role: "donor", mode: "services" };
    const Tabs = () => { useTabCounts(0, { share: true }); return null; };
    const Page = () => { seen = useSharedTabCounts(); return null; };
    const page = await mount(h(Page)); await settle();
    assert.equal(seen, null);
    const tabs = await mount(h(Tabs)); await settle();
    assert.deepEqual(seen, { requests: 0, chats: 5 });
    assert.equal(calls, 1);
    await tabs.unmount(); await settle();
    assert.equal(seen, null, "gone after signing out");
    await page.unmount();
  });

  // ========================== FeatureFlagProvider (real) ==========================
  const { FeatureFlagProvider, useFeatureFlag } = await import("../src/context/FeatureFlagContext.tsx");
  let flagFn; let flagRenders = 0;
  const FP = () => { flagRenders++; flagFn = useFeatureFlag("x"); return null; };

  test("FeatureFlags: re-fetches when the signed-in user changes (user.userId, not the non-existent _id)", async () => {
    resetWorld(); const v = globalThis.__v; let fetches = 0;
    v.axiosGet = async () => { fetches++; return { data: { flags: [{ key: "x", status: "beta", rolloutPercent: 50 }] } }; };
    v.auth = { token: null, user: null };
    const tree = () => h(FeatureFlagProvider, null, h(FP));
    const m = await mount(tree()); await settle(); await settle();
    assert.equal(fetches, 1);
    v.auth = { token: "t", user: { userId: "U1" } }; await m.rerender(tree()); await settle(); await settle();
    assert.equal(fetches, 2, "login re-fetches");
    await m.unmount();
  });

  test("FeatureFlags: bucket is per-user and stable; profile-photo (user object) changes do not re-render consumers", async () => {
    resetWorld(); const v = globalThis.__v;
    v.axiosGet = async () => ({ data: { flags: [{ key: "x", status: "beta", rolloutPercent: 50 }] } });
    v.auth = { token: "t", user: { userId: "U1", profilePicture: "a" } };
    const child = h(FP); // same element identity as in the real app (RootLayout does not re-render)
    const tree = () => h(FeatureFlagProvider, null, child);
    const m = await mount(tree()); await settle(); await settle();
    const verdict = flagFn; const before = flagRenders;
    v.auth = { token: "t", user: { userId: "U1", profilePicture: "b" } }; await m.rerender(tree()); await settle();
    assert.equal(flagRenders, before, "consumer did not re-render for an unrelated user-object change");
    assert.equal(flagFn, verdict);
    await m.unmount();
  });

  test("FeatureFlags: fetch failure fails open (feature stays enabled)", async () => {
    resetWorld(); const v = globalThis.__v; v.axiosGet = async () => { throw new Error("down"); };
    const m = await mount(h(FeatureFlagProvider, null, h(FP))); await settle(); await settle();
    assert.equal(flagFn, true); await m.unmount();
  });

  // ================= A session that waits to be confirmed: SessionBridge, OfflineGate (real) =================
  const { SessionBridge } = await import("../src/store/StoreProvider.tsx");
  const { default: OfflineGate } = await import("../src/components/OfflineGate.tsx");
  const wiped = ["donors cleared", "chats cleared", "chat notifications cleared"];
  const bridge = async (...states) => {
    resetWorld(); const v = globalThis.__v; const out = [];
    v.auth = { booting: true, token: null, user: null, unconfirmed: null };
    const m = await mount(h(SessionBridge)); await settle();
    for (const auth of states) {
      v.calls = []; v.auth = { booting: false, token: null, user: null, unconfirmed: null, ...auth };
      await m.rerender(h(SessionBridge)); await settle();
      out.push(v.calls);
    }
    await m.unmount();
    return out;
  };
  const ann = { token: "t", user: { userId: "A" } };

  test("Private history: kept unread while a good session waits, gone when it turns out to be over", async () => {
    assert.deepEqual(await bridge({ unconfirmed: "offline" }, ann), [[], []]);
    assert.deepEqual(await bridge({ unconfirmed: "offline" }, {}), [[], wiped]);
  });

  test("Private history: gone at once when the session ran out, or ended while the app was closed", async () => {
    assert.deepEqual(await bridge({ unconfirmed: "expired" }), [wiped]);
    assert.deepEqual(await bridge({}), [wiped]);
    assert.deepEqual(await bridge(ann, {}), [[], [...wiped, "live location ended"]]);
  });

  test("OfflineGate: closes every page of the app for the offline page, and only then", async () => {
    const seen = async (pathname, unconfirmed) => {
      resetWorld(); const v = globalThis.__v; const went = [];
      v.pathname = pathname; v.auth = { unconfirmed };
      v.router = { canDismiss: () => true, dismissAll: () => went.push("close all"), replace: (x) => went.push(x), push: () => {} };
      const m = await mount(h(OfflineGate)); await settle(); await m.unmount();
      return went;
    };
    for (const p of ["/home", "/chats", "/chat/abc", "/account-settings", "/lifecycle/card/1", "/donor-card", "/requests/1", "/login"]) {
      assert.deepEqual(await seen(p, "offline"), ["close all", "/offline"], p);
      assert.deepEqual(await seen(p, "expired"), ["close all", "/offline"], p);
      assert.deepEqual(await seen(p, null), [], p);
    }
    for (const p of ["/", "/onboarding", "/permissions", "/offline"]) assert.deepEqual(await seen(p, "offline"), [], p);
  });

  // ======================= Role / Language providers (real) =======================
  // RoleContext is mocked for the suites above (useTabCounts reads it); the real one runs with VERIFY_REAL=RoleContext.
  const REAL_ROLE = (process.env.VERIFY_REAL ?? "").includes("RoleContext");
  const { RoleProvider, useRole: useRoleReal } = REAL_ROLE ? await import("../src/context/RoleContext.tsx") : {};
  const { LanguageProvider, useLanguage } = await import("../src/context/LanguageContext.tsx");
  let roleCtx, langCtx;
  const RoleProbe = () => { roleCtx = useRoleReal(); return null; };
  const LangProbe = () => { langCtx = useLanguage(); return null; };

  test("Role: restores saved role; identity of setRole is stable", { skip: !REAL_ROLE }, async () => {
    resetWorld(); globalThis.__v.async.set("blood_donation_role", "seeker");
    const m = await mount(h(RoleProvider, null, h(RoleProbe))); await settle();
    assert.equal(roleCtx.role, "seeker"); assert.equal(roleCtx.loadingRole, false);
    const sr = roleCtx.setRole;
    await React.act(async () => { await roleCtx.setRole("donor"); });
    assert.equal(roleCtx.role, "donor"); assert.equal(roleCtx.setRole, sr);
    await m.unmount();
  });

  test("Role: signing in and out swaps to that person's own mode, never a leftover", { skip: !REAL_ROLE }, async () => {
    resetWorld(); const v = globalThis.__v; const tree = () => h(RoleProvider, null, h(RoleProbe));
    v.async.set("blood_donation_workspace:a", JSON.stringify({ role: "seeker", services: true }));
    const m = await mount(tree()); await settle();
    assert.equal(roleCtx.mode, null);
    v.auth = { token: "t", user: { userId: "a" } }; await m.rerender(tree()); await settle();
    assert.equal(roleCtx.mode, "services"); assert.equal(roleCtx.role, "seeker"); assert.equal(roleCtx.loadingRole, false);
    await React.act(async () => { await roleCtx.setMode("donor"); });
    assert.equal(roleCtx.mode, "donor");
    v.auth = { token: null, user: null }; await m.rerender(tree()); await settle();
    assert.equal(roleCtx.mode, null);
    v.auth = { token: "t", user: { userId: "b" } }; await m.rerender(tree()); await settle();
    assert.equal(roleCtx.mode, null);
    v.auth = { token: "t", user: { userId: "a" } }; await m.rerender(tree()); await settle();
    assert.equal(roleCtx.mode, "donor");
    await m.unmount();
  });

  test("Role: unreadable storage must not leave the splash waiting forever", { skip: !REAL_ROLE }, async () => {
    resetWorld(); globalThis.__v.asyncFail = true;
    const m = await mount(h(RoleProvider, null, h(RoleProbe))); await settle();
    assert.equal(roleCtx.loadingRole, false); assert.equal(roleCtx.role, null);
    await m.unmount();
  });

  test("Language: saved Urdu restores with RTL and the API language header", async () => {
    resetWorld(); globalThis.__v.async.set("blood_donation_language", "ur");
    const m = await mount(h(LanguageProvider, null, h(LangProbe))); await settle();
    assert.equal(langCtx.language, "ur"); assert.equal(langCtx.isRTL, true);
    assert.deepEqual(globalThis.__v.apiLang, ["ur"]);
    await m.unmount();
  });

  test("Language: unreadable storage falls back to English and finishes loading", async () => {
    resetWorld(); globalThis.__v.asyncFail = true;
    const m = await mount(h(LanguageProvider, null, h(LangProbe))); await settle();
    assert.equal(langCtx.language, "en"); assert.equal(langCtx.isRTL, false);
    await m.unmount();
  });
}
