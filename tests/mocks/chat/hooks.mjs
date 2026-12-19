// Resolver for running src/store/chatCache.ts under plain Node (strip-types):
//  - AsyncStorage -> ./asyncStorage.mjs (full key/value API incl. getAllKeys / multi*)
//  - extension-less relative imports -> .ts
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
export async function resolve(specifier, context, nextResolve) {
  if (specifier === "@react-native-async-storage/async-storage") {
    return { url: new URL("./asyncStorage.mjs", import.meta.url).href, shortCircuit: true };
  }
  if (specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier) && context.parentURL) {
    const url = new URL(specifier + ".ts", context.parentURL);
    if (existsSync(fileURLToPath(url))) return { url: url.href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
