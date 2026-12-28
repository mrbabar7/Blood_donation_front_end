import React, { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AuthPage, AuthTitle, CodeStep, Notice } from "../src/components/AuthKit";
import { CODE_LENGTH } from "../src/account/accountRules";
import { authApi } from "../src/api/auth";
import { codeProblem, generalNotice, type AuthNotice } from "../src/auth/problems";
import { useFinishSignIn } from "../src/auth/useFinishSignIn";
import { useAlert } from "../src/context/AlertContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useToast } from "../src/context/ToastContext";
import { useCountdown } from "../src/hooks/useCountdown";

const WAIT_SECONDS = 60;

/** Confirms the email address of a new account, and signs in. */
export default function Otp() {
  const { t } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const showToast = useToast();
  const finish = useFinishSignIn();
  const { email = "", keep } = useLocalSearchParams<{ email: string; keep?: string }>();

  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<AuthNotice | null>(null);
  const [busy, setBusy] = useState<"verify" | "resend" | null>(null);
  const { left, start } = useCountdown(WAIT_SECONDS);

  const verify = async () => {
    if (busy || code.length < CODE_LENGTH) return;
    setError(undefined);
    setNotice(null);
    setBusy("verify");
    try {
      const { data } = await authApi.verifyOtp(email, code);
      // What was chosen under "Keep me signed in" also counts for someone who had to confirm first
      await finish(data, keep !== "0");
      showToast(t("authEmailConfirmed"));
    } catch (err) {
      const problem = codeProblem(err);
      if ("notice" in problem) setNotice(problem.notice);
      else {
        setError(t(problem.code));
        if (problem.spent) setCode("");
      }
    } finally {
      setBusy(null);
    }
  };

  const resend = async () => {
    if (busy) return;
    setNotice(null);
    setBusy("resend");
    try {
      await authApi.resendOtp(email);
      setCode("");
      setError(undefined);
      start(WAIT_SECONDS);
      showToast(t("newCodeSentToEmail"));
    } catch (err: any) {
      if (err?.response?.data?.code === "ALREADY_VERIFIED") alert(t("authAlreadyTitle"), t("authAlreadyBody"), [{ text: t("signInTab"), onPress: () => router.back() }]);
      else setNotice(generalNotice(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <AuthPage title={t("confirmYourEmail")} onBack={() => router.back()}>
      <AuthTitle title={t("enterCodeWeEmailed")} body={`${t("sentToLabel")} \u2066${email}\u2069`} />
      {notice ? <Notice {...notice} /> : null}
      <CodeStep
        code={code}
        onChange={(c) => (setCode(c), setError(undefined))}
        error={error}
        wait={left}
        resending={busy === "resend"}
        onResend={resend}
        busy={busy === "verify"}
        busyLabel={t("signingYouIn")}
        label={t("verifyAndContinue")}
        onSubmit={verify}
        wrongLabel={t("wrongAddress")}
        onWrong={() => router.back()}
      />
    </AuthPage>
  );
}
