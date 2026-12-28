import React, { useCallback, useEffect } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";
import IncomingCalls from "../../../modules/incoming-calls";
import AppText from "../../components/AppText";
import Icon from "../../components/Icon";
import { useLanguage } from "../../context/LanguageContext";
import { API_URL } from "../../config";
import { useCallText } from "../../i18n/callTranslations";
import { hideNativeSplash } from "../../services/splashService";
import { useDesign } from "../../theme/redesign";
import { enqueueNotificationTap } from "../../utils/notificationRouting";
import { calls, useCurrentCall } from "..";
import CallScreen from "./CallScreen";
import { useCallClock } from "./useCallClock";

/**
 * Mounted once around the app (app/_layout.tsx). Shows the current call over whatever is open, or, when the
 * person went back into the app during a call, a bar on top that leads back to it.
 */
export default function CallHost({ children }: { children: React.ReactNode }) {
  const d = useDesign();
  const { language } = useLanguage();
  const insets = useSafeAreaInsets();
  const call = useCurrentCall();
  const bar = !!call?.minimized;

  // The native screens and notifications follow the app's language and colours
  useEffect(() => {
    IncomingCalls.configure({ api: API_URL, urdu: language === "ur", dark: d.dark });
  }, [language, d.dark]);

  // The missed calls notification was tapped. The router waits until the app is ready for it.
  useEffect(() => {
    const open = (source: "push" | "cold-start") => {
      if (IncomingCalls.takeOpened() === "history") enqueueNotificationTap({ link: "/call-history", notificationId: `missed-calls-${Date.now()}` }, source);
    };
    open("cold-start");
    return IncomingCalls.listen((e) => { if (e.event === "opened") open("push"); });
  }, []);

  const minimize = useCallback(() => {
    // On a locked phone there is no app to go back to
    if (IncomingCalls.isLocked()) IncomingCalls.toBack();
    else calls.minimize(true);
  }, []);

  // A finished call that was in the bar has nothing more to say
  useEffect(() => {
    if (call?.phase === "ended" && call.minimized) calls.close();
  }, [call?.phase, call?.minimized]);

  return (
    <View style={{ flex: 1 }}>
      {bar && call ? <CallBar /> : null}
      <SafeAreaInsetsContext.Provider value={bar ? { ...insets, top: 0 } : insets}>
        <View style={{ flex: 1 }}>{children}</View>
      </SafeAreaInsetsContext.Provider>
      <Modal
        visible={!!call && !bar}
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onShow={hideNativeSplash}
        onRequestClose={() => (call?.phase === "ended" ? calls.close() : minimize())}
      >
        <StatusBar style={d.dark ? "light" : "dark"} />
        <SafeAreaInsetsContext.Provider value={insets}>
          {call ? <CallScreen call={call} onMinimize={minimize} /> : null}
        </SafeAreaInsetsContext.Provider>
      </Modal>
    </View>
  );
}

function CallBar() {
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useCallText();
  const call = useCurrentCall();
  const clock = useCallClock(call);
  if (!call) return null;
  const status = call.phase === "active" ? clock : call.phase === "ended" ? t("end_ended") : t(call.phase);
  return (
    <Pressable
      testID="call-bar"
      onPress={() => calls.minimize(false)}
      accessibilityRole="button"
      accessibilityLabel={`${t("returnToCall")}, ${call.peer.name}`}
      style={({ pressed }) => [styles.bar, { paddingTop: insets.top + 6, flexDirection: isRTL ? "row-reverse" : "row", opacity: pressed ? 0.85 : 1 }]}
    >
      <StatusBar style="light" />
      <Icon name="call" size={16} color="#FFFFFF" />
      <AppText variant="label" weight="semibold" numberOfLines={1} style={{ color: "#FFFFFF", flexShrink: 1 }}>
        {[t("returnToCall"), call.peer.name].filter(Boolean).join(" · ")}
      </AppText>
      <AppText variant="label" weight="semibold" style={{ color: "#FFFFFF", fontVariant: ["tabular-nums"] }}>{status}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: "#0A7A66", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 16, paddingBottom: 8, minHeight: 44 },
});
