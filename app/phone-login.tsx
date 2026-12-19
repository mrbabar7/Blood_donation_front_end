// import React, { useEffect, useRef, useState } from "react";
// import {
//   View,
//   Text,
//   TextInput,
//   ScrollView,
//   KeyboardAvoidingView,
//   Platform,
// } from "react-native";
// import { useRouter } from "expo-router";
// import { authApi } from "../src/api/auth";
// import { apiError } from "../src/api/client";
// import { useAuth } from "../src/context/AuthContext";
// import { useLanguage } from "../src/context/LanguageContext";
// import { useAlert } from "../src/context/AlertContext";
// import { useDesign } from "../src/theme/redesign";
// import {
//   AuthHeader,
//   StepBar,
//   AuthTitle,
//   AuthSubtitle,
//   Mono,
//   OtpBoxes,
//   Banner,
//   PrimaryButton,
//   AuthField,
//   LinkText,
// } from "../src/components/AuthKit";
// import { textStyle } from "../src/theme/typography";
// import Icon from "../src/components/Icon";

// const CODE_LENGTH = 6;

// export default function PhoneLogin() {
//   const d = useDesign();
//   const { t, isRTL } = useLanguage();
//   const alert = useAlert();
//   const router = useRouter();
//   const { signIn } = useAuth();

//   const [step, setStep] = useState<"phone" | "code">("phone");
//   const [phone, setPhone] = useState("+92");
//   const [name, setName] = useState("");
//   const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(""));
//   const [sending, setSending] = useState(false);
//   const [verifying, setVerifying] = useState(false);
//   const [countdown, setCountdown] = useState(0);
//   const [smsDown, setSmsDown] = useState<string | null>(null);
//   const inputs = useRef<Array<TextInput | null>>([]);

//   useEffect(() => {
//     if (countdown <= 0) return;
//     const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
//     return () => clearTimeout(timer);
//   }, [countdown]);

//   const requestOtp = async () => {
//     setSending(true);
//     setSmsDown(null);
//     try {
//       await authApi.requestPhoneOtp(phone);
//       setStep("code");
//       setCountdown(48);
//     } catch (err: any) {
//       const status = err?.response?.status;
//       // Provider/network failures get the design's "SMS delivery is
//       // unavailable" banner; validation errors keep the server's message.
//       if (!status || status >= 500) setSmsDown(t("smsUnavailable"));
//       else alert(t("couldntSendCode"), apiError(err).message);
//     } finally {
//       setSending(false);
//     }
//   };

//   const onDigitChange = (val: string, idx: number) => {
//     const next = [...digits];
//     next[idx] = val.replace(/[^0-9]/g, "").slice(-1);
//     setDigits(next);
//     if (val && idx < CODE_LENGTH - 1) inputs.current[idx + 1]?.focus();
//   };

//   const verify = async () => {
//     const code = digits.join("");
//     if (code.length < CODE_LENGTH) return alert(t("enterFullCode"));
//     setVerifying(true);
//     try {
//       const res = await authApi.verifyPhoneOtp(phone, code, name || undefined);
//       if (res.data.success) {
//         await signIn(res.data.token, res.data.user, true, {
//           refreshToken: res.data.refreshToken,
//           sessionExpiresAt: res.data.sessionExpiresAt,
//         });
//         router.replace("/role-select");
//       }
//     } catch (err: any) {
//       alert(t("verificationFailed"), apiError(err).message);
//     } finally {
//       setVerifying(false);
//     }
//   };

//   const goBack = () => (step === "code" ? setStep("phone") : router.back());
//   const align = isRTL ? "right" : "left";

//   return (
//     <View style={{ flex: 1, backgroundColor: d.canvas }}>
//       <AuthHeader
//         title={step === "code" ? t("verifyYourNumber") : ""}
//         onBack={goBack}
//       />
//       <KeyboardAvoidingView
//         style={{ flex: 1 }}
//         behavior={Platform.OS === "ios" ? "padding" : undefined}
//       >
//         <ScrollView
//           keyboardShouldPersistTaps="handled"
//           contentContainerStyle={{
//             paddingHorizontal: 24,
//             paddingTop: 27,
//             paddingBottom: 32,
//           }}
//         >
//           <StepBar step={step === "code" ? 2 : 1} />

//           {step === "phone" ? (
//             <>
//               <View style={{ marginTop: 22 }}>
//                 <AuthTitle title={t("signInWithPhone")}>
//                   <AuthSubtitle>
//                     {t("willTextCodeTemplate").replace(
//                       "{n}",
//                       String(CODE_LENGTH),
//                     )}
//                   </AuthSubtitle>
//                 </AuthTitle>
//               </View>
//               <View style={{ marginTop: 22 }}>
//                 <AuthField
//                   label={t("phoneNumberLabel")}
//                   icon="phone"
//                   value={phone}
//                   onChangeText={setPhone}
//                   keyboardType="phone-pad"
//                   placeholder="+92 300 1234567"
//                 />
//               </View>
//               <View style={{ marginTop: 12 }}>
//                 <AuthField
//                   label={t("yourNameFirstTime")}
//                   icon="accountCircle"
//                   value={name}
//                   onChangeText={setName}
//                   placeholder="Ayesha Siddiqui"
//                   autoCapitalize="words"
//                 />
//               </View>
//               <View style={{ marginTop: 22 }}>
//                 <PrimaryButton
//                   label={t("sendCode")}
//                   onPress={requestOtp}
//                   loading={sending}
//                 />
//               </View>
//               {smsDown && (
//                 <View style={{ marginTop: 22 }}>
//                   <Banner kind="warn" icon="warning" text={smsDown} />
//                 </View>
//               )}
//             </>
//           ) : (
//             <>
//               <View style={{ marginTop: 22 }}>
//                 <AuthTitle
//                   title={t("otpPhoneTitle").replace("{n}", String(CODE_LENGTH))}
//                 >
//                   <AuthSubtitle>
//                     {t("otpSentBySms")} <Mono>{phone}</Mono>
//                   </AuthSubtitle>
//                 </AuthTitle>
//               </View>

//               <View style={{ marginTop: 27 }}>
//                 <OtpBoxes
//                   digits={digits}
//                   onChangeDigit={onDigitChange}
//                   inputs={inputs}
//                   autoFocus
//                 />
//               </View>

//               <View
//                 style={{
//                   marginTop: 22,
//                   height: 18,
//                   flexDirection: isRTL ? "row-reverse" : "row",
//                   alignItems: "center",
//                   justifyContent: "space-between",
//                 }}
//               >
//                 <Text
//                   style={{ ...textStyle("label", "regular"), color: d.muted }}
//                 >
//                   {t("didntGetIt")}
//                 </Text>
//                 {countdown > 0 ? (
//                   <View
//                     style={{
//                       flexDirection: isRTL ? "row-reverse" : "row",
//                       alignItems: "center",
//                     }}
//                   >
//                     <Icon symbol="timer" size="small" tone="secondary" />
//                     <Text
//                       style={{
//                         ...textStyle("label", "medium", "mono"),
//                         color: d.muted,
//                         marginHorizontal: 5,
//                       }}
//                     >
//                       {t("resendInTemplate").replace(
//                         "{ss}",
//                         String(countdown).padStart(2, "0"),
//                       )}
//                     </Text>
//                   </View>
//                 ) : (
//                   <Text
//                     onPress={sending ? undefined : requestOtp}
//                     style={{ ...textStyle("label", "semibold"), color: d.teal }}
//                   >
//                     {t("resendCode")}
//                   </Text>
//                 )}
//               </View>

//               <View style={{ marginTop: 24 }}>
//                 <PrimaryButton
//                   label={t("verifyAndContinue")}
//                   onPress={verify}
//                   loading={verifying}
//                 />
//               </View>

//               {smsDown && (
//                 <View style={{ marginTop: 22 }}>
//                   <Banner kind="warn" icon="warning" text={smsDown} />
//                 </View>
//               )}

//               <View style={{ marginTop: 18, alignItems: "center" }}>
//                 <LinkText
//                   label={t("wrongNumberGoBack")}
//                   onPress={() => setStep("phone")}
//                 />
//               </View>
//             </>
//           )}
//         </ScrollView>
//       </KeyboardAvoidingView>
//     </View>
//   );
// }

import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { authApi } from "../src/api/auth";
import { apiError } from "../src/api/client";
import { useAuth } from "../src/context/AuthContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";
import { useDesign } from "../src/theme/redesign";
import {
  AuthHeader,
  StepBar,
  AuthTitle,
  AuthSubtitle,
  Mono,
  OtpBoxes,
  Banner,
  PrimaryButton,
  AuthField,
  LinkText,
} from "../src/components/AuthKit";
import { textStyle } from "../src/theme/typography";
import Icon from "../src/components/Icon";

const CODE_LENGTH = 6;

type RequestError = {
  message: string;
  showAsBanner: boolean;
};

/**
 * Prefer a meaningful message returned by the backend.
 * Only use the generic SMS-unavailable translation when there
 * is no HTTP response, such as a network/connection failure.
 */
function getRequestError(error: any, unavailableMessage: string): RequestError {
  const status = error?.response?.status;
  const serverMessage =
    typeof error?.response?.data?.message === "string"
      ? error.response.data.message.trim()
      : "";

  if (!status) {
    return {
      message: unavailableMessage,
      showAsBanner: true,
    };
  }

  if (serverMessage) {
    return {
      message: serverMessage,
      showAsBanner: status >= 500 || status === 429 || status === 501,
    };
  }

  if (status === 429) {
    return {
      message: "Too many attempts. Please wait a moment and try again.",
      showAsBanner: true,
    };
  }

  if (status === 501) {
    return {
      message: "Phone authentication is not configured on the server yet.",
      showAsBanner: true,
    };
  }

  if (status >= 500) {
    return {
      message: unavailableMessage,
      showAsBanner: true,
    };
  }

  return {
    message: apiError(error).message,
    showAsBanner: false,
  };
}

export default function PhoneLogin() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const { signIn } = useAuth();

  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("+92");
  const [name, setName] = useState("");
  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(""));
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [smsDown, setSmsDown] = useState<string | null>(null);

  const inputs = useRef<Array<TextInput | null>>([]);
  const scrollRef = useRef<ScrollView | null>(null);

  useEffect(() => {
    if (countdown <= 0) return;

    const timer = setTimeout(() => {
      setCountdown((current) => current - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [countdown]);

  const requestOtp = async () => {
    if (sending) return;

    setSending(true);
    setSmsDown(null);

    try {
      await authApi.requestPhoneOtp(phone.trim());

      setDigits(Array(CODE_LENGTH).fill(""));
      setStep("code");
      setCountdown(48);

      // Keep the OTP form visible after changing steps.
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ y: 0, animated: true });
      });
    } catch (error: any) {
      const result = getRequestError(error, t("smsUnavailable"));

      if (result.showAsBanner) {
        setSmsDown(result.message);
      } else {
        alert(t("couldntSendCode"), result.message);
      }
    } finally {
      setSending(false);
    }
  };

  const onDigitChange = (value: string, index: number) => {
    const cleaned = value.replace(/[^0-9]/g, "");

    // Support pasting an entire OTP into the currently focused box.
    if (cleaned.length > 1) {
      const pastedDigits = cleaned.slice(0, CODE_LENGTH).split("");

      const next = Array(CODE_LENGTH).fill("");
      pastedDigits.forEach((digit, i) => {
        next[i] = digit;
      });

      setDigits(next);

      const nextFocus = Math.min(pastedDigits.length, CODE_LENGTH - 1);
      inputs.current[nextFocus]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = cleaned.slice(-1);
    setDigits(next);

    if (cleaned && index < CODE_LENGTH - 1) {
      inputs.current[index + 1]?.focus();
    }
  };

  const verify = async () => {
    if (verifying) return;

    const code = digits.join("");

    if (code.length !== CODE_LENGTH) {
      alert(t("enterFullCode"));
      return;
    }

    setVerifying(true);
    setSmsDown(null);

    try {
      const response = await authApi.verifyPhoneOtp(
        phone.trim(),
        code,
        name.trim() || undefined,
      );

      if (!response.data?.success) {
        alert(
          t("verificationFailed"),
          response.data?.message || t("couldntVerifyCode"),
        );
        return;
      }

      await signIn(response.data.token, response.data.user, true, {
        refreshToken: response.data.refreshToken,
        sessionExpiresAt: response.data.sessionExpiresAt,
      });

      router.replace("/role-select");
    } catch (error: any) {
      const serverMessage =
        typeof error?.response?.data?.message === "string"
          ? error.response.data.message.trim()
          : "";

      const status = error?.response?.status;

      if (!status) {
        setSmsDown(t("smsUnavailable"));
      } else {
        alert(
          t("verificationFailed"),
          serverMessage || apiError(error).message,
        );
      }
    } finally {
      setVerifying(false);
    }
  };

  const goBack = () => {
    setSmsDown(null);

    if (step === "code") {
      setStep("phone");
      setDigits(Array(CODE_LENGTH).fill(""));
      setCountdown(0);
      return;
    }

    router.back();
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <AuthHeader
        title={step === "code" ? t("verifyYourNumber") : ""}
        onBack={goBack}
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: 24,
            paddingTop: 27,
            paddingBottom: 48,
          }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={
            Platform.OS === "ios" ? "interactive" : "on-drag"
          }
          automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
          showsVerticalScrollIndicator={false}
        >
          <StepBar step={step === "code" ? 2 : 1} />

          {step === "phone" ? (
            <>
              <View style={{ marginTop: 22 }}>
                <AuthTitle title={t("signInWithPhone")}>
                  <AuthSubtitle>
                    {t("willTextCodeTemplate").replace(
                      "{n}",
                      String(CODE_LENGTH),
                    )}
                  </AuthSubtitle>
                </AuthTitle>
              </View>

              <View style={{ marginTop: 22 }}>
                <AuthField
                  label={t("phoneNumberLabel")}
                  icon="phone"
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                  placeholder="+92 300 1234567"
                />
              </View>

              <View style={{ marginTop: 12 }}>
                <AuthField
                  label={t("yourNameFirstTime")}
                  icon="accountCircle"
                  value={name}
                  onChangeText={setName}
                  placeholder="Ayesha Siddiqui"
                  autoCapitalize="words"
                />
              </View>

              <View style={{ marginTop: 22 }}>
                <PrimaryButton
                  label={t("sendCode")}
                  onPress={requestOtp}
                  loading={sending}
                />
              </View>

              {smsDown && (
                <View style={{ marginTop: 22 }}>
                  <Banner kind="warn" icon="warning" text={smsDown} />
                </View>
              )}
            </>
          ) : (
            <>
              <View style={{ marginTop: 22 }}>
                <AuthTitle
                  title={t("otpPhoneTitle").replace("{n}", String(CODE_LENGTH))}
                >
                  <AuthSubtitle>
                    {t("otpSentBySms")} <Mono>{phone}</Mono>
                  </AuthSubtitle>
                </AuthTitle>
              </View>

              <View style={{ marginTop: 27 }}>
                <OtpBoxes
                  digits={digits}
                  onChangeDigit={onDigitChange}
                  inputs={inputs}
                  autoFocus
                />
              </View>

              <View
                style={{
                  marginTop: 22,
                  minHeight: 24,
                  flexDirection: isRTL ? "row-reverse" : "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <Text
                  style={{
                    ...textStyle("label", "regular"),
                    color: d.muted,
                  }}
                >
                  {t("didntGetIt")}
                </Text>

                {countdown > 0 ? (
                  <View
                    style={{
                      flexDirection: isRTL ? "row-reverse" : "row",
                      alignItems: "center",
                    }}
                  >
                    <Icon symbol="timer" size="small" tone="secondary" />
                    <Text
                      style={{
                        ...textStyle("label", "medium", "mono"),
                        color: d.muted,
                        marginHorizontal: 5,
                      }}
                    >
                      {t("resendInTemplate").replace(
                        "{ss}",
                        String(countdown).padStart(2, "0"),
                      )}
                    </Text>
                  </View>
                ) : (
                  <Text
                    onPress={sending ? undefined : requestOtp}
                    style={{
                      ...textStyle("label", "semibold"),
                      color: d.teal,
                    }}
                  >
                    {t("resendCode")}
                  </Text>
                )}
              </View>

              <View style={{ marginTop: 24 }}>
                <PrimaryButton
                  label={t("verifyAndContinue")}
                  onPress={verify}
                  loading={verifying}
                />
              </View>

              {smsDown && (
                <View style={{ marginTop: 22 }}>
                  <Banner kind="warn" icon="warning" text={smsDown} />
                </View>
              )}

              <View style={{ marginTop: 18, alignItems: "center" }}>
                <LinkText
                  label={t("wrongNumberGoBack")}
                  onPress={() => {
                    setStep("phone");
                    setDigits(Array(CODE_LENGTH).fill(""));
                    setCountdown(0);
                    setSmsDown(null);
                  }}
                />
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
