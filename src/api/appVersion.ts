// Minimum-supported-version handshake (owner decision D-5).
//
// Every API call carries the app's version and platform so the server can refuse
// request actions (send, accept, cancel, hide, ...) from builds that are too old
// to follow the current request rules. A refused call comes back as HTTP 426 with
// code UPDATE_REQUIRED and the store link for this platform; the app then shows a
// clear "update required" prompt (UpdateRequiredHost).
//
// Kept free of React Native imports so it can be unit tested in plain Node.

export const APP_VERSION_HEADER = "X-App-Version";
export const APP_PLATFORM_HEADER = "X-App-Platform";

export type UpdateRequiredInfo = {
  message: string;
  minVersion: string;
  currentVersion: string;
  platform: string;
  updateUrl: string;
};

export function appVersionHeaders(
  version: string | null | undefined,
  platform: string | null | undefined,
): Record<string, string> {
  const headers: Record<string, string> = {};
  const v = String(version ?? "").trim();
  const p = String(platform ?? "").trim().toLowerCase();
  if (v) headers[APP_VERSION_HEADER] = v;
  if (p) headers[APP_PLATFORM_HEADER] = p;
  return headers;
}

export function updateRequiredInfo(err: any): UpdateRequiredInfo | null {
  const res = err?.response;
  const data = res?.data;
  if (res?.status !== 426 || data?.code !== "UPDATE_REQUIRED") return null;
  return {
    message: typeof data.message === "string" ? data.message : "",
    minVersion: String(data.minVersion ?? ""),
    currentVersion: String(data.currentVersion ?? ""),
    platform: String(data.platform ?? ""),
    updateUrl: typeof data.updateUrl === "string" ? data.updateUrl : "",
  };
}

// Only real store / web links are opened from the prompt.
export function safeUpdateUrl(url: string | null | undefined): string {
  const u = String(url ?? "").trim();
  return /^(https:\/\/|market:\/\/|itms-apps:\/\/)/i.test(u) ? u : "";
}
