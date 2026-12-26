// Resolver for running src/store/chatCache.ts under plain Node (strip-types):
//  - AsyncStorage -> ./asyncStorage.mjs (full key/value API incl. getAllKeys / multi*)
//  - LanguageContext -> a stub
//  - extension-less relative imports -> .ts
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
export async function resolve(specifier, context, nextResolve) {
  if (specifier === "@react-native-async-storage/async-storage") {
    return { url: new URL("./asyncStorage.mjs", import.meta.url).href, shortCircuit: true };
  }
  // The text files also export hooks; tests only use the texts
  if (specifier.endsWith("context/LanguageContext")) {
    return { url: "data:text/javascript,export const useLanguage = () => ({ language: 'en', isRTL: false });", shortCircuit: true };
  }
  if (specifier.startsWith(".") && specifier.endsWith(".json")) {
    // Metro imports JSON as it is; Node wants an attribute
    const json = readFileSync(fileURLToPath(new URL(specifier, context.parentURL)), "utf8");
    return { url: `data:text/javascript,${encodeURIComponent(`export default ${json}`)}`, shortCircuit: true };
  }
  if (specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier) && context.parentURL) {
    const url = new URL(specifier + ".ts", context.parentURL);
    if (existsSync(fileURLToPath(url))) return { url: url.href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
