import { noAnswer } from "../auth/problems";
import axios from "axios";
import { Platform } from "react-native";
import Constants from "expo-constants";
import { API_URL } from "../config";
import {
  TOKEN_KEY,
  getAccessToken,
  getAccessTokenFresh,
  getRefreshToken,
  saveTokens,
  clearTokens,
} from "../services/sessionStorage";
import { onRequestSent } from "./requestSharing";
import {
  appVersionHeaders,
  updateRequiredInfo,
  type UpdateRequiredInfo,
} from "./appVersion";

export { TOKEN_KEY };

let currentApiLanguage: "en" | "ur" = "en";
export function setCurrentApiLanguage(lang: "en" | "ur") {
  currentApiLanguage = lang;
}

// Tells the server this build authenticates its live (Socket.IO) connection,
// so it is not shown the "update required for Chat and Calls" notice that
// older builds get.
export const CLIENT_REALTIME_HEADER = "X-Client-Realtime";
export const CLIENT_REALTIME_VERSION = "auth-v1";

// App version + platform on every call (D-5): the server refuses request
// actions from builds below the configured minimum with HTTP 426.
export const APP_VERSION_HEADERS = appVersionHeaders(
  Constants.expoConfig?.version,
  Platform.OS,
);

export const apiClient = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
    [CLIENT_REALTIME_HEADER]: CLIENT_REALTIME_VERSION,
    ...APP_VERSION_HEADERS,
  },
});

type UpdateRequiredHandler = (info: UpdateRequiredInfo) => void;
let updateRequiredHandler: UpdateRequiredHandler | null = null;
export function setUpdateRequiredHandler(handler: UpdateRequiredHandler | null) {
  updateRequiredHandler = handler;
}

type UnauthorizedHandler = () => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  unauthorizedHandler = handler;
}

/** The server said the stored session is over: the same sign-out as after a refused request. */
export function reportSessionEnded(): void {
  unauthorizedHandler?.();
}

const CREDENTIAL_ENDPOINTS = [
  "/auth/login",
  "/auth/signup",
  "/auth/verify-otp",
  "/auth/resend-otp",
  "/auth/forgot",
  "/auth/reset",
  "/auth/phone",
  "/auth/logout",
  "/auth/refresh",
  "/auth/google",
];

const bareClient = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: { "Content-Type": "application/json" },
});

export type RefreshOutcome = "ok" | "dead" | "transient" | "superseded";

let refreshInFlight: Promise<RefreshOutcome> | null = null;

async function performRefresh(): Promise<RefreshOutcome> {
  const refreshToken = await getRefreshToken();

  if (!refreshToken) return "dead";
  try {
    const res = await bareClient.post("/auth/refresh", { refreshToken });
    const d = res.data;
    if (!d?.token || !d?.refreshToken) return "transient";

    if ((await getRefreshToken()) !== refreshToken) return "superseded";
    await saveTokens({
      access: d.token,
      refresh: d.refreshToken,
      sessionExpiresAt: d.sessionExpiresAt ?? undefined,
    });
    return "ok";
  } catch (err: any) {
    const status = err?.response?.status;
    // Only our server's own answer ends a session, not a refusal from something in between
    // (a Wi-Fi sign-in page, a firewall, a gateway while the server restarts).
    const ours = err?.response?.data?.success === false;
    if (ours && (status === 401 || status === 403 || status === 400)) {
      if ((await getRefreshToken()) === refreshToken) await clearTokens();
      return "dead";
    }
    return "transient";
  }
}

export function refreshSessionNow(): Promise<RefreshOutcome> {
  if (!refreshInFlight) {
    refreshInFlight = performRefresh().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

apiClient.interceptors.request.use(async (config) => {
  onRequestSent(config.method);
  const token = await getAccessToken();
  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }

  config.headers = config.headers ?? {};
  config.headers["X-Lang"] = currentApiLanguage;
  return config;
});

apiClient.interceptors.response.use(
  (response) => {
    onRequestSent(response.config?.method);
    return response;
  },
  async (error) => {
    const status = error?.response?.status;
    const cfg = error?.config;
    // Same on failure: a timeout / dropped connection can still have committed server-side.
    onRequestSent(cfg?.method);
    const updateInfo = updateRequiredInfo(error);
    if (updateInfo) updateRequiredHandler?.(updateInfo);
    const url: string = cfg?.url ?? "";
    // Only treat it as an expired session if this request actually carried a
    // bearer token — a 401 on a guest/credential call must not log anyone out.
    const headers = cfg?.headers;
    const sentAuth: string | null =
      (headers?.get ? headers.get("Authorization") : headers?.Authorization) ||
      null;
    const isCredentialCall = CREDENTIAL_ENDPOINTS.some((path) =>
      url.includes(path),
    );
    if (status === 401 && sentAuth && !isCredentialCall) {
      if (cfg && !cfg._authRetried) {
        // First 401 for this request: try to renew the session and replay it
        // ONCE. `_authRetried` guarantees there is never a refresh/retry loop.
        cfg._authRetried = true;
        const sentToken = sentAuth.replace(/^Bearer\s+/i, "");
        // Uncached on purpose: this decides whether the session is renewed, so
        // it is checked against what is really stored (see sessionStorage.ts).
        const current = await getAccessTokenFresh();
        // Another request already refreshed while this one was in flight.
        const alreadyRenewed = !!current && current !== sentToken;
        const outcome: RefreshOutcome = alreadyRenewed
          ? "ok"
          : await refreshSessionNow();
        if (outcome === "ok") return apiClient(cfg); // request interceptor attaches the new token
        if (outcome === "dead") unauthorizedHandler?.();
        // transient / superseded: reject without logging out. Tag it so callers
        // that validate a session (app start) can tell
        // "couldn't reach the server" from "session is invalid".
        if (outcome === "transient") error.refreshFailedTransiently = true;
      } else {
        // Replayed request still unauthorized: the session really is gone.
        unauthorizedHandler?.();
      }
    }
    // Always re-reject so the calling screen's own catch/finally still runs
    // (loading spinners stop, apiError() still works).
    return Promise.reject(error);
  },
);

export function apiError(err: any): { message: string; field?: string } {
  const data = err?.response?.data;
  if (
    data?.message &&
    data?.error &&
    typeof data.error === "string" &&
    data.error !== data.message
  ) {
    return { message: `${data.message}: ${data.error}`, field: data.field };
  }
  if (data?.message) return { message: data.message, field: data.field };
  if (data?.error) return { message: data.error, field: data.field };
  const urdu = currentApiLanguage === "ur";
  if (noAnswer(err))
    return {
      message: urdu
        ? "سرور سے رابطہ نہیں ہو سکا۔ اپنا انٹرنیٹ چیک کریں اور دوبارہ کوشش کریں۔"
        : "We couldn't reach the server. Check your internet and try again.",
    };
  // An error the app itself raised says what happened; one about a request is only for developers
  if (err?.message && !err.response && !err.isAxiosError) return { message: err.message };
  return {
    message: urdu
      ? "کچھ غلط ہو گیا۔ براہ کرم دوبارہ کوشش کریں۔"
      : "Something went wrong. Please try again.",
  };
}
