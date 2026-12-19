// Resolver for running src/theme/typography.ts under plain Node (strip-types):
//  - @expo-google-fonts/* -> tiny stub exporting the font-name constants
//  - extension-less relative imports -> .ts
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
export async function resolve(specifier, context, nextResolve) {
  if (specifier === "@expo-google-fonts/plus-jakarta-sans") {
    return { url: new URL("./jakarta.mjs", import.meta.url).href, shortCircuit: true };
  }
  if (specifier === "@expo-google-fonts/sora") {
    return { url: new URL("./sora.mjs", import.meta.url).href, shortCircuit: true };
  }
  if (specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier) && context.parentURL) {
    const url = new URL(specifier + ".ts", context.parentURL);
    if (existsSync(fileURLToPath(url))) return { url: url.href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
