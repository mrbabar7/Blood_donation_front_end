// Lets the real useApplicationForm run in plain Node: what belongs to the phone or to the
// server is replaced by globalThis.__world, everything else is the app's own code.
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const MOCKS = {
  "expo-router": "export const useRouter = () => __world.router; export const useLocalSearchParams = () => __world.params;",
  "expo-web-browser": "export const openBrowserAsync = async () => {};",
  "../context/AlertContext": "export const useAlert = () => __world.alert;",
  "../hooks/useRegions": "export const useRegions = () => ({ regions: { cities: {} } });",
  "../i18n/organizationTranslations": "const t = (key) => key; export const useOrgText = () => ({ t });",
  "./pickFile": "export const chooseDocument = async () => __world.picked; export const takeDocumentPhoto = chooseDocument;",
  "./OrgLocationFields": "export const useBranchPin = () => ({ pin() {}, locating: false });",
  "./client": "export const apiClient = new Proxy({}, { get: (_, method) => (...args) => __world.http(method, ...args) });",
};

export async function resolve(specifier, context, next) {
  if (specifier in MOCKS && context.parentURL?.includes("/src/")) return { url: `mock:${specifier}`, shortCircuit: true };
  if (specifier.startsWith(".") && context.parentURL?.startsWith("file:")) {
    const url = new URL(specifier, context.parentURL);
    if (!/\.\w+$/.test(specifier) && fs.existsSync(`${fileURLToPath(url)}.ts`)) return next(`${specifier}.ts`, context);
  }
  return next(specifier, context);
}

export async function load(url, context, next) {
  if (url.startsWith("mock:")) return { format: "module", source: MOCKS[url.slice(5)], shortCircuit: true };
  return next(url, context);
}
