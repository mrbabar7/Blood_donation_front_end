// The sheets of Account settings: name, mobile number or email with its code, and password.
// A problem is shown under the field, where the person is looking.
import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View, type TextInput } from "react-native";
import AppText from "../components/AppText";
import { OtpBoxes } from "../components/AuthKit";
import { FormField, LargeButton } from "../components/DesignKit";
import LifecycleSheet, { SheetTitle } from "../components/LifecycleSheet";
import { apiError } from "../api/client";
import { userApi } from "../api/user";
import { useLanguage } from "../context/LanguageContext";
import { useDesign } from "../theme/redesign";
import { CODE_LENGTH, codeAfter, contactProblem, emailOf, emptyCode, mobileOf, passwordProblem, type ContactKind, type PasswordFields, type PasswordProblem } from "./accountRules";

type SheetProps = { visible: boolean; onClose: () => void };

function Body({ children, tone = "muted" }: { children: string; tone?: "muted" | "error" | "ok" }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  return (
    <AppText variant="body" accessibilityRole={tone === "error" ? "alert" : undefined} accessibilityLiveRegion={tone === "ok" ? "polite" : "none"} style={{ color: tone === "error" ? d.red : tone === "ok" ? d.teal : d.text2, textAlign: isRTL ? "right" : "left" }}>
      {children}
    </AppText>
  );
}

/** Cancel beside the main action. */
function Actions({ label, busy, onPress, onCancel }: { label: string; busy: boolean; onPress: () => void; onCancel: () => void }) {
  const { t, isRTL } = useLanguage();
  return (
    <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 10, marginTop: 6 }}>
      <LargeButton label={t("cancelLabel")} variant="outline" disabled={busy} onPress={onCancel} style={{ flex: 1 }} />
      <LargeButton label={label} loading={busy} onPress={onPress} style={{ flex: 1.3 }} />
    </View>
  );
}

function LinkButton({ label, disabled, onPress }: { label: string; disabled?: boolean; onPress: () => void }) {
  const d = useDesign();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={({ pressed }) => [styles.link, { opacity: disabled ? 0.5 : pressed ? 0.7 : 1 }]}>
      <AppText variant="button" style={{ color: d.teal, textAlign: "center" }}>{label}</AppText>
    </Pressable>
  );
}

export function NameSheet({ visible, onClose, name, onSaved }: SheetProps & { name: string; onSaved: (name: string) => void }) {
  const { t } = useLanguage();
  const [typed, setTyped] = useState(name);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!visible) return;
    setTyped(name);
    setError(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const save = async () => {
    const fullName = typed.trim();
    if (!fullName) return setError(t("fillFullName"));
    if (fullName === name) return onClose();
    setBusy(true);
    try {
      const res = await userApi.updateProfile({ fullName });
      onSaved(res.data.user.fullName);
    } catch (err) {
      setError(apiError(err).message);
    } finally {
      setBusy(false);
    }
  };
  const close = () => !busy && onClose();
  return (
    <LifecycleSheet testID="name-sheet" hasInput visible={visible} onClose={close}>
      <SheetTitle>{t("fullNameLabel")}</SheetTitle>
      <FormField label={t("fullNameLabel")} value={typed} error={error} editable={!busy} autoComplete="name" onChangeText={(v) => (setTyped(v), setError(undefined))} onSubmitEditing={save} returnKeyType="done" />
      <Actions label={t("saveChanges")} busy={busy} onPress={save} onCancel={close} />
    </LifecycleSheet>
  );
}

const CONTACT = {
  email: { add: "addEmailAction", change: "changeEmailAction", note: "emailChangeNote", field: "newEmailShort", other: "accOtherEmail" },
  mobile: { add: "addMobileAction", change: "changeMobileAction", note: "mobileChangeNote", field: "newMobileLabel", other: "accOtherMobile" },
} as const;
const START = { email: "", mobile: "+92 " };

/** The new email or number, then the code sent to it. Nothing changes until the code is right.
 *  Closing it by accident keeps the step: opened again, it still asks for the code. */
export function ContactSheet({ kind, current, visible, onClose, onSaved }: SheetProps & { kind: ContactKind; current: string; onSaved: (value: string) => void }) {
  const { t } = useLanguage();
  const words = CONTACT[kind];
  const [typed, setTyped] = useState(START[kind]);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [digits, setDigits] = useState(emptyCode);
  const [error, setError] = useState<string>();
  const [again, setAgain] = useState(false);
  const [busy, setBusy] = useState<"send" | "resend" | "verify" | null>(null);
  const boxes = useRef<Array<TextInput | null>>([]);

  const run = async (what: "send" | "resend" | "verify", work: () => Promise<void>) => {
    if (busy) return;
    setBusy(what);
    setError(undefined);
    setAgain(false);
    try {
      await work();
    } catch (err) {
      setError(apiError(err).message);
    } finally {
      setBusy(null);
    }
  };

  const restart = () => {
    setSentTo(null);
    setDigits(emptyCode());
    setError(undefined);
    setAgain(false);
  };

  const send = () => {
    const problem = contactProblem(kind, typed, current);
    if (problem) return setError(t(problem));
    return run("send", async () => {
      const to = kind === "email" ? emailOf(typed) : mobileOf(typed);
      await (kind === "email" ? userApi.requestEmailChange(to) : userApi.requestPhoneChange(to));
      setDigits(emptyCode());
      setSentTo(to);
    });
  };

  const resend = () =>
    run("resend", async () => {
      await (kind === "email" ? userApi.resendEmailChangeOtp() : userApi.requestPhoneChange(sentTo!));
      setDigits(emptyCode());
      setAgain(true);
      boxes.current[0]?.focus();
    });

  const verify = () => {
    const code = digits.join("");
    if (code.length < CODE_LENGTH) return setError(t("enterFullCode"));
    return run("verify", async () => {
      const value = kind === "email" ? (await userApi.verifyEmailChange(code)).data.newEmail : (await userApi.verifyPhoneChange(sentTo!, code)).data.phone;
      restart();
      setTyped(START[kind]);
      onSaved(value);
    });
  };

  const fill = (value: string, at: number) => {
    const next = codeAfter(digits, at, value);
    setDigits(next);
    setError(undefined);
    const empty = next.indexOf("");
    if (value) boxes.current[empty < 0 ? CODE_LENGTH - 1 : value.length > 1 ? empty : Math.min(at + 1, CODE_LENGTH - 1)]?.focus();
  };

  const close = () => !busy && onClose();
  return (
    <LifecycleSheet testID={`${kind}-sheet`} hasInput visible={visible} onClose={close}>
      {sentTo ? (
        <>
          <SheetTitle>{t("accCodeTitle")}</SheetTitle>
          {/* The marks keep an address or number left to right inside Urdu */}
          <Body>{t("accCodeSent").replace("{to}", `\u2066${sentTo}\u2069`)}</Body>
          <View style={{ marginTop: 4 }}>
            <OtpBoxes digits={digits} inputs={boxes} onChangeDigit={fill} onFill={fill} compact autoFocus />
          </View>
          {!!error && <Body tone="error">{error}</Body>}
          {again && <Body tone="ok">{t("accCodeAgain")}</Body>}
          <LargeButton label={t("accVerify")} loading={busy === "verify"} disabled={!!busy && busy !== "verify"} onPress={verify} style={{ marginTop: 4 }} />
          <View>
            <LinkButton label={t("resendVerificationCode")} disabled={!!busy} onPress={resend} />
            <LinkButton label={t(words.other)} disabled={!!busy} onPress={restart} />
          </View>
        </>
      ) : (
        <>
          <SheetTitle>{t(current ? words.change : words.add)}</SheetTitle>
          {!!current && <Body>{t(words.note)}</Body>}
          <FormField
            label={t(words.field)}
            value={typed}
            error={error}
            editable={!busy}
            onChangeText={(v) => (setTyped(v), setError(undefined))}
            onSubmitEditing={send}
            keyboardType={kind === "email" ? "email-address" : "phone-pad"}
            autoComplete={kind === "email" ? "email" : "tel"}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Actions label={t("accSendCode")} busy={busy === "send"} onPress={send} onCancel={close} />
        </>
      )}
    </LifecycleSheet>
  );
}

const NO_PASSWORD: PasswordFields = { current: "", next: "", again: "" };

export function PasswordSheet({ visible, onClose, onSaved }: SheetProps & { onSaved: () => void }) {
  const { t } = useLanguage();
  const [typed, setTyped] = useState(NO_PASSWORD);
  const [problem, setProblem] = useState<{ field: PasswordProblem["field"]; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // Passwords don't stay behind in a closed sheet
  useEffect(() => {
    if (visible) return;
    setTyped(NO_PASSWORD);
    setProblem(null);
  }, [visible]);

  const save = async () => {
    const found = passwordProblem(typed);
    if (found) return setProblem({ field: found.field, text: t(found.text) });
    setBusy(true);
    try {
      await userApi.changePassword(typed.current, typed.next);
      onSaved();
    } catch (err: any) {
      setProblem({ field: err?.response?.data?.field === "currentPassword" ? "current" : "again", text: apiError(err).message });
    } finally {
      setBusy(false);
    }
  };
  const field = (key: keyof PasswordFields) => ({
    value: typed[key],
    error: problem?.field === key ? problem.text : undefined,
    editable: !busy,
    secureToggle: true,
    onChangeText: (v: string) => {
      setTyped((old) => ({ ...old, [key]: v }));
      setProblem(null);
    },
  });
  const close = () => !busy && onClose();
  return (
    <LifecycleSheet testID="password-sheet" hasInput visible={visible} onClose={close}>
      <SheetTitle>{t("changePasswordButton")}</SheetTitle>
      <FormField label={t("currentPasswordLabel")} autoComplete="current-password" {...field("current")} />
      <FormField label={t("newPasswordLabel")} autoComplete="new-password" {...field("next")} />
      <FormField label={t("confirmNewPasswordLabel")} autoComplete="new-password" {...field("again")} />
      <LargeButton label={t("changePasswordButton")} loading={busy} onPress={save} style={{ marginTop: 6 }} />
    </LifecycleSheet>
  );
}

const styles = StyleSheet.create({
  link: { minHeight: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
});
