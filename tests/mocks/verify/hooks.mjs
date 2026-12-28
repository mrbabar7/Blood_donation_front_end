// Module hooks for tests/phase1Providers.test.mjs.
//  * transpiles the app's real .ts/.tsx sources on the fly (TypeScript compiler API)
//  * maps `react` to a real React install (NODE_PATH-style: VERIFY_NODE_MODULES)
//  * replaces ONLY the boundaries: network, storage, Redux, sibling contexts
// Tests control every mock through globalThis.__v.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const NM = process.env.VERIFY_NODE_MODULES ?? "/home/claude/.npm-global/lib/node_modules";
const req = createRequire(path.join(NM, "x.js"));
const ts = req("typescript");
const here = path.dirname(fileURLToPath(import.meta.url));
const real = new Set((process.env.VERIFY_REAL ?? "").split(",").filter(Boolean));

const g = "new Proxy({}, { get: (_, k) => globalThis.__v[k] })";
const virtual = {
  "api-client": `const v=${g}; export const apiClient={get:(...a)=>v.apiGet(...a)}; export const refreshSessionNow=(...a)=>v.refreshSessionNow(...a); export const reportSessionEnded=()=>{ v.calls.push("session ended"); }; export const setUnauthorizedHandler=()=>{}; export const setCurrentApiLanguage=(l)=>{ (globalThis.__v.apiLang ??= []).push(l); }; export const TOKEN_KEY="accessToken";`,
  "api-auth": `const v=${g}; export const authApi={verifySession:(...a)=>v.verifySession(...a)};`,
  "api-donor": `const v=${g}; export const donorApi={notifications:()=>v.notifications(), notificationsPage:()=>v.notifications(), markAllNotificationsRead:async()=>({})};`,
  "api-requests": `const v=${g}; export const fetchRequestBadge=(role)=>v.requestBadge(role);`,
  "api-chats": `const v=${g}; export const chatsApi={summary:()=>v.chatSummary()};`,
  "chat-push": `export const shownChatNotifications=async()=>[]; export const keepChatNotifications=async()=>{}; export const clearChatNotifications=async()=>{ globalThis.__v.calls.push("chat notifications cleared"); };`,
  "react-native": `const on=new Set(); export const AppState={ currentState:"active", addEventListener:(_,f)=>{ on.add(f); return { remove:()=>on.delete(f) }; } }; export const View=()=>null; export const StyleSheet={absoluteFill:{}}; globalThis.__appState=(s)=>{ AppState.currentState=s; [...on].forEach((f)=>f(s)); };`,
  // What SessionBridge clears: each call is noted
  "chat-cache": `export const clearChatCache=async()=>{ globalThis.__v.calls.push("chats cleared"); };`,
  "donor-cache": `export const clearDonorSearchCache=async()=>{ globalThis.__v.calls.push("donors cleared"); };`,
  "donor-slice": `export const cancelDonorSearch=()=>{}; export const sessionChanged=(p)=>({type:"sessionChanged",payload:p});`,
  "live-share": `export const endAllLiveShares=()=>{ globalThis.__v.calls.push("live location ended"); };`,
  "react-redux": `export const Provider=({children})=>children;`,
  "loader": `export default ()=>null;`,
  "config": `export const API_URL="http://test";`,
  "async-storage": `const v=${g}; export default {getItem:async k=>{ if(v.asyncFail) throw new Error("storage unreadable"); return v.async.has(k)?v.async.get(k):null; }, setItem:async(k,x)=>{v.async.set(k,x)}, removeItem:async k=>{v.async.delete(k)}};`,
  "axios": `const v=${g}; export default {get:(...a)=>v.axiosGet(...a)};`,
  "store": `const v=${g}; export const store={}; export const useAppDispatch=()=>v.dispatch; export const useAppSelector=(s)=>s(v.state); export const useAppStore=()=>({getState:()=>v.state});`,
  "notif-slice": `const a=(t)=>(p)=>({type:t,payload:p}); export const notificationReceived=a("received"), notificationRemoved=a("removed"), notificationsRemovedMany=a("removedMany"), notificationsRestored=a("restored"), notificationsCleared=a("cleared"), notificationsLoaded=a("loaded"), notificationsLoadStarted=a("loadStarted"), notificationsLoadFailed=a("loadFailed"), notificationsMarkedRead=a("markedRead"), notificationsReadForRequest=a("readForRequest"), notificationsMoreStarted=a("moreStarted"), notificationsMoreLoaded=a("moreLoaded"), notificationsMoreFailed=a("moreFailed"), notificationsAllMarkedRead=a("allMarkedRead"), notificationsAllDeleted=a("allDeleted"); export const selectNotificationsStatus=()=>"idle", selectNotificationsPaging=()=>({hasMore:false,loadingMore:false,moreFailed:false}), selectNotifications=()=>[], selectUnreadCount=()=>0, matchesRequest=()=>false;`,
  "auth-ctx": `const v=${g}; export const useAuth=()=>v.auth;`,
  "role-ctx": `const v=${g}; export const useRole=()=>v.role;`,
  "socket-ctx": `const v=${g}; export const useSocket=()=>v.socket;`,
  // expo-router: only useFocusEffect is needed. It runs the callback while "focused" and again
  // whenever the callback identity changes or the test bumps __v.focusCount (= refocus).
  "expo-router": `import { useEffect } from "react"; const v=${g}; export const usePathname=()=>v.pathname; export const useRouter=()=>v.router; export const useFocusEffect=(cb)=>{ const n=v.focusCount; useEffect(()=>{ if(v.focused!==false) return cb(); }, [cb,n]); };`,
};

// path suffix (without extension) -> virtual module name
const overrides = [
  ["src/api/client", "api-client"], ["src/api/auth", "api-auth"], ["src/api/donor", "api-donor"],
  ["src/api/requests", "api-requests"], ["src/api/chats", "api-chats"], ["src/services/chatPush", "chat-push"], ["src/config", "config"],
  ["src/store/index", "store"], ["src/store/notificationsSlice", "notif-slice"],
  ["src/context/AuthContext", "auth-ctx"], ["src/context/RoleContext", "role-ctx"],
  ["src/context/SocketContext", "socket-ctx"],
  ["src/store/chatCache", "chat-cache"], ["src/store/donorSearchCache", "donor-cache"], ["src/store/donorSearchSlice", "donor-slice"],
  ["src/chat/liveShare", "live-share"], ["src/components/ScreenLoader", "loader"],
];
const bare = {
  "react": () => pathToFileURL(path.join(NM, "react/index.js")).href,
  "react-dom/client": () => pathToFileURL(path.join(NM, "react-dom/client.js")).href,
  "react/jsx-runtime": () => pathToFileURL(path.join(NM, "react/jsx-runtime.js")).href,
  "expo-secure-store": () => pathToFileURL(path.join(here, "../secureStoreMock.mjs")).href,
  "@react-native-async-storage/async-storage": () => "verify-mock:async-storage",
  "axios": () => "verify-mock:axios",
  "react-redux": () => "verify-mock:react-redux",
  "react-native": () => "verify-mock:react-native",
  "expo-router": () => "verify-mock:expo-router",
};

export async function resolve(specifier, context, nextResolve) {
  if (bare[specifier]) return { url: bare[specifier](), shortCircuit: true };
  if ((specifier.startsWith(".") || specifier.startsWith("/")) && context.parentURL?.startsWith("file:")) {
    const base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
    const candidates = [base, base + ".ts", base + ".tsx", path.join(base, "index.ts"), path.join(base, "index.tsx")];
    const file = candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
    if (file) {
      const noExt = file.replace(/\.(tsx?)$/, "").replace(/\/index$/, (m) => (file.endsWith("index.ts") || file.endsWith("index.tsx") ? "/index" : m));
      for (const [suffix, name] of overrides) {
        if ((noExt.endsWith(suffix) || noExt.endsWith(suffix.replace(/\/index$/, ""))) && !real.has(path.basename(suffix))) {
          return { url: `verify-mock:${name}`, shortCircuit: true };
        }
      }
      return { url: pathToFileURL(file).href, shortCircuit: true };
    }
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.startsWith("verify-mock:")) {
    return { format: "module", source: virtual[url.slice("verify-mock:".length)], shortCircuit: true };
  }
  if (url.startsWith("file:") && /\.tsx?$/.test(url) && !url.includes("node_modules")) {
    const src = fs.readFileSync(fileURLToPath(url), "utf8");
    const out = ts.transpileModule(src, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    });
    return { format: "module", source: out.outputText, shortCircuit: true };
  }
  return nextLoad(url, context);
}
