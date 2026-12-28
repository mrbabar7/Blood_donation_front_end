import React, { useState } from "react";
import { View } from "react-native";
import { BottomInset } from "../src/components/StickyFooter";
import KeyboardScroll from "../src/components/KeyboardScroll";
import KeyboardSafeView from "../src/components/KeyboardSafeView";
import { useRouter } from "expo-router";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";
import { authApi } from "../src/api/auth";
import { apiError } from "../src/api/client";
import { useDesign } from "../src/theme/redesign";
import { AuthHeader, StepBar, AuthTitle, AuthSubtitle, AuthField, PrimaryButton, Banner, LinkText } from "../src/components/AuthKit";

// Step 1 of password recovery — maps to POST /auth/forgot-password
// (controllers/authController/forgotPassword.js), which emails a 6-digit
// OTP to the account and hands off to app/reset-password.tsx.
// Layout measured from the redesign PDF, screen 08 "Forgot Password".
export default function ForgotPassword() {
  const d = useDesign();
  const { t } = useLanguage();
  const alert = useAlert();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    const trimmed = email.trim();
    if (!trimmed) return alert(t("errorTitle"), t("enterEmailBody"));
    setLoading(true);
    try {
      await authApi.forgotPassword(trimmed);
      router.push({ pathname: "/reset-password", params: { email: trimmed } });
    } catch (err: any) {
      alert(t("couldntSendResetCode"), apiError(err).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <AuthHeader title={t("resetAccessTitle")} onBack={() => router.back()} />
      <KeyboardSafeView>
        <KeyboardScroll contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 27, paddingBottom: 32 }}>
          <StepBar step={1} />
          <View style={{ marginTop: 22 }}>
            <AuthTitle title={t("forgotPasswordTitle")}>
              <AuthSubtitle>{t("forgotSubtitleDesign")}</AuthSubtitle>
            </AuthTitle>
          </View>

          <View style={{ marginTop: 22 }}>
            <AuthField
              label={t("emailAddress")}
              icon="mail"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              placeholder="you@example.com"
            />
          </View>

          <View style={{ marginTop: 22 }}>
            <PrimaryButton label={t("emailMyResetCode")} onPress={submit} loading={loading} />
          </View>

          <View style={{ marginTop: 22 }}>
            <Banner kind="info" icon="info" text={t("resetSecurityNote")} />
          </View>

          <View style={{ marginTop: 18 }}>
            <LinkText label={t("backToLogin")} onPress={() => router.back()} />
          </View>
          <BottomInset />
        </KeyboardScroll>
      </KeyboardSafeView>
    </View>
  );
}
