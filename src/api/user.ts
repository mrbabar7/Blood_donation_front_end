import { apiClient } from "./client";

export type NotificationPrefs = {
  newRequests: boolean;
  statusChanges: boolean;
  chatMessages: boolean;
  incomingCalls: boolean;
  eligibilityReminders: boolean;
};
export type QuietHours = { enabled: boolean; startHour: number; endHour: number };
export type BlockedUser = { userId: string; name: string; bloodType: string | null; city: string | null; blockedAt: string };

export type AuthProvider = "google" | "manual" | "phone";
// authProvider / canChangePassword are decided by the server (never sent by the
// client) - the Account Settings screen only reflects them.
export type AccountProfile = {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  profilePicture?: string;
  isDonor?: boolean;
  authProvider?: AuthProvider;
  canChangePassword?: boolean;
  linkedProviders?: AuthProvider[];
};

// Maps 1:1 to routes/userRouter.js on the existing backend. Powers the
// Account Settings screen (name/phone, email change, password change).
// Account *deletion* deliberately stays on donorApi.deleteAccount() —
// see app/privacy-data.tsx — since that's the flow already wired up and
// working end-to-end for every signup method (email, phone OTP, Google).
export const userApi = {
  getProfile: () => apiClient.get<{ success: boolean; user: AccountProfile }>("/user/profile"),

  updateProfile: (payload: { fullName: string; phone?: string }) =>
    apiClient.put<{ success: boolean; message: string; user: AccountProfile }>("/user/profile", payload),

  changePassword: (currentPassword: string, newPassword: string) =>
    apiClient.put<{ success: boolean; message: string }>("/user/change-password", { currentPassword, newPassword }),

  // `image` is a base64 data URI from expo-image-picker (or "" to remove the
  // current picture). Backend uploads it to Firebase Storage and returns the
  // public download URL to store on the user.
  updateProfilePicture: (image: string) =>
    apiClient.put<{ success: boolean; message: string; user: { id: string; profilePicture: string } }>(
      "/user/profile-picture",
      { image },
    ),

  requestEmailChange: (newEmail: string) =>
    apiClient.post<{ success: boolean; message: string }>("/user/request-email-change", { newEmail }),

  resendEmailChangeOtp: () =>
    apiClient.post<{ success: boolean; message: string }>("/user/resend-email-change-otp"),

  verifyEmailChange: (otp: string) =>
    apiClient.post<{ success: boolean; message: string; newEmail: string }>("/user/verify-email-change", { otp }),

  // Mobile number change / add: SMS code to the NEW number (existing Twilio
  // Verify service); the number is saved only once the code is verified.
  requestPhoneChange: (phone: string) =>
    apiClient.post<{ success: boolean; message: string }>("/user/request-phone-change", { phone }),
  verifyPhoneChange: (phone: string, otp: string) =>
    apiClient.post<{ success: boolean; message: string; phone: string }>("/user/verify-phone-change", { phone, otp }),

  // Maps to controllers/accountController/preferencesController.js — the
  // Notification preferences screen's per-category switches and quiet hours,
  // stored on the user so pushes are filtered server-side.
  getPreferences: () =>
    apiClient.get<{ success: boolean; notificationPrefs: NotificationPrefs; quietHours: QuietHours }>("/user/preferences"),
  updatePreferences: (payload: { notificationPrefs?: Partial<NotificationPrefs>; quietHours?: Partial<QuietHours> }) =>
    apiClient.put<{ success: boolean; notificationPrefs: NotificationPrefs; quietHours: QuietHours }>("/user/preferences", payload),

  // Blocked users (Privacy & data).
  listBlocked: () => apiClient.get<{ success: boolean; count: number; blocked: BlockedUser[] }>("/user/blocked"),
  blockUser: (userId: string) => apiClient.post(`/user/block/${userId}`),
  unblockUser: (userId: string) => apiClient.delete(`/user/block/${userId}`),
};
