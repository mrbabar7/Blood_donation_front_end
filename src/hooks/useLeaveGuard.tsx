import React, { useCallback, useEffect } from "react";
import { BackHandler } from "react-native";
import { Stack } from "expo-router";
import { useAlert } from "../context/AlertContext";
import { useLanguage } from "../context/LanguageContext";

/**
 * Going back from a form. With unsaved changes it asks first, for the arrow and the Android
 * button alike; the iOS swipe is off meanwhile, because it can't ask. Render `gesture` in the
 * screen, and give the arrow `back`.
 */
export function useLeaveGuard({ active = true, dirty, busy, leave }: { active?: boolean; dirty: boolean; busy: boolean; leave: () => void }) {
  const { t } = useLanguage();
  const alert = useAlert();
  const back = useCallback(() => {
    if (busy) return;
    if (!dirty) return leave();
    alert(t("leaveTitle"), t("leaveBody"), [
      { text: t("leaveStay"), style: "cancel" },
      { text: t("leaveGo"), style: "destructive", onPress: leave },
    ]);
  }, [alert, busy, dirty, leave, t]);
  useEffect(() => {
    if (!active) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, [active, back]);
  return { back, gesture: <Stack.Screen options={{ gestureEnabled: !active || !(dirty || busy) }} /> };
}
