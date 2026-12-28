import React, { useCallback, useEffect, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import IncomingCalls from "../../modules/incoming-calls";
import { alertsNeedLook } from "../calls/alerts";
import { useCallText } from "../i18n/callTranslations";
import { getPermissionStatus, onAppForeground } from "../services/permissionService";
import { useDesign } from "../theme/redesign";
import AppText from "./AppText";
import Icon from "./Icon";

const SEEN_KEY = "call_alerts_hint_seen";

/** Above the calls, until it is closed or followed once: this phone may not ring while the app is closed. */
export default function CallAlertsHint() {
  const d = useDesign();
  const router = useRouter();
  const { t, isRTL } = useCallText();
  const [shown, setShown] = useState(false);

  const check = useCallback(async () => {
    if (Platform.OS === "web") return;
    const [seen, notifications] = await Promise.all([AsyncStorage.getItem(SEEN_KEY).catch(() => "1"), getPermissionStatus("notifications")]);
    setShown(!seen && alertsNeedLook(notifications === "granted", IncomingCalls.status()));
  }, []);
  useEffect(() => {
    void check();
    return onAppForeground(check);
  }, [check]);

  const done = () => {
    setShown(false);
    AsyncStorage.setItem(SEEN_KEY, "1").catch(() => {});
  };
  if (!shown) return null;
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  return (
    <View testID="call-alerts-hint" style={{ flexDirection: row, gap: 12, padding: 14, marginBottom: 8, borderRadius: 18, borderWidth: 1, backgroundColor: d.warnBg, borderColor: d.warnBorder }}>
      <Icon name="notifications-outline" size={22} color={d.warnIcon} />
      <View style={{ flex: 1 }}>
        <AppText variant="button" style={{ color: d.warnText, textAlign: align }}>{t("alertsTitle")}</AppText>
        <AppText variant="label" weight="regular" style={{ color: d.warnText, textAlign: align, marginTop: 2 }}>{t("alertsBody")}</AppText>
        <Pressable onPress={() => { done(); router.push("/call-alerts-setup" as any); }} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center", alignSelf: isRTL ? "flex-end" : "flex-start" }}>
          <AppText variant="button" style={{ color: d.teal }}>{t("alertsOpen")}</AppText>
        </Pressable>
      </View>
      <Pressable onPress={done} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("close")}>
        <Icon name="close" size={20} color={d.warnText} />
      </Pressable>
    </View>
  );
}
