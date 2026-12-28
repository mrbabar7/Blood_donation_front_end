import React, { useRef, useState } from "react";
import { Keyboard, Pressable, StyleSheet, View, type TextInput } from "react-native";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import Svg, { Path } from "react-native-svg";
import AppButton from "../src/components/AppButton";
import AppText from "../src/components/AppText";
import { AuthPage, AuthTitle, LinkText, Notice } from "../src/components/AuthKit";
import Field from "../src/components/Field";
import Icon from "../src/components/Icon";
import { emailIsWhole, emailOf, nameOf, nameProblem, newPasswordProblem } from "../src/account/accountRules";
import { authApi } from "../src/api/auth";
import { signInWithGoogle } from "../src/auth/googleSignIn";
import { formProblem, generalNotice, GOOGLE_FAILED, noAnswer, WRONG_DETAILS, type AuthNotice } from "../src/auth/problems";
import { useFinishSignIn } from "../src/auth/useFinishSignIn";
import { useLanguage } from "../src/context/LanguageContext";
import { useSignedOutOnly } from "../src/navigation/useSignedOutOnly";
import { useDesign } from "../src/theme/redesign";

WebBrowser.maybeCompleteAuthSession();

type Mode = "login" | "signup";
type Errors = { name?: string; email?: string; password?: string };

function GoogleG() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59A14.5 14.5 0 019.5 24c0-1.59.28-3.14.76-4.59l-7.98-6.19A23.99 23.99 0 000 24c0 3.87.92 7.52 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

function ModeTabs({ mode, onChange, disabled }: { mode: Mode; onChange: (mode: Mode) => void; disabled: boolean }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  return (
    <View accessibilityRole="tablist" style={[styles.tabs, { flexDirection: isRTL ? "row-reverse" : "row", borderBottomColor: d.border }]}>
      {(["login", "signup"] as const).map((key) => {
        const on = key === mode;
        return (
          <Pressable key={key} testID={`auth-tab-${key}`} disabled={disabled} onPress={() => onChange(key)} accessibilityRole="tab" accessibilityState={{ selected: on, disabled }} style={[styles.tab, { borderBottomColor: on ? d.teal : "transparent" }]}>
            <AppText variant="button" weight="bold" style={{ color: on ? d.teal : d.text2 }}>{t(key === "login" ? "signInTab" : "createAccountTab")}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

function KeepSignedIn({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  return (
    <Pressable onPress={() => onChange(!on)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={t("keepMeSignedIn")} style={[styles.keep, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
      <View style={[styles.check, { backgroundColor: on ? d.btn : d.surface, borderColor: on ? d.btn : d.field }]}>{on ? <Icon symbol="check" size={16} color={d.btnInk} /> : null}</View>
      <AppText variant="body" weight="medium" style={{ flexShrink: 1, color: d.ink, textAlign: isRTL ? "right" : "left" }}>{t("keepMeSignedIn")}</AppText>
    </Pressable>
  );
}

export default function Login() {
  useSignedOutOnly();
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const router = useRouter();
  const finish = useFinishSignIn();

  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState<AuthNotice | null>(null);
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const emailField = useRef<TextInput>(null);
  const passwordField = useRef<TextInput>(null);
  const signup = mode === "signup";
  const busy = loading || googleLoading;

  const problems = (): Errors => {
    const found: Errors = {};
    const wrongName = signup && nameProblem(name);
    if (wrongName) found.name = t(wrongName);
    if (!emailIsWhole(email)) found.email = t("authEmailBad");
    const wrongPassword = signup ? newPasswordProblem(password) : password ? null : "authPasswordMissing";
    if (wrongPassword) found.password = t(wrongPassword);
    return found;
  };

  const submit = async () => {
    if (busy) return;
    const found = problems();
    setErrors(found);
    setNotice(null);
    if (Object.keys(found).length) return;
    Keyboard.dismiss();
    const address = emailOf(email);
    const enterCode = () => router.push({ pathname: "/otp", params: { email: address, keep: signup || keepSignedIn ? "1" : "0" } });
    setLoading(true);
    try {
      if (signup) {
        await authApi.signUp(nameOf(name), address, password);
        enterCode();
      } else {
        const { data } = await authApi.logIn(address, password);
        await finish(data, keepSignedIn);
      }
    } catch (err: any) {
      if (err?.response?.data?.notVerified) return enterCode();
      const problem = formProblem(err);
      if ("field" in problem) setErrors({ [problem.field]: problem.text });
      else setNotice(problem.notice);
    } finally {
      setLoading(false);
    }
  };

  const google = async () => {
    if (busy) return;
    setErrors({});
    setNotice(null);
    setGoogleLoading(true);
    try {
      const session = await signInWithGoogle();
      if (session) await finish(session);
    } catch (err: any) {
      setNotice(noAnswer(err) || err?.response?.status === 429 ? generalNotice(err) : GOOGLE_FAILED);
    } finally {
      setGoogleLoading(false);
    }
  };

  const change = (next: Mode) => {
    if (next === mode) return;
    setMode(next);
    setPassword("");
    setErrors({});
    setNotice(null);
  };
  // An error is gone as soon as the person starts to correct it
  const typing = (key: keyof Errors, set: (v: string) => void) => (v: string) => {
    set(v);
    if (errors[key]) setErrors((old) => ({ ...old, [key]: undefined }));
    if (notice) setNotice(null);
  };
  const wrong = notice === WRONG_DETAILS;
  const row = isRTL ? "row-reverse" : "row";

  return (
    <AuthPage>
      <AuthTitle large title={t(signup ? "createYourAccount" : "welcomeBack")} />
      <ModeTabs mode={mode} onChange={change} disabled={busy} />
      {notice ? <Notice {...notice} /> : null}
      <View style={{ gap: 14 }}>
        {signup ? (
          <Field
            testID="auth-name"
            label={t("fullNameLabel")}
            icon="person"
            value={name}
            error={errors.name}
            editable={!busy}
            onChangeText={typing("name", setName)}
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => emailField.current?.focus()}
          />
        ) : null}
        <Field
          ref={emailField}
          testID="auth-email"
          label={t("emailAddress")}
          icon="mail"
          value={email}
          error={errors.email}
          editable={!busy}
          onChangeText={typing("email", setEmail)}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="username"
          keyboardType="email-address"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordField.current?.focus()}
        />
        <Field
          ref={passwordField}
          testID="auth-password"
          label={t("password")}
          icon="lock"
          value={password}
          error={errors.password}
          invalid={wrong || !!errors.password}
          hint={signup ? t("passwordHint") : undefined}
          editable={!busy}
          onChangeText={typing("password", setPassword)}
          secureToggle
          autoComplete={signup ? "new-password" : "current-password"}
          textContentType={signup ? "newPassword" : "password"}
          returnKeyType="done"
          onSubmitEditing={submit}
        />
        {signup ? null : (
          <View style={[styles.options, { flexDirection: row }]}>
            <KeepSignedIn on={keepSignedIn} onChange={setKeepSignedIn} />
            <LinkText label={t("forgotPasswordLink")} align={isRTL ? "left" : "right"} disabled={busy} onPress={() => router.push({ pathname: "/forgot-password", params: { email: emailOf(email) } })} />
          </View>
        )}
      </View>
      <AppButton
        testID="auth-submit"
        label={t(signup ? "createAccountTab" : "signInTab")}
        onPress={submit}
        isLoading={loading}
        loadingLabel={t(signup ? "creatingAccountLoading" : "loggingIn")}
        disabled={googleLoading}
      />
      <View style={[styles.or, { flexDirection: row }]}>
        <View style={[styles.line, { backgroundColor: d.border }]} />
        <AppText variant="label" weight="medium" style={{ color: d.muted }}>{t("orDivider")}</AppText>
        <View style={[styles.line, { backgroundColor: d.border }]} />
      </View>
      <View style={{ gap: 12 }}>
        <AppButton label={t("continueWithGoogle")} adornment={<GoogleG />} variant="outline" plain height={52} onPress={google} isLoading={googleLoading} loadingLabel={t("pleaseWait")} disabled={loading} />
        <AppButton label={t("continueWithPhoneNumber")} ionIcon="call-outline" variant="outline" plain height={52} onPress={() => router.push("/phone-login")} disabled={busy} />
      </View>
    </AuthPage>
  );
}

const styles = StyleSheet.create({
  tabs: { borderBottomWidth: 1 },
  tab: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderBottomWidth: 3, marginBottom: -1 },
  options: { alignItems: "center", justifyContent: "space-between", gap: 12 },
  keep: { flexShrink: 1, minHeight: 44, alignItems: "center", gap: 10 },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  or: { alignItems: "center", gap: 12 },
  line: { flex: 1, height: 1 },
});
