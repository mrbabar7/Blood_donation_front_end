import React, { useState } from "react";
import { Keyboard } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import AppButton from "../src/components/AppButton";
import AppText from "../src/components/AppText";
import { AuthPage, AuthTitle, Notice } from "../src/components/AuthKit";
import Field from "../src/components/Field";
import { emailIsWhole, emailOf } from "../src/account/accountRules";
import { authApi } from "../src/api/auth";
import { generalNotice, type AuthNotice } from "../src/auth/problems";
import { useLanguage } from "../src/context/LanguageContext";
import { useDesign } from "../src/theme/redesign";

/** Emails a code to the account; reset-password.tsx asks for it. */
export default function ForgotPassword() {
  const d = useDesign();
  const { t } = useLanguage();
  const router = useRouter();
  const { email: typedBefore } = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(typedBefore ?? "");
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<AuthNotice | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (loading) return;
    setNotice(null);
    if (!emailIsWhole(email)) return setError(t("authEmailBad"));
    setError(undefined);
    Keyboard.dismiss();
    const address = emailOf(email);
    setLoading(true);
    try {
      await authApi.forgotPassword(address);
      router.push({ pathname: "/reset-password", params: { email: address } });
    } catch (err: any) {
      if (err?.response?.status === 404) setError(t("authEmailUnknown"));
      else setNotice(generalNotice(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthPage title={t("authResetFlow")} onBack={() => router.back()}>
      <AuthTitle title={t("forgotPasswordTitle")} body={t("forgotSubtitleDesign")} />
      {notice ? <Notice {...notice} /> : null}
      <Field
        testID="forgot-email"
        label={t("emailAddress")}
        icon="mail"
        value={email}
        error={error}
        editable={!loading}
        onChangeText={(v) => (setEmail(v), setError(undefined), setNotice(null))}
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="username"
        keyboardType="email-address"
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      <AppButton testID="forgot-submit" label={t("emailMyResetCode")} onPress={submit} isLoading={loading} loadingLabel={t("pleaseWait")} />
      <AppText variant="body" weight="medium" style={{ color: d.text2, textAlign: "center" }}>{t("authResetNote")}</AppText>
    </AuthPage>
  );
}
