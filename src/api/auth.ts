import { apiClient } from "./client";
import { API_URL } from "../config";
import { APP_SCHEME } from "../constants/brand";
import { getRefreshToken } from "../services/sessionStorage";

export type AuthUser = {
  userId: string;
  name: string;
  email: string;
  profilePicture?: string;
};

export type SessionTokens = {
  token: string;
  refreshToken?: string;
  sessionExpiresAt?: string;
};

/** `challenge` ties the answer to this phone (src/auth/pkce.ts). */
export const googleAuthUrl = (challenge: string) => {
  const redirectUri = `${APP_SCHEME}://google-auth-success`;

  // return {
  //   url: `${API_URL.replace(/\/+$/, "")}/auth/google?platform=mobile&redirect_uri=${encodeURIComponent(redirectUri)}&code_challenge=${challenge}`,
  //   redirectUri,
  // };
  return {
    url: `${API_URL}/api/auth/google?platform=mobile&redirect_uri=${encodeURIComponent(redirectUri)}&code_challenge=${challenge}`,
    redirectUri,
  };
};

// The push tokens registered since the app started; every start registers them again.
let phoneTokens: { pushToken?: string; expoPushToken?: string } = {};

// Maps 1:1 to routes/authRouter.js on the existing backend.
export const authApi = {
  signUp: (name: string, email: string, password: string) =>
    apiClient.post("/auth/signup", { name, email, password }),

  logIn: (email: string, password: string) =>
    apiClient.post<{
      success: boolean;
      token: string;
      user: AuthUser;
      message: string;
      notVerified?: boolean;
      refreshToken?: string;
      sessionExpiresAt?: string;
    }>("/auth/login", { email, password }),

  verifyOtp: (email: string, otp: string) =>
    apiClient.post<{
      success: boolean;
      token: string;
      user: AuthUser;
      message: string;
      refreshToken?: string;
      sessionExpiresAt?: string;
    }>("/auth/verify-otp", { email, otp }),

  resendOtp: (email: string) => apiClient.post("/auth/resend-otp", { email }),

  forgotPassword: (email: string) =>
    apiClient.post<{ success: boolean; message: string; email: string }>(
      "/auth/forgot-password",
      { email },
    ),

  resetPassword: (email: string, otp: string, newPassword: string) =>
    apiClient.post<{ success: boolean; message: string }>(
      "/auth/reset-password",
      { email, otp, newPassword },
    ),

  // Sends the push tokens this phone registered, so the server stops notifying it.
  logOut: async () => {
    const refreshToken = await getRefreshToken();
    const tokens = phoneTokens;
    phoneTokens = {};
    return apiClient.post(
      "/auth/logout",
      { ...(refreshToken ? { refreshToken } : {}), ...tokens },
      { timeout: 8000 },
    );
  },

  verifySession: (timeoutMs = 8000) =>
    apiClient.get<{
      success: boolean;
      user: {
        id: string;
        userId: string;
        name: string;
        email: string;
        profilePicture?: string;
      };
      session: {
        id: string | null;
        expiresAt: string | null;
        legacy?: boolean;
      };
    }>("/auth/verify", { timeout: timeoutMs }),

  exchangeGoogleCode: (code: string, codeVerifier: string) =>
    apiClient.post<{
      success: boolean;
      token: string;
      refreshToken: string;
      sessionExpiresAt: string;
      user: AuthUser;
    }>("/api/auth/google/exchange", { code, codeVerifier }),
  /** chatPushVersion 2: this app draws grouped chat notifications itself (services/chatPush.ts). */
  savePushToken: (token: string, chatPushVersion?: number) => {
    phoneTokens.pushToken = token;
    return apiClient.post("/auth/save-push-token", {
      token,
      ...(chatPushVersion ? { chatPushVersion } : {}),
    });
  },
  // Expo push token (ExponentPushToken[...]) — chat pushes prefer it when present.
  saveExpoPushToken: (token: string) => {
    phoneTokens.expoPushToken = token;
    return apiClient.post("/auth/save-expo-push-token", { token });
  },

  requestPhoneOtp: (phone: string) =>
    apiClient.post<{ success: boolean; retryAfterSeconds?: number }>(
      "/auth/phone/request-otp",
      { phone },
    ),

  verifyPhoneOtp: (phone: string, otp: string, name?: string) =>
    apiClient.post<{
      success: boolean;
      token: string;
      user: AuthUser;
      isNewUser: boolean;
      message: string;
      refreshToken?: string;
      sessionExpiresAt?: string;
    }>("/auth/phone/verify-otp", { phone, otp, name }),
};
