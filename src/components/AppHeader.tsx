// The top of Home in every mode: menu, the name of the app, notifications and Profile.
import React, { useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { useUnreadCount } from "../context/NotificationsContext";
import { useDesign } from "../theme/redesign";
import { F } from "../theme/fonts";
import AppText from "./AppText";
import BrandMark from "./BrandMark";
import LineIcon from "./LineIcon";
import RoundButton from "./RoundButton";
import SideDrawer from "./SideDrawer";
import UserAvatar from "./UserAvatar";

/** Below this width the name takes two smaller lines. */
const NARROW = 350;

export default function AppHeader() {
  const d = useDesign();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();
  const { t, isRTL } = useLanguage();
  const unread = useUnreadCount();
  // Enlarged text needs the second line too
  const { width, fontScale } = useWindowDimensions();
  const narrow = width < NARROW || fontScale > 1.05;
  const [open, setOpen] = useState(false);
  return (
    <View style={{ backgroundColor: d.canvas, paddingTop: insets.top }}>
      <View style={[styles.row, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <RoundButton testID="header-menu" label={t("menuLabel")} onPress={() => setOpen(true)}>
          <LineIcon name="menu" size={22} color={d.ink} />
        </RoundButton>
        <View style={[styles.brand, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
          <BrandMark size={28} />
          <AppText accessibilityRole="header" numberOfLines={narrow ? 2 : 1} maxFontSizeMultiplier={1.15} style={[styles.name, narrow && styles.nameNarrow, isRTL && styles.nameUrdu, { color: d.ink, textAlign: isRTL ? "right" : "left" }]}>
            {t("appName")}
          </AppText>
        </View>
        <RoundButton testID="header-bell" label={t("notificationsTitle")} count={unread} onPress={() => router.push("/(tabs)/alerts")}>
          <LineIcon name="bell" size={22} color={d.ink} />
        </RoundButton>
        <Pressable testID="header-profile" onPress={() => router.push("/(tabs)/profile")} hitSlop={4} accessibilityRole="button" accessibilityLabel={t("tabProfile")} style={({ pressed }) => pressed && { opacity: 0.8 }}>
          <UserAvatar user={user} size={44} fontSize={16} backgroundColor={d.btn} textColor={d.btnInk} />
        </Pressable>
      </View>
      <SideDrawer visible={open} onClose={() => setOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { height: 56, alignItems: "center", gap: 10, paddingHorizontal: 16 },
  brand: { flex: 1, minWidth: 0, alignItems: "center", gap: 6 },
  name: { flex: 1, fontFamily: F.monoMed, fontSize: 17, lineHeight: 24 },
  nameUrdu: { lineHeight: 30 },
  nameNarrow: { fontSize: 15, lineHeight: 18 },
});
