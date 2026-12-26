import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, StyleSheet, Platform } from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "../src/context/AuthContext";
import { useRole } from "../src/context/RoleContext";
import { useLanguage } from "../src/context/LanguageContext";
import AnimatedSplash from "../src/components/AnimatedSplash";
import { CALL_SETUP_KEY } from "../src/components/CallAlertsChecklist";
import { getHasAskedPermissions } from "../src/services/permissionService";
import {
  getCallNotifee,
  peekPendingCallAction,
  handleCallNotifeeEvent,
} from "../src/services/callPush";
import { handleChatNotificationTap } from "../src/services/chatPush";
import {
  parseCallSignal,
  ACTION_ACCEPT,
  ACTION_DECLINE,
} from "../src/services/callNotificationLogic";
import { hideNativeSplash } from "../src/services/splashService";
import { isServicesMode } from "../src/organizations/appMode";

const ONBOARDED_KEY = "blood_donation_onboarded";

async function launchedByCall(): Promise<boolean> {
  try {
    if (await peekPendingCallAction()) return true;
    const nfe = getCallNotifee();
    if (nfe?.getInitialNotification) {
      const initial = await nfe.getInitialNotification();
      if (handleChatNotificationTap(initial?.notification, "cold-start")) return false;
      const sig = parseCallSignal(initial?.notification?.data);
      if (sig?.kind === "INCOMING_CALL") {
        const id = String(initial?.pressAction?.id ?? "");
        if (id !== ACTION_DECLINE) {
          await handleCallNotifeeEvent({
            type: id === ACTION_ACCEPT ? 2 : 1,
            detail: {
              notification: initial.notification,
              pressAction: initial.pressAction,
            },
          });
        }
        return true;
      }
    }
  } catch {
    // A notification parsing failure must not prevent a normal app launch.
  }
  return false;
}

export default function Splash() {
  const router = useRouter();
  const { booting, token } = useAuth();
  const { role, loadingRole } = useRole();
  const { t } = useLanguage();
  const [animationDone, setAnimationDone] = useState(false);
  const [callCheckDone, setCallCheckDone] = useState(false);
  const handleAnimationComplete = useCallback(() => {
    setAnimationDone(true);
  }, []);
  const latest = useRef({ token, role });
  latest.current = { token, role };
  const navigatedRef = useRef(false);
  const fastRef = useRef(false);

  const navigateNext = useCallback(async () => {
    let onboarded: string | null = null;
    let asked = true;
    let callSetupDone: string | null = "1";
    try {
      onboarded = await AsyncStorage.getItem(ONBOARDED_KEY);
      asked = await getHasAskedPermissions();
      if (Platform.OS === "android")
        callSetupDone = await AsyncStorage.getItem(CALL_SETUP_KEY);
    } catch {
      onboarded = onboarded ?? null;
      asked = false;
      callSetupDone = null;
    }

    if (!onboarded) {
      router.replace("/onboarding");
      return;
    }
    if (
      !fastRef.current &&
      (!asked || (Platform.OS === "android" && !callSetupDone))
    ) {
      router.replace("/permissions");
      return;
    }

    const { token: currentToken, role: currentRole } = latest.current;
    if (!currentToken) router.replace("/guest-home");
    else if (await isServicesMode()) router.replace("/organization");
    else if (!currentRole) router.replace("/role-select");
    else router.replace("/(tabs)/home");
  }, [router]);

  useEffect(() => {
    let cancelled = false;

    // Call-launch detection may change the destination/permission handling,
    // but it must NEVER shorten or skip the visual splash animation.
    launchedByCall()
      .then((isCallLaunch) => {
        if (cancelled) return;
        if (isCallLaunch) fastRef.current = true;
        setCallCheckDone(true);
      })
      .catch(() => {
        if (!cancelled) setCallCheckDone(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (
      !animationDone ||
      !callCheckDone ||
      booting ||
      loadingRole ||
      navigatedRef.current
    )
      return;
    navigatedRef.current = true;
    navigateNext().catch(() => router.replace("/guest-home"));
  }, [
    animationDone,
    callCheckDone,
    booting,
    loadingRole,
    token,
    role,
    navigateNext,
    router,
  ]);

  return (
    <View style={styles.container} onLayout={hideNativeSplash}>
      <AnimatedSplash
        tagline={t("appTagline")}
        onComplete={handleAnimationComplete}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#E4F6F2" },
});
