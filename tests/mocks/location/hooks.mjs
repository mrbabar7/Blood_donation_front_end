// Runs src/location under plain Node: expo-location and react-native are the fakes in this folder.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
const FAKES = { "expo-location": "./expoLocation.mjs", "react-native": "./reactNative.mjs" };
export async function resolve(specifier, context, nextResolve) {
  if (FAKES[specifier]) return { url: new URL(FAKES[specifier], import.meta.url).href, shortCircuit: true };
  if (specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier) && context.parentURL) {
    const url = new URL(specifier + ".ts", context.parentURL);
    if (existsSync(fileURLToPath(url))) return { url: url.href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
