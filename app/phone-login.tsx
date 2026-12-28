import React, { useCallback, useState } from "react";
import { BackHandler, Keyboard, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import AppButton from "../src/components/AppButton";
import { AuthPage, AuthTitle, CodeStep, Notice } from "../src/components/AuthKit";
import Field from "../src/components/Field";
import { CODE_LENGTH, nameOf, nameProblem, pakistaniMobile } from "../src/account/accountRules";
import { authApi } from "../src/api/auth";
import { codeProblem, smsProblem, type AuthNotice } from "../src/auth/problems";
import { useFinishSignIn } from "../src/auth/useFinishSignIn";
import { useLanguage } from "../src/context/LanguageContext";
import { useToast } from "../src/context/ToastContext";
import { useCountdown } from "../src/hooks/useCountdown";
import { useSignedOutOnly } from "../src/navigation/useSignedOutOnly";

/** What the server waits between two messages when it doesn't say. */
const WAIT_SECONDS = 60;

export default function PhoneLogin() {
  useSignedOutOnly();
  const { t } = useLanguage();
  const router = useRouter();
  const finish = useFinishSignIn();
  const showToast = useToast();

  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [errors, setErrors] = useState<{ phone?: string; name?: string }>({});
  /** The number a code was sent to; the page then asks for the code. */
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string>();
  const [notice, setNotice] = useState<AuthNotice | null>(null);
  const [busy, setBusy] = useState<"send" | "verify" | null>(null);
  const { left, start } = useCountdown();

  const askNumber = useCallback(() => {
    setSentTo(null);
    setCode("");
    setCodeError(undefined);
    setNotice(null);
  }, []);
  // Android's Back goes from the code to the number, like the button in the header
  useFocusEffect(
    useCallback(() => {
      if (!sentTo) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        askNumber();
        return true;
      });
      return () => sub.remove();
    }, [sentTo, askNumber]),
  );

  const send = async (again = false) => {
    if (busy) return;
    const number = again ? sentTo : pakistaniMobile(phone);
    // Left empty by everyone who has an account already
    const wrongName = nameOf(name) ? nameProblem(name) : null;
    setErrors({ phone: number ? undefined : t("authPhoneBad"), name: wrongName ? t(wrongName) : undefined });
    if (!number || (wrongName && !again)) return;
    if (!again) Keyboard.dismiss();
    setNotice(null);
    setBusy("send");
    try {
      const { data } = await authApi.requestPhoneOtp(number);
      setCode("");
      setCodeError(undefined);
      setSentTo(number);
      start(data?.retryAfterSeconds || WAIT_SECONDS);
      if (again) showToast(t("accCodeAgain"));
    } catch (err) {
      const problem = smsProblem(err);
      if ("wait" in problem) {
        // One was sent a moment ago, and it still works
        setSentTo(number);
        start(problem.wait);
      } else if ("phone" in problem) {
        askNumber();
        setErrors({ phone: t(problem.phone) });
      } else setNotice(problem.notice);
    } finally {
      setBusy(null);
    }
  };

  const verify = async () => {
    if (busy || !sentTo || code.length < CODE_LENGTH) return;
    setCodeError(undefined);
    setNotice(null);
    setBusy("verify");
    try {
      const { data } = await authApi.verifyPhoneOtp(sentTo, code, nameOf(name) || undefined);
      await finish(data);
    } catch (err) {
      const problem = codeProblem(err);
      if ("notice" in problem) setNotice(problem.notice);
      else {
        setCodeError(t(problem.code));
        if (problem.spent) setCode("");
      }
    } finally {
      setBusy(null);
    }
  };

  if (sentTo)
    return (
      <AuthPage title={t("authPhoneFlow")} onBack={askNumber}>
        <AuthTitle title={t("otpPhoneTitle").replace("{n}", String(CODE_LENGTH))} body={`${t("otpSentBySms")} \u2066${sentTo.replace(/^(\+92)(\d{3})/, "$1 $2 ")}\u2069`} />
        {notice ? <Notice {...notice} /> : null}
        <CodeStep
          code={code}
          onChange={(c) => (setCode(c), setCodeError(undefined))}
          error={codeError}
          wait={left}
          resending={busy === "send"}
          onResend={() => send(true)}
          busy={busy === "verify"}
          busyLabel={t("signingYouIn")}
          label={t("verifyAndContinue")}
          onSubmit={verify}
          wrongLabel={t("authWrongNumber")}
          onWrong={askNumber}
        />
      </AuthPage>
    );

  return (
    <AuthPage title={t("authPhoneFlow")} onBack={() => router.back()}>
      <AuthTitle title={t("signInWithPhone")} body={t("willTextCodeTemplate").replace("{n}", String(CODE_LENGTH))} />
      {notice ? <Notice {...notice} /> : null}
      <View style={{ gap: 14 }}>
        <Field
          testID="phone-number"
          label={t("phoneNumberLabel")}
          icon="phone"
          prefix="+92"
          value={phone}
          error={errors.phone}
          editable={!busy}
          onChangeText={(v) => (setPhone(v), setErrors((old) => ({ ...old, phone: undefined })))}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
        />
        <Field
          testID="phone-name"
          label={t("authNameFirstTime")}
          icon="person"
          value={name}
          error={errors.name}
          editable={!busy}
          onChangeText={(v) => (setName(v), setErrors((old) => ({ ...old, name: undefined })))}
          autoCapitalize="words"
          autoComplete="name"
          returnKeyType="done"
          onSubmitEditing={() => send()}
        />
      </View>
      <AppButton testID="phone-send" label={t("sendCode")} onPress={() => send()} isLoading={busy === "send"} loadingLabel={t("pleaseWait")} />
    </AuthPage>
  );
}
