import React, { useEffect, useRef, useState } from "react";
import { View, Text, TextInput, Pressable } from "react-native";
import { BottomInset } from "../src/components/StickyFooter";
import KeyboardScroll from "../src/components/KeyboardScroll";
import KeyboardSafeView from "../src/components/KeyboardSafeView";
import { useLocalSearchParams, useRouter } from "expo-router";
import { authApi } from "../src/api/auth";
import { apiError } from "../src/api/client";
import { useAuth } from "../src/context/AuthContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";
import { useDesign } from "../src/theme/redesign";
import { AuthHeader, AuthTitle, AuthSubtitle, Mono, OtpBoxes, Banner, PrimaryButton } from "../src/components/AuthKit";
import { textStyle } from "../src/theme/typography";
import Icon from "../src/components/Icon";
import { resetTo } from "../src/navigation/stackReset";
import { loginStart } from "../src/navigation/workspaceStore";

const LENGTH = 6; // backend generates a 6-digit OTP (controllers/authController/signUp.js) — this must match

// Layout measured from the redesign PDF, screen 07 "Email OTP · verified state".
// While typing: boxes + resend row + "Verify and continue". On success the
// screen switches to the design's verified state (green boxes, success banner,
// spinner button) for a moment, then continues to role selection.
export default function Otp() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const { signIn } = useAuth();
  const { email } = useLocalSearchParams<{ email: string }>();

  const [digits, setDigits] = useState<string[]>(Array(LENGTH).fill(""));
  const [countdown, setCountdown] = useState(48);
  const [loading, setLoading] = useState(false);
  const [verified, setVerified] = useState(false);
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

  const verify = async () => {
    const otp = digits.join("");
    if (otp.length < LENGTH) return alert(t("enterFullCode"));
    setLoading(true);
    try {
      const res = await authApi.verifyOtp(email, otp);
      if (res.data.success) {
        setVerified(true);
        const start = await loginStart(res.data.user?.userId);
        await signIn(res.data.token, res.data.user, true, {
          refreshToken: res.data.refreshToken,
          sessionExpiresAt: res.data.sessionExpiresAt,
        });
        setTimeout(() => resetTo(router, start), 900);
        return;
      }
      setLoading(false);
    } catch (err: any) {
      setLoading(false);
      alert(t("verificationFailed"), apiError(err).message);
    }
  };

  const resend = async () => {
    try {
      await authApi.resendOtp(email);
      setCountdown(48);
      alert(t("sentTitle"), t("newCodeSentToEmail"));
    } catch (err: any) {
      alert(t("errorTitle"), apiError(err).message);
    }
  };

  const rowDir = isRTL ? "row-reverse" : "row";

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <AuthHeader title={t("confirmYourEmail")} onBack={() => router.back()} />
      <KeyboardSafeView>
        <KeyboardScroll contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 21, paddingBottom: 32 }}>
          <AuthTitle title={t("enterCodeWeEmailed")}>
            <AuthSubtitle>
              {t("sentToLabel")} <Mono>{email ?? ""}</Mono>
            </AuthSubtitle>
          </AuthTitle>

          <View style={{ marginTop: 27 }}>
            <OtpBoxes
              digits={digits}
              onChangeDigit={onChange}
              inputs={inputs}
              variant={verified ? "verified" : "default"}
              autoFocus
            />
          </View>

          {verified ? (
            <>
              <View style={{ marginTop: 23 }}>
                <Banner kind="ok" icon="checkCircle" text={t("emailVerifiedBanner")} />
              </View>
              <View style={{ marginTop: 22 }}>
                <PrimaryButton label="" loading spinnerLabel={t("signingYouIn")} />
              </View>
            </>
          ) : (
            <>
              <View
                style={{
                  marginTop: 22,
                  height: 18,
                  flexDirection: rowDir,
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <Text style={{ ...textStyle("label", "regular"), color: d.muted }}>{t("didntGetIt")}</Text>
                {countdown > 0 ? (
                  <View style={{ flexDirection: rowDir, alignItems: "center" }}>
                    <Icon symbol="timer" size="small" tone="secondary" />
                    <Text style={{ ...textStyle("label", "medium", "mono"), color: d.muted, marginHorizontal: 5 }}>
                      {t("resendInTemplate").replace("{ss}", String(countdown).padStart(2, "0"))}
                    </Text>
                  </View>
                ) : (
                  <Text onPress={resend} style={{ ...textStyle("label", "semibold"), color: d.teal }}>
                    {t("resendCode")}
                  </Text>
                )}
              </View>
              <View style={{ marginTop: 24 }}>
                <PrimaryButton label={t("verifyAndContinue")} onPress={verify} loading={loading} />
              </View>
            </>
          )}

          <View
            style={{
              marginTop: 20,
              flexDirection: rowDir,
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Text style={{ ...textStyle("label", "regular"), color: d.muted }}>{t("wrongAddress")}</Text>
            <Pressable onPress={() => router.back()} hitSlop={10} disabled={verified}>
              <Text style={{ ...textStyle("label", "semibold"), color: d.teal }}>{t("changeEmail")}</Text>
            </Pressable>
          </View>
          <BottomInset />
        </KeyboardScroll>
      </KeyboardSafeView>
    </View>
  );
}
