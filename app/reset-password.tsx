import React, { useEffect, useRef, useState } from "react";
import { View, Text, TextInput } from "react-native";
import { BottomInset } from "../src/components/StickyFooter";
import KeyboardScroll from "../src/components/KeyboardScroll";
import KeyboardSafeView from "../src/components/KeyboardSafeView";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";
import { authApi } from "../src/api/auth";
import { apiError } from "../src/api/client";
import { useDesign } from "../src/theme/redesign";
import { AuthHeader, StepBar, OtpBoxes, AuthField, PrimaryButton } from "../src/components/AuthKit";
import { textStyle } from "../src/theme/typography";
import { goToLogin } from "../src/navigation/stackReset";

const LENGTH = 6; // backend generates a 6-digit OTP (controllers/authController/forgotPassword.js) — must match

// 0 = empty, 1 = weak, 2 = good, 3 = strong. Purely visual guidance — the
// actual acceptance rule is still enforced by submit() and the backend.
function passwordStrength(pw: string): 0 | 1 | 2 | 3 {
  if (!pw) return 0;
  const hasNumber = /\d/.test(pw);
  const hasMixed = /[a-z]/.test(pw) && /[A-Z]/.test(pw);
  const hasSymbol = /[^A-Za-z0-9]/.test(pw);
  if (pw.length < 8 || !hasNumber) return 1;
  if (pw.length >= 12 && (hasMixed || hasSymbol)) return 3;
  return 2;
}

// Step 2 of password recovery — maps to POST /auth/reset-password. Resetting
// clears the account's stored token on the backend (forces logout from every
// device), so on success this sends the user back to /login.
// Layout measured from the redesign PDF, screen 09 "Reset Password".
export default function ResetPassword() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const { email } = useLocalSearchParams<{ email: string }>();

  const [digits, setDigits] = useState<string[]>(Array(LENGTH).fill(""));
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [countdown, setCountdown] = useState(48);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const inputs = useRef<Array<TextInput | null>>([]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const onChange = (val: string, idx: number) => {
    const next = [...digits];
    next[idx] = val.replace(/[^0-9]/g, "").slice(-1);
    setDigits(next);
    if (val && idx < LENGTH - 1) inputs.current[idx + 1]?.focus();
  };

  const submit = async () => {
    const otp = digits.join("");
    if (otp.length < LENGTH) return alert(t("errorTitle"), t("enterFullCode"));
    if (!newPassword || !confirmPassword) return alert(t("errorTitle"), t("missingPasswordFieldsBody"));
    if (newPassword.length < 6) return alert(t("errorTitle"), t("passwordTooShortBody"));
    if (newPassword !== confirmPassword) return alert(t("errorTitle"), t("passwordsDontMatch"));

    setLoading(true);
    try {
      await authApi.resetPassword(email, otp, newPassword);
      alert(t("passwordResetSuccessTitle"), t("passwordResetSuccessBody"), [
        { text: "OK", onPress: () => goToLogin(router) },
      ]);
    } catch (err: any) {
      alert(t("couldntResetPassword"), apiError(err).message);
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setResending(true);
    try {
      await authApi.forgotPassword(email);
      setCountdown(48);
      alert(t("sentTitle"), t("newCodeSentToEmail"));
    } catch (err: any) {
      alert(t("errorTitle"), apiError(err).message);
    } finally {
      setResending(false);
    }
  };

  const strength = passwordStrength(newPassword);
  const strengthColor = strength === 1 ? d.red : d.green;
  const strengthLabel = strength === 1 ? t("strengthWeak") : strength === 2 ? t("strengthGood") : strength === 3 ? t("strengthStrong") : "";
  const align = isRTL ? "right" : "left";

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <AuthHeader title={t("setNewPasswordTitle")} onBack={() => router.back()} />
      <KeyboardSafeView>
        <KeyboardScroll contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 27, paddingBottom: 32 }}>
          <StepBar step={2} />

          <Text style={{ marginTop: 21, marginBottom: 6, ...textStyle("label", "semibold"), color: d.ink, textAlign: align }}>
            {t("resetCodeLabel")}
          </Text>
          <OtpBoxes digits={digits} onChangeDigit={onChange} inputs={inputs} compact />
          <Text
            onPress={countdown > 0 || resending ? undefined : resend}
            style={{
              marginTop: 8,
              ...textStyle("bodySmall", "medium", "mono"),
              color: countdown > 0 ? d.muted : d.teal,
              textAlign: align,
            }}
          >
            {countdown > 0 ? t("resendInTemplate").replace("{ss}", String(countdown).padStart(2, "0")) : t("resendCode")}
          </Text>

          <View style={{ marginTop: 16 }}>
            <AuthField
              label={t("newPasswordLabel")}
              icon="lock"
              value={newPassword}
              onChangeText={setNewPassword}
              secureToggle
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          {/* Strength meter: three 4px bars + label, then the rule hint */}
          <View style={{ marginTop: 14, height: 16, flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 8 }}>
            {[1, 2, 3].map((n) => (
              <View
                key={n}
                style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: strength >= n ? strengthColor : d.track }}
              />
            ))}
            <Text style={{ minWidth: 30, ...textStyle("bodySmall", "medium"), color: strengthColor, textAlign: isRTL ? "left" : "right" }}>
              {strengthLabel}
            </Text>
          </View>
          <Text style={{ marginTop: 8, ...textStyle("bodySmall"), color: d.muted, textAlign: align }}>
            {t("passwordHint")}
          </Text>

          <View style={{ marginTop: 18 }}>
            <AuthField
              label={t("confirmNewPasswordLabel")}
              icon="lock"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <View style={{ marginTop: 20 }}>
            <PrimaryButton label={t("saveNewPassword")} onPress={submit} loading={loading} />
          </View>
          <BottomInset />
        </KeyboardScroll>
      </KeyboardSafeView>
    </View>
  );
}
