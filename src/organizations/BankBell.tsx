// The bell in the header, with a dot while there are unread notifications.
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useLanguage } from "../context/LanguageContext";
import { useUnreadCount } from "../context/NotificationsContext";
import { LineIcon, useBankLook } from "./BankKit";

export default function BankBell() {
  const { c } = useBankLook();
  const { t } = useLanguage();
  const router = useRouter();
  const unread = useUnreadCount();
  return (
    <Pressable onPress={() => router.push("/(tabs)/alerts")} accessibilityRole="button" accessibilityLabel={unread ? `${t("notificationsTitle")}, ${unread}` : t("notificationsTitle")} style={({ pressed }) => [styles.bell, { opacity: pressed ? 0.6 : 1 }]}>
      <LineIcon name="bell" color={c.ink} />
      {unread > 0 && <View style={[styles.dot, { backgroundColor: c.maroon, borderColor: c.page }]} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bell: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  dot: { position: "absolute", top: 9, right: 10, width: 11, height: 11, borderRadius: 6, borderWidth: 2 },
});
