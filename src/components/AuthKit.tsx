// The parts the sign-in pages are made of: the page itself with its fixed header, titles,
// notices and the code boxes. AuthHeader is also the header of the request pages.
import React, { useRef, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppButton from "./AppButton";
import AppText from "./AppText";
import BrandMark from "./BrandMark";
import Icon from "./Icon";
import KeyboardFormView from "./KeyboardFormView";
import { CODE_LENGTH, codeFrom } from "../account/accountRules";
import type { AuthNotice } from "../auth/problems";
import { APP_NAME } from "../constants/brand";
import { useLanguage } from "../context/LanguageContext";
import { clock } from "../hooks/useCountdown";
import { useDesign } from "../theme/redesign";
import { F } from "../theme/fonts";

/** Round back button and the name of the page; stays in place while the page scrolls. */
export function AuthHeader({ title, onBack }: { title: string; onBack: () => void }) {
  const d = useDesign();
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useLanguage();
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: d.canvas }}>
      <View style={[styles.header, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <Pressable
          testID="page-back"
          onPress={onBack}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={t("goBackLabel")}
          style={({ pressed }) => [styles.back, { backgroundColor: pressed ? d.tealTint : d.surface, borderColor: d.border }]}
        >
          <View style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}>
            <Icon symbol="arrowBack" size={22} color={d.ink} />
          </View>
        </Pressable>
        <AppText variant="h3" weight="semibold" accessibilityRole="header" numberOfLines={1} style={[styles.headerTitle, { color: d.ink, textAlign: isRTL ? "right" : "left" }]}>
          {title}
        </AppText>
      </View>
    </View>
  );
}

/** A sign-in page: its header, and a form that keeps clear of the keyboard. */
export function AuthPage({ title, onBack, children }: { title?: string; onBack?: () => void; children: React.ReactNode }) {
  const d = useDesign();
  const insets = useSafeAreaInsets();
  const { isRTL } = useLanguage();
  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      {onBack ? (
        <AuthHeader title={title ?? ""} onBack={onBack} />
      ) : (
        <View style={{ paddingTop: insets.top }}>
          <View style={[styles.brand, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
            <BrandMark size={36} />
            <AppText variant="h3" weight="semibold" style={[styles.brandName, { color: d.ink }]}>{APP_NAME}</AppText>
          </View>
        </View>
      )}
      <KeyboardFormView contentContainerStyle={[styles.page, { paddingTop: onBack ? 24 : 20 }]}>{children}</KeyboardFormView>
    </View>
  );
}

export function AuthTitle({ title, body, large }: { title: string; body?: string; large?: boolean }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  return (
    <View style={{ gap: 6 }}>
      <AppText variant="h1" weight="bold" accessibilityRole="header" style={[large ? styles.titleLarge : styles.title, { color: d.ink, textAlign: align }, isRTL && { lineHeight: 48 }]}>{title}</AppText>
      {body ? <AppText variant="body" weight="medium" style={[styles.body, { color: d.text2, textAlign: align }, isRTL && { lineHeight: 28 }]}>{body}</AppText> : null}
    </View>
  );
}

/** What went wrong and what to do about it, above the fields it is about. */
export function Notice({ tone, title, body }: AuthNotice) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  const look = {
    error: { face: d.redTint, line: d.dark ? d.red : "#F3BFC8", ink: d.errorInk, icon: "alert-circle-outline" },
    offline: { face: d.warnBg, line: d.warnBorder, ink: d.warnText, icon: "cloud-offline-outline" },
    info: { face: d.infoBg, line: d.infoBorder, ink: d.infoText, icon: "information-circle-outline" },
  }[tone];
  return (
    <View testID={`auth-notice-${tone}`} accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.notice, { flexDirection: isRTL ? "row-reverse" : "row", backgroundColor: look.face, borderColor: look.line }]}>
      <Icon name={look.icon as any} size={20} color={look.ink} />
      <View style={{ flex: 1, gap: 1 }}>
        <AppText variant="body" weight="bold" style={{ color: look.ink, textAlign: align }}>{t(title)}</AppText>
        <AppText variant="label" weight="medium" style={{ color: look.ink, textAlign: align }}>{t(body)}</AppText>
      </View>
    </View>
  );
}

/** Text that works like a button, with a full-size touch area. */
export function LinkText({ label, onPress, disabled, align = "center" }: { label: string; onPress?: () => void; disabled?: boolean; align?: "left" | "right" | "center" }) {
  const d = useDesign();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} hitSlop={{ left: 8, right: 8 }} style={({ pressed }) => [styles.link, { opacity: disabled ? 0.5 : pressed ? 0.7 : 1 }]}>
      <AppText variant="button" weight="bold" style={{ color: d.teal, textAlign: align }}>{label}</AppText>
    </Pressable>
  );
}

/**
 * The six boxes of a code. They only show it: one field lies over them, so typing, deleting,
 * pasting and the code the phone offers all work as in any other field. A code is always
 * read from left to right, in Urdu too.
 */
export function OtpBoxes({ code, onChange, error, disabled, autoFocus, ref }: { code: string; onChange: (code: string) => void; error?: boolean; disabled?: boolean; autoFocus?: boolean; ref?: React.Ref<TextInput> }) {
  const d = useDesign();
  const { t } = useLanguage();
  const [focused, setFocused] = useState(false);
  const next = Math.min(code.length, CODE_LENGTH - 1);
  return (
    <View style={styles.boxes}>
      {Array.from({ length: CODE_LENGTH }, (_, i) => {
        const here = focused && i === next && !disabled;
        return (
          <View key={i} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[styles.box, { backgroundColor: disabled ? d.divider : d.surface, borderColor: error ? d.red : here ? d.teal : d.field, borderWidth: error || here ? 2 : 1 }]}>
            {code[i] ? <AppText variant="h2" weight="bold" maxFontSizeMultiplier={1.2} style={[styles.digit, { color: d.ink }]}>{code[i]}</AppText> : here ? <View style={[styles.caret, { backgroundColor: d.teal }]} /> : null}
          </View>
        );
      })}
      <TextInput
        ref={ref}
        testID="code-input"
        accessibilityLabel={t("authCodeField")}
        value={code}
        onChangeText={(typed) => onChange(codeFrom(code, typed))}
        editable={!disabled}
        autoFocus={autoFocus}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        caretHidden
        style={styles.typing}
      />
    </View>
  );
}

type CodeStepProps = {
  code: string;
  onChange: (code: string) => void;
  /** Under the boxes. */
  error?: string;
  /** Seconds until another code can be asked for. */
  wait: number;
  resending: boolean;
  onResend: () => void;
  busy?: boolean;
  busyLabel?: string;
  label: string;
  onSubmit: () => void;
  /** Goes back to the number or address the code was sent to. */
  wrongLabel: string;
  onWrong: () => void;
};

/** Everything under the title of a page that asks for a code; the same by SMS and by email. */
export function CodeStep({ code, onChange, error, wait, resending, onResend, busy = false, busyLabel, label, onSubmit, wrongLabel, onWrong }: CodeStepProps) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const field = useRef<TextInput>(null);
  const row = isRTL ? "row-reverse" : "row";
  const [start, end] = isRTL ? (["right", "left"] as const) : (["left", "right"] as const);
  return (
    <>
      <View style={{ gap: 10 }}>
        <OtpBoxes ref={field} code={code} onChange={onChange} error={!!error} disabled={busy} autoFocus />
        {error ? (
          <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ flexDirection: row, gap: 8, alignItems: "flex-start" }}>
            <Icon name="alert-circle-outline" size={18} color={d.red} />
            <AppText variant="body" weight="medium" style={{ flex: 1, color: d.red, textAlign: start }}>{error}</AppText>
          </View>
        ) : null}
      </View>
      <AppButton testID="code-submit" label={label} onPress={onSubmit} disabled={code.length < CODE_LENGTH} isLoading={busy} loadingLabel={busyLabel} />
      <View style={[styles.links, { flexDirection: row }]}>
        {wait > 0 ? (
          <AppText variant="body" weight="medium" style={{ color: d.text2 }}>{t("resendInTemplate").replace("{time}", `\u2066${clock(wait)}\u2069`)}</AppText>
        ) : (
          <LinkText
            label={resending ? t("pleaseWait") : t("resendCode")}
            align={start}
            disabled={resending || busy}
            onPress={() => {
              field.current?.focus();
              onResend();
            }}
          />
        )}
        <LinkText label={wrongLabel} align={end} disabled={busy} onPress={onWrong} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  header: { height: 56, alignItems: "center", gap: 12, paddingHorizontal: 16 },
  back: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  headerTitle: { flex: 1, fontSize: 17, lineHeight: 26 },
  brand: { height: 56, alignItems: "center", gap: 10, paddingHorizontal: 24 },
  brandName: { fontSize: 18, lineHeight: 26 },
  page: { width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 24, paddingBottom: 24, gap: 22 },
  title: { fontSize: 26, lineHeight: 34 },
  titleLarge: { fontSize: 28, lineHeight: 36 },
  body: { fontSize: 15, lineHeight: 22 },
  notice: { gap: 10, alignItems: "flex-start", borderWidth: 1, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14 },
  link: { minHeight: 44, justifyContent: "center" },
  links: { alignItems: "center", justifyContent: "space-between", minHeight: 44, gap: 16 },
  boxes: { flexDirection: "row", gap: 8 },
  box: { flex: 1, height: 58, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  digit: { fontFamily: F.display, fontSize: 22, lineHeight: 28 },
  caret: { width: 2, height: 22, borderRadius: 1 },
  // The tiny text keeps the cursor behind the last digit, wherever the boxes are touched
  typing: { ...StyleSheet.absoluteFillObject, color: "transparent", backgroundColor: "transparent", fontSize: 1, padding: 0 },
});
