import React, { useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "../theme/ThemeContext";
import { typography, radii } from "../theme/tokens";
import { useAuth } from "../context/AuthContext";
import { useUnreadCount } from "../context/NotificationsContext";
import { useRole } from "../context/RoleContext";
import { useLanguage } from "../context/LanguageContext";
import { APP_NAME } from "../constants/brand";
import { HomeHeader } from "./DesignKit";
import SideDrawer from "./SideDrawer";
import HeaderCallButton from "./HeaderCallButton";
import { textStyle, textScale, sansWeight } from "../theme/typography";
import Icon from "./Icon";
import UserAvatar from "./UserAvatar";

// Persistent top bar for the main tab screens — was missing entirely before
// (Tabs had headerShown:false with nothing built to replace it). Shows the
// drawer trigger + brand mark + a real unread-notification badge + a
// tap-through to Profile.
export default function AppHeader(_props: { title?: string }) {
  // New design: every tab screen shares the Home top bar (menu / brand tile / call / bell / avatar).
  return <HomeHeader compact />;
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 54,
    paddingBottom: 12,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
  },
  dropBadge: {
    width: 26, height: 26, borderRadius: radii.sm,
    alignItems: "center", justifyContent: "center", marginRight: 8,
  },
  iconBtn: { position: "relative" },
  badge: {
    position: "absolute", top: -4, right: -6, minWidth: 16, height: 16, borderRadius: 8,
    alignItems: "center", justifyContent: "center", paddingHorizontal: 3,
  },
  badgeText: { color: "#fff", fontSize: 9, fontFamily: sansWeight("bold") },
  avatar: { width: 30, height: 30, borderRadius: radii.pill, alignItems: "center", justifyContent: "center" },
});
