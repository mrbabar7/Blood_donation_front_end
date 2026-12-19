import React from "react";
import { View, Text, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { useRole, UserRole } from "../context/RoleContext";
import { useLanguage } from "../context/LanguageContext";
import { useAlert } from "../context/AlertContext";
import { useDesign } from "../theme/redesign";
import { textStyle } from "../theme/typography";
import ScreenLoader from "./ScreenLoader";
import Icon from "./Icon";
import AppButton from "./AppButton";

// Mode guard for screens that only make sense in one active mode (today: the
// donor-only screens — Digital Donor Card and Edit Donor Profile).
//
// Reads the app's existing active-mode state (RoleContext's `role`) — no new
// flag. If the screen is reached while the other mode is active (deep link,
// notification link, programmatic router.push, a stale back-stack entry), the
// real screen is NOT rendered. Instead a clear prompt offers the app's existing
// mode switch (RoleContext.setRole, the same call the Profile switcher makes),
// or a way back. Because it follows `role` reactively, switching mode while on
// the screen also swaps between the prompt and the screen immediately.
//
// Active mode and donor *registration* are separate: this guard only checks the
// mode. Whether the person is registered as a donor is still handled by the
// guarded screen itself (e.g. Edit Profile's "become a donor" state).
export default function RequireMode({
  mode,
  children,
}: {
  mode: Exclude<UserRole, null>;
  children: React.ReactNode;
}) {
  const { role, loadingRole, setRole } = useRole();
  const { t, isRTL } = useLanguage();
  const d = useDesign();
  const router = useRouter();
  const alert = useAlert();
  const [switching, setSwitching] = React.useState(false);

  // Stored mode is still being read — never flash the protected UI or the prompt.
  if (loadingRole) return <ScreenLoader />;
  if (role === mode) return <>{children}</>;

  const switchMode = async () => {
    if (switching) return;
    setSwitching(true);
    try {
      await setRole(mode);
    } catch (err: any) {
      alert(t("errorTitle"), err?.message || t("somethingWentWrongTryAgain"));
    } finally {
      setSwitching(false);
    }
  };

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/profile");
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt, alignItems: "center", justifyContent: "center", padding: 24 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: d.tealTint, alignItems: "center", justifyContent: "center", marginBottom: 18 }}>
        <Icon symbol="volunteerActivism" size="large" color={d.teal} />
      </View>
      <Text style={{ ...textStyle("h3"), color: d.ink, textAlign: "center" }}>{t("donorModeRequiredTitle")}</Text>
      <Text style={{ ...textStyle("body"), color: d.text2, textAlign: "center", marginTop: 8, marginBottom: 24 }}>
        {t("donorModeRequiredBody")}
      </Text>
      <AppButton
        label={t("switchToDonorModeCta")}
        onPress={switchMode}
        isLoading={switching}
        loadingLabel={t("pleaseWait")}
        height={50}
        style={{ alignSelf: "stretch" }}
      />
      <Pressable onPress={leave} accessibilityRole="button" hitSlop={10} style={{ marginTop: 16, padding: 8 }}>
        <Text style={{ ...textStyle("body", "semibold"), color: d.text2 }}>{t("goBackLabel")}</Text>
      </Pressable>
    </View>
  );
}
