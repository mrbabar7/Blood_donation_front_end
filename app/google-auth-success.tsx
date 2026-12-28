import React, { useEffect } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import AppText from "../src/components/AppText";
import BrandMark from "../src/components/BrandMark";
import { googleSignInRunning } from "../src/auth/googleSignIn";
import { useLanguage } from "../src/context/LanguageContext";
import { goToLogin } from "../src/navigation/stackReset";
import { useDesign } from "../src/theme/redesign";

const GIVE_UP_MS = 20000;

/**
 * Where Google sends the phone back to. The sign-in page finishes the sign-in and closes every
 * page, this one included. If it isn't waiting (Android closed the app meanwhile, or the
 * person said no), or it takes too long, this goes back to it.
 */
export default function GoogleAuthSuccess() {
  const router = useRouter();
  const d = useDesign();
  const { t } = useLanguage();
  useEffect(() => {
    const leave = () => (router.canGoBack() ? router.back() : goToLogin(router));
    let checks = 0;
    let idle = 0;
    const timer = setInterval(() => {
      checks++;
      // Seen twice, because a sign-in that has just finished is still opening Home
      idle = googleSignInRunning() ? 0 : idle + 1;
      if (checks * 1000 >= GIVE_UP_MS || idle >= 2) {
        clearInterval(timer);
        leave();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [router]);

  return (
    <View style={[styles.page, { backgroundColor: d.canvas }]}>
      <BrandMark size={72} />
      <ActivityIndicator size="large" color={d.teal} />
      <AppText variant="h3" weight="semibold" accessibilityLiveRegion="polite" style={{ color: d.ink, textAlign: "center" }}>{t("authFinishingTitle")}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({ page: { flex: 1, alignItems: "center", justifyContent: "center", gap: 20, padding: 24 } });
