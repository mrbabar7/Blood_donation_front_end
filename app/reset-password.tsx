import React, { useCallback, useRef, useState } from "react";
import { BackHandler, Keyboard, View, type TextInput } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import AppButton from "../src/components/AppButton";
import AppModal from "../src/components/AppModal";
import { AuthPage, AuthTitle, CodeStep, Notice } from "../src/components/AuthKit";
import Field from "../src/components/Field";
import { newPasswordProblem } from "../src/account/accountRules";
import { authApi } from "../src/api/auth";
import { codeProblem, generalNotice, type AuthNotice } from "../src/auth/problems";
import { useLanguage } from "../src/context/LanguageContext";
import { useToast } from "../src/context/ToastContext";
import { useCountdown } from "../src/hooks/useCountdown";
import { goToLogin } from "../src/navigation/stackReset";

const WAIT_SECONDS = 60;

/** The emailed code, then the new password. The server checks both together, so a wrong code comes back here. */
export default function ResetPassword() {
  const { t } = useLanguage();
  const router = useRouter();
  const showToast = useToast();
  const { email = "" } = useLocalSearchParams<{ email: string }>();

  const [step, setStep] = useState<"code" | "password">("code");
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string>();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [errors, setErrors] = useState<{ password?: string; again?: string }>({});
  const [notice, setNotice] = useState<AuthNotice | null>(null);
  const [busy, setBusy] = useState<"save" | "resend" | null>(null);
  const [done, setDone] = useState(false);
  const { left, start } = useCountdown(WAIT_SECONDS);
  const againField = useRef<TextInput>(null);

  const askCode = useCallback((error?: string) => {
    setStep("code");
    setNotice(null);
    setCodeError(error);
  }, []);
  useFocusEffect(
    useCallback(() => {
      if (step !== "password") return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        askCode();
        return true;
      });
      return () => sub.remove();
    }, [step, askCode]),
  );

  const resend = async () => {
    if (busy) return;
    setNotice(null);
    setBusy("resend");
    try {
      await authApi.forgotPassword(email);
      setCode("");
      setCodeError(undefined);
      start(WAIT_SECONDS);
      showToast(t("newCodeSentToEmail"));
    } catch (err) {
      setNotice(generalNotice(err));
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    if (busy) return;
    const wrong = newPasswordProblem(password);
    const differs = !wrong && password !== again;
    setErrors({ password: wrong ? t(wrong) : undefined, again: differs ? t("passwordsDontMatch") : undefined });
    setNotice(null);
    if (wrong || differs) return;
    Keyboard.dismiss();
    setBusy("save");
    try {
      await authApi.resetPassword(email, code, password);
      setDone(true);
    } catch (err: any) {
      const data = err?.response?.data;
      if (data?.field === "password" && data.message) return setErrors({ password: data.message });
      const problem = codeProblem(err);
      if ("notice" in problem) return setNotice(problem.notice);
      if (problem.spent) setCode("");
      askCode(t(problem.code));
    } finally {
      setBusy(null);
    }
  };

  if (step === "code")
    return (
      <AuthPage title={t("authResetFlow")} onBack={() => router.back()}>
        <AuthTitle title={t("enterCodeWeEmailed")} body={`${t("sentToLabel")} \u2066${email}\u2069`} />
        {notice ? <Notice {...notice} /> : null}
        <CodeStep
          code={code}
          onChange={(c) => (setCode(c), setCodeError(undefined))}
          error={codeError}
          wait={left}
          resending={busy === "resend"}
          onResend={resend}
          label={t("continueLabel")}
          onSubmit={() => {
            setNotice(null);
            setStep("password");
          }}
          wrongLabel={t("wrongAddress")}
          onWrong={() => router.back()}
        />
      </AuthPage>
    );

  return (
    <AuthPage title={t("authResetFlow")} onBack={() => askCode()}>
      <AuthTitle title={t("setNewPasswordTitle")} body={t("authNewPasswordBody")} />
      {notice ? <Notice {...notice} /> : null}
      <View style={{ gap: 14 }}>
        <Field
          testID="reset-password"
          autoFocus
          label={t("newPasswordLabel")}
          icon="lock"
          value={password}
          error={errors.password}
          hint={t("passwordHint")}
          editable={!busy}
          onChangeText={(v) => (setPassword(v), setErrors({}))}
          secureToggle
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => againField.current?.focus()}
        />
        <Field
          ref={againField}
          testID="reset-again"
          label={t("confirmNewPasswordLabel")}
          icon="lock"
          value={again}
          error={errors.again}
          editable={!busy}
          onChangeText={(v) => (setAgain(v), setErrors({}))}
          secureToggle
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="done"
          onSubmitEditing={save}
        />
      </View>
      <AppButton testID="reset-submit" label={t("saveNewPassword")} onPress={save} isLoading={busy === "save"} loadingLabel={t("pleaseWait")} />
      {/* There is nothing left to do on this page, so closing the message also goes to sign-in */}
      <AppModal visible={done} onClose={() => goToLogin(router)} tone="success" title={t("passwordResetSuccessTitle")} message={t("passwordResetSuccessBody")} buttons={[{ label: t("signInTab"), onPress: () => goToLogin(router) }]} />
    </AuthPage>
  );
}
