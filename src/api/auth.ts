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

export const googleAuthUrl = () => {
  const redirectUri = `${APP_SCHEME}://google-auth-success`;

  return {
    url: `${API_URL.replace(/\/+$/, "")}/auth/google?platform=mobile&redirect_uri=${encodeURIComponent(redirectUri)}`,
    redirectUri,
  };
};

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

  logOut: async () => {
    const refreshToken = await getRefreshToken();
    return apiClient.post(
      "/auth/logout",
      refreshToken ? { refreshToken } : undefined,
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

  exchangeGoogleCode: (code: string) =>
    apiClient.post<{
      success: boolean;
      token: string;
      refreshToken: string;
      sessionExpiresAt: string;
      user: AuthUser;
    }>("/auth/google/exchange", { code }),
  /** chatPushVersion 2: this app draws grouped chat notifications itself (services/chatPush.ts). */
  savePushToken: (token: string, chatPushVersion?: number) =>
    apiClient.post("/auth/save-push-token", { token, ...(chatPushVersion ? { chatPushVersion } : {}) }),
  // Expo push token (ExponentPushToken[...]) — chat pushes prefer it when present.
  saveExpoPushToken: (token: string) =>
    apiClient.post("/auth/save-expo-push-token", { token }),

  saveVoipToken: (voipToken: string) =>
    apiClient.post("/auth/save-voip-token", { voipToken }),

  requestPhoneOtp: (phone: string) =>
    apiClient.post("/auth/phone/request-otp", { phone }),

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
