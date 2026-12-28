// src/api/auth.ts with its network, storage and phone modules replaced.
import { registerHooks } from "node:module";

globalThis.__posts = [];
const MOCKS = {
  "./client": "export const API_URL = ''; export const apiClient = { post: async (url, body) => { globalThis.__posts.push([url, body]); return { data: {} }; } };",
  "../services/sessionStorage": "export const getRefreshToken = async () => 'refresh-1';",
  "../config": "export const API_URL = '';",
  "../constants/brand": "export const APP_SCHEME = 'app';",
};
registerHooks({
  resolve: (name, context, next) =>
    context.parentURL?.endsWith("/src/api/auth.ts") && !name.startsWith("node:") ? { url: `mock:${name}`, shortCircuit: true } : next(name, context),
  load: (url, context, next) => (url.startsWith("mock:") ? { format: "module", source: MOCKS[url.slice(5)] ?? "export default {};", shortCircuit: true } : next(url, context)),
});
