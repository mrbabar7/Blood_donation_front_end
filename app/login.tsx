import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  TextInputProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";
import { useDesign } from "../src/theme/redesign";
import { MaterialSymbolName } from "../src/theme/materialSymbolPaths";
import KeyboardFormView from "../src/components/KeyboardFormView";
import { authApi, googleAuthUrl } from "../src/api/auth";
import { apiError } from "../src/api/client";
import { useAuth } from "../src/context/AuthContext";
import { textStyle, inputStyle } from "../src/theme/typography";
import Icon from "../src/components/Icon";
import AppButton from "../src/components/AppButton";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path } from "react-native-svg";
import BrandMark from "../src/components/BrandMark";
import { GradientBox } from "../src/components/GradientTile";
import { cardDepth } from "../src/theme/depth";
import { BUTTON_RADIUS } from "../src/theme/tokens";
import { resetTo } from "../src/navigation/stackReset";
import { loginStart } from "../src/navigation/workspaceStore";
import { useSignedOutOnly } from "../src/navigation/useSignedOutOnly";

// Multicolour Google "G" (new design shows the real mark on the Google button).
function GoogleG({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <Path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <Path
        fill="#FBBC05"
        d="M10.53 28.59A14.5 14.5 0 019.5 24c0-1.59.28-3.14.76-4.59l-7.98-6.19A23.99 23.99 0 000 24c0 3.87.92 7.52 2.56 10.78l7.97-6.19z"
      />
      <Path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </Svg>
  );
}

// ---- Login UI pieces — measured from the redesign PDF (screen 05) ----------

function SegmentedTabs({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: any) => void;
  options: { key: string; label: string }[];
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  return (
    <View
      style={[
        styles.segment,
        cardDepth(d.dark, 1),
        {
          backgroundColor: d.dark ? d.surface : d.segment,
          borderColor: d.border,
          flexDirection: isRTL ? "row-reverse" : "row",
          gap: 4,
        },
      ]}
    >
      {options.map((o) => {
        const active = value === o.key;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[
              styles.segmentItem,
              active
                ? {
                    backgroundColor: d.buttonBottom,
                  }
                : {
                    backgroundColor: d.surface,
                  },
            ]}
          >
            {active && (
              <LinearGradient
                pointerEvents="none"
                colors={[d.buttonTop, d.buttonBottom]}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={[
                  StyleSheet.absoluteFill,
                  { borderRadius: BUTTON_RADIUS },
                ]}
              />
            )}

            <Text
              style={{
                ...textStyle("body", "semibold"),
                color: active ? "#FFFFFF" : d.text2,
              }}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

type FieldProps = TextInputProps & {
  label: string;
  icon: MaterialSymbolName;
  error?: string;
  secureToggle?: boolean;
};

function Field({
  label,
  icon,
  error,
  secureToggle,
  secureTextEntry,
  style,
  ...rest
}: FieldProps) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const borderColor = error ? d.red : focused ? d.teal : d.border;
  const dir = isRTL ? "row-reverse" : "row";
  return (
    <View style={{ marginBottom: 12 }}>
      <Text
        style={[
          styles.fieldLabel,
          { color: d.ink, textAlign: isRTL ? "right" : "left" },
        ]}
      >
        {label}
      </Text>
      <View
        style={[
          styles.fieldWrap,
          { borderColor, backgroundColor: d.surface, flexDirection: dir },
        ]}
      >
        <Icon symbol={icon} size="medium" tone="secondary" />
        <TextInput
          placeholderTextColor={d.muted}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          secureTextEntry={secureToggle ? hidden : secureTextEntry}
          style={[
            styles.fieldInput,
            { color: d.ink, textAlign: isRTL ? "right" : "left" },
            style,
          ]}
          {...rest}
        />
        {secureToggle && (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={hidden ? t("showPassword") : t("hidePassword")}
          >
            <Icon
              symbol="visibility"
              size="medium"
              tone="secondary"
              slash={!hidden}
            />
          </Pressable>
        )}
      </View>
      {!!error && (
        <View style={[styles.errorRow, { flexDirection: dir }]}>
          <Icon symbol="error" size={16} color={d.red} />
          <Text
            style={[
              styles.errorText,
              { color: d.red, textAlign: isRTL ? "right" : "left" },
            ]}
          >
            {error}
          </Text>
        </View>
      )}
    </View>
  );
}

function Checkbox({
  checked,
  onToggle,
  label,
}: {
  checked: boolean;
  onToggle: () => void;
  label: string;
}) {
  const d = useDesign();
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      hitSlop={8}
      style={{ flexDirection: "row", alignItems: "center" }}
    >
      <View
        style={[
          styles.check,
          checked
            ? { backgroundColor: d.buttonBottom, borderColor: d.buttonBottom }
            : { borderColor: d.dot, borderWidth: 1.5 },
        ]}
      >
        {checked && <Icon symbol="check" size={15} color={d.onTeal} />}
      </View>
      <Text
        style={{
          color: d.text2,
          ...textStyle("label", "regular"),
          marginLeft: 8,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

WebBrowser.maybeCompleteAuthSession();

export default function Login() {
  useSignedOutOnly();
  const d = useDesign();
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const { signIn } = useAuth();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>(
    {},
  );
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const submit = async () => {
    setErrors({});
    setLoading(true);
    try {
      if (mode === "signup") {
        await authApi.signUp(name, email, password);
        router.push({ pathname: "/otp", params: { email } });
        return;
      }
      const res = await authApi.logIn(email, password);
      const data = res.data;
      if (data.success) {
        const start = await loginStart(data.user?.userId);
        await signIn(data.token, data.user, keepSignedIn, {
          refreshToken: data.refreshToken,
          sessionExpiresAt: data.sessionExpiresAt,
        });
        resetTo(router, start);
      }
    } catch (err: any) {
      const status = err?.response?.status;
      const data = err?.response?.data;
      if (status === 401 && data?.notVerified) {
        router.push({ pathname: "/otp", params: { email } });
        return;
      }
      const { message, field } = apiError(err);
      if (field) setErrors({ [field]: message } as any);
      else if (mode === "login" && status === 401)
        setErrors({ password: message });
      else alert(t("errorTitle"), message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    try {
      const { url, redirectUri } = googleAuthUrl();
      const result = await WebBrowser.openAuthSessionAsync(url, redirectUri);
      console.log("google auth results are : ", result);
      if (result.type === "success" && result.url) {
        const parsed = Linking.parse(result.url);
        const code = parsed.queryParams?.code as string | undefined;
        const token = parsed.queryParams?.token as string | undefined;
        const userRaw = parsed.queryParams?.user as string | undefined;

        // Current backend: the redirect carries a one-time code that is
        // exchanged over HTTPS for the access + refresh tokens.
        if (code) {
          const ex = await authApi.exchangeGoogleCode(code);
          const start = await loginStart(ex.data.user?.userId);
          await signIn(ex.data.token, ex.data.user, true, {
            refreshToken: ex.data.refreshToken,
            sessionExpiresAt: ex.data.sessionExpiresAt,
          });
          resetTo(router, start);
          return;
        }

        // Older backend (token in the redirect, no refresh token): unchanged.
        if (!token || !userRaw) {
          alert(t("signInFailedTitle"), t("googleNoDataBody"));
          return;
        }

        let googleUser: any;
        try {
          googleUser = JSON.parse(userRaw);
        } catch {
          googleUser = JSON.parse(decodeURIComponent(userRaw));
        }

        const start = await loginStart(googleUser._id);
        await signIn(token, {
          userId: googleUser._id,
          name: googleUser.name,
          email: googleUser.email,
          profilePicture: googleUser.profilePicture || "",
        });
        resetTo(router, start);
      } else if (result.type === "cancel" || result.type === "dismiss") {
        // User closed the browser — no error needed, just do nothing.
      }
    } catch (err: any) {
      alert(
        t("googleSignInFailedTitle"),
        err?.message || t("somethingWentWrongTryAgain"),
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const switchMode = (next: "login" | "signup") => {
    if (next === mode) return;
    setMode(next);
    setName("");
    setEmail("");
    setPassword("");
    setErrors({});
  };

  const align = isRTL ? "right" : "left";

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <LinearGradient
        pointerEvents="none"
        colors={[d.glow, d.canvas]}
        start={{ x: 1, y: 0 }}
        end={{ x: 0.3, y: 0.6 }}
        style={{ position: "absolute", top: 0, left: 0, right: 0, height: 360 }}
      />
      <KeyboardFormView
        style={{ flex: 1, backgroundColor: "transparent" }}
        contentContainerStyle={{
          paddingHorizontal: 24,
          paddingTop: insets.top + 56,
          paddingBottom: 100,
        }}
      >
        <GradientBox
          size={64}
          radius={20}
          depth={2}
          colors={["#D3F3EC", "#F1FAF7"]}
          style={[
            { marginBottom: 22 },
            isRTL ? { alignSelf: "flex-end" } : null,
          ]}
        >
          <BrandMark size={44} />
        </GradientBox>
        <Text
          style={[
            styles.title,
            isRTL && { lineHeight: 52 },
            { color: d.ink, textAlign: align },
          ]}
        >
          {mode === "login" ? t("welcomeBack") : t("createYourAccount")}
        </Text>
        <Text style={[styles.subtitle, { color: d.text2, textAlign: align }]}>
          {mode === "login" ? t("signInToContinue") : t("joinInUnderMinute")}
        </Text>

        <SegmentedTabs
          value={mode}
          onChange={switchMode}
          options={[
            { key: "login", label: t("signInTab") },
            { key: "signup", label: t("createAccountTab") },
          ]}
        />

        <View style={{ height: 16 }} />

        {mode === "signup" && (
          <Field
            label={t("fullNameLabel")}
            icon="accountCircle"
            value={name}
            onChangeText={setName}
            placeholder="Enter your name "
            autoCapitalize="words"
          />
        )}
        <Field
          label={t("emailAddress")}
          icon="mail"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          placeholder="Enter your email"
          error={errors.email}
        />
        <Field
          label={t("password")}
          icon="lock"
          value={password}
          onChangeText={setPassword}
          secureToggle
          autoCapitalize="none"
          placeholder="••••••••"
          error={errors.password}
        />

        {mode === "login" && (
          <View
            style={[
              styles.optionsRow,
              { flexDirection: isRTL ? "row-reverse" : "row" },
            ]}
          >
            <Checkbox
              checked={keepSignedIn}
              onToggle={() => setKeepSignedIn((v) => !v)}
              label={t("keepMeSignedIn")}
            />
            <Pressable
              onPress={() => router.push("/forgot-password")}
              hitSlop={8}
            >
              <Text
                style={{ color: d.teal, ...textStyle("label", "semibold") }}
              >
                {t("forgotPasswordLink")}
              </Text>
            </Pressable>
          </View>
        )}

        <View style={{ marginTop: mode === "login" ? 14 : 2 }}>
          <AppButton
            label={mode === "login" ? t("signInTab") : t("createAccountTab")}
            onPress={submit}
            isLoading={loading}
            loadingLabel={
              mode === "login" ? t("loggingIn") : t("creatingAccountLoading")
            }
            disabled={googleLoading}
            variant="primary"
          />
        </View>

        <View style={styles.divider}>
          <View style={[styles.line, { backgroundColor: d.borderSoft }]} />
          <Text style={[styles.orText, { color: d.muted }]}>
            {t("orDivider")}
          </Text>
          <View style={[styles.line, { backgroundColor: d.borderSoft }]} />
        </View>

        <AppButton
          label={t("continueWithGoogle")}
          adornment={<GoogleG />}
          variant="outline"
          onPress={handleGoogleSignIn}
          isLoading={googleLoading}
          loadingLabel={t("pleaseWait")}
          disabled={loading}
        />
        <View style={{ height: 10 }} />
        <AppButton
          label={t("continueWithPhoneNumber")}
          icon="phone"
          variant="outline"
          onPress={() => router.push("/phone-login")}
          disabled={loading || googleLoading}
        />
      </KeyboardFormView>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { ...textStyle("h1"), fontSize: 32, lineHeight: 40 },
  logoTile: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    marginBottom: 22,
  },
  subtitle: {
    ...textStyle("bodyLarge", "regular"),
    marginTop: 6,
    marginBottom: 18,
  },
  segment: {
    height: 56,
    borderRadius: BUTTON_RADIUS,
    padding: 5,
    borderWidth: 1,
  },
  segmentItem: {
    flex: 1,
    borderRadius: BUTTON_RADIUS,
    alignItems: "center",

    justifyContent: "center",
    overflow: "hidden",
  },
  fieldLabel: { ...textStyle("label", "semibold"), marginBottom: 6 },
  fieldWrap: {
    height: 56,
    borderWidth: 1,
    borderRadius: 14,
    alignItems: "center",
    paddingHorizontal: 14,
  },
  fieldInput: {
    flex: 1,
    height: "100%",
    ...inputStyle("bodyLarge", "regular"),
    marginHorizontal: 10,
    paddingVertical: 0,
  },
  errorRow: { alignItems: "center", marginTop: 6 },
  errorText: { flex: 1, ...textStyle("bodySmall"), marginHorizontal: 6 },
  optionsRow: {
    alignItems: "center",
    justifyContent: "space-between",
    height: 20,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  divider: {
    flexDirection: "row",
    alignItems: "center",
    height: 16,
    marginTop: 16,
    marginBottom: 14,
  },
  line: { flex: 1, height: 1 },
  orText: { ...textStyle("bodySmall", "medium", "mono"), marginHorizontal: 12 },
});
