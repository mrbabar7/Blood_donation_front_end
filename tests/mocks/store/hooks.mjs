// Resolver for running src/store/donorSearchSlice.ts under plain Node:
//  - @reduxjs/toolkit  -> ./rtk.mjs (a small stand-in; the real package is not installed here)
//  - ../api/seeker, ../api/client, AsyncStorage -> controllable mocks
//  - extension-less relative imports -> .ts
const MAP = {
  "@reduxjs/toolkit": "./rtk.mjs",
  "@react-native-async-storage/async-storage": "./asyncStorage.mjs",
};
const BY_SUFFIX = [
  [/(^|\/)api\/seeker$/, "./seekerApi.mjs"],
  [/(^|\/)api\/client$/, "./client.mjs"],
];
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
export async function resolve(specifier, context, nextResolve) {
  if (MAP[specifier]) return { url: new URL(MAP[specifier], import.meta.url).href, shortCircuit: true };
  for (const [re, target] of BY_SUFFIX) {
    if (re.test(specifier)) return { url: new URL(target, import.meta.url).href, shortCircuit: true };
  }
  if (specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier) && context.parentURL) {
    const url = new URL(specifier + ".ts", context.parentURL);
    if (existsSync(fileURLToPath(url))) return { url: url.href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}

// Transpile .ts with the TypeScript compiler (not just strip types): the slice imports
// type names in value-style import lists, which TypeScript elides and Node's strip-only mode
// would not. TS is looked up from the project, then from the global npm prefix.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
let ts;
function loadTs() {
  if (ts) return ts;
  for (const base of [import.meta.url, "file:///home/claude/.npm-global/lib/node_modules/"]) {
    try { ts = createRequire(base)("typescript"); return ts; } catch {}
  }
  throw new Error("typescript not found: needed only to run tests/donorSearchStore.test.mjs");
}
export async function load(url, context, nextLoad) {
  if (url.endsWith(".ts") && url.startsWith("file:")) {
    const src = readFileSync(new URL(url), "utf8");
    const out = loadTs().transpileModule(src, {
      compilerOptions: { module: "ESNext", target: "ES2022", verbatimModuleSyntax: false, isolatedModules: false },
    });
    return { format: "module", source: out.outputText, shortCircuit: true };
  }
  return nextLoad(url, context);
}
