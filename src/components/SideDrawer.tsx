import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useRouter, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "../theme/ThemeContext";
import { useLanguage } from "../context/LanguageContext";
import { useAuth } from "../context/AuthContext";
import { useLogout } from "../context/LogoutContext";
import { useRole } from "../context/RoleContext";
import { useUnreadCount } from "../context/NotificationsContext";
import { useReduceMotion } from "../hooks/useReduceMotion";
import { drawerSubtitle, homeOf, isOpenPage, showsDonorCard } from "../navigation/drawerLinks";
import { useDesign } from "../theme/redesign";
import { donorApi } from "../api/donor";
import { fetchRequestBadge } from "../api/requests";
import { APP_NAME } from "../constants/brand";
import type { MaterialSymbolName } from "../theme/materialSymbolPaths";
import { useOrgText } from "../i18n/organizationTranslations";
import AppText from "./AppText";
import Icon from "./Icon";
import ModeSwitch from "./ModeSwitch";
import UserAvatar from "./UserAvatar";

const OPEN_MS = 260;
const CLOSE_MS = 200;

type NavItem = { label: string; icon?: MaterialSymbolName; to: string; badge?: number; tone?: "red" | "amber" };

function Segmented<K extends string>({ label, options, active, onPick }: { label: string; options: { key: K; label: string }[]; active: K; onPick: (key: K) => void }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const row = isRTL ? "row-reverse" : "row";
  return (
    <View style={[styles.pref, { flexDirection: row }]}>
      <AppText variant="button" weight="medium" style={{ color: d.ink }}>{label}</AppText>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.track, { flexDirection: row, backgroundColor: d.canvasAlt, borderColor: d.border }]}>
        {options.map((o) => {
          const on = o.key === active;
          return (
            <Pressable key={o.key} testID={`drawer-${o.key}`} onPress={() => onPick(o.key)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={({ pressed }) => [styles.segment, { backgroundColor: on ? d.buttonBottom : "transparent", opacity: pressed ? 0.8 : 1 }]}>
              <AppText variant="label" weight="semibold" maxFontSizeMultiplier={1.2} style={{ color: on ? "#FFFFFF" : d.text2 }}>{o.label}</AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** The menu: who is signed in and in which mode, the main pages, theme and language, logout.
 *  It comes in from the side the menu button is on: the left, and the right in Urdu. */
export default function SideDrawer({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const d = useDesign();
  const { mode: themeMode, setMode: setTheme } = useAppTheme();
  const { language, setLanguage, t, isRTL } = useLanguage();
  const { user } = useAuth();
  const askToLogOut = useLogout();
  const { role, mode } = useRole();
  const { t: orgT } = useOrgText();
  const unreadCount = useUnreadCount();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const still = useReduceMotion();
  const { width: screen } = useWindowDimensions();
  const width = Math.min(316, screen * 0.86);
  const [donor, setDonor] = useState<{ bloodType?: string; district?: string } | null>(null);
  const [openRequests, setOpenRequests] = useState(0);
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";

  // It stays on screen until it has slid out; what must wait for that runs after.
  const [shown, setShown] = useState(visible);
  const afterClose = useRef<(() => void) | null>(null);
  const slide = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (visible) setShown(true);
    const move = Animated.timing(slide, { toValue: visible ? 1 : 0, duration: still ? 0 : visible ? OPEN_MS : CLOSE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    move.start(({ finished }) => {
      if (!finished || visible) return;
      setShown(false);
      const next = afterClose.current;
      afterClose.current = null;
      // iOS shows a dialog only once this one is gone
      if (next) setTimeout(next, 80);
    });
    return () => move.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // The line under the name and the My requests count, read again each time it opens
  useEffect(() => {
    if (!visible || !user) return;
    let live = true;
    donorApi
      .checkStatus()
      .then((res) => live && setDonor(res.data.registered ? { bloodType: res.data.donor.bloodType, district: res.data.donor.district } : null))
      .catch(() => {});
    if (mode === "donor" || mode === "seeker") {
      fetchRequestBadge(mode)
        .then((n) => live && setOpenRequests(n))
        .catch(() => {}); // the last known count stays
    }
    return () => {
      live = false;
    };
  }, [visible, mode, user?.userId]);

  const go = (to: string) => {
    onClose();
    if (!isOpenPage(to, pathname)) router.push(to as any);
  };
  const logout = () => {
    afterClose.current = askToLogOut;
    onClose();
  };

  const main: NavItem[] = [
    { label: t("tabHome"), icon: "home", to: homeOf(mode) },
    { label: t("myRequests"), icon: "listAlt", to: "/(tabs)/requests", badge: mode === "services" ? 0 : openRequests, tone: "amber" },
    { label: t("notificationsTitle"), icon: "notifications", to: "/(tabs)/alerts", badge: unreadCount, tone: "red" },
    { label: t("tabCalls"), to: "/(tabs)/calls" },
  ];
  const manage: NavItem[] = [
    ...(showsDonorCard(mode, !!donor) ? [{ label: t("digitalDonorCard"), icon: "badge" as const, to: "/donor-card" }] : []),
    { label: t("navProfile"), icon: "person", to: "/(tabs)/profile" },
  ];

  const heading = (text: string) => <AppText variant="label" accessibilityRole="header" style={[styles.heading, { color: d.muted, textAlign: align }]}>{text}</AppText>;

  const link = ({ label, icon, to, badge = 0, tone }: NavItem) => {
    const active = isOpenPage(to, pathname);
    const amber = tone === "amber";
    const count = badge > 9 ? "9+" : String(badge);
    return (
      <Pressable
        key={to}
        testID={`drawer-link-${to.split("/").pop()}`}
        onPress={() => go(to)}
        accessibilityRole="button"
        accessibilityLabel={badge > 0 ? `${label}, ${count}` : label}
        accessibilityState={{ selected: active }}
        style={({ pressed }) => [styles.link, { flexDirection: row, backgroundColor: active ? d.tealTint : pressed ? d.canvasAlt : "transparent" }]}
      >
        <Icon symbol={icon} name="call-outline" size={22} color={active ? d.teal : d.text2} />
        <AppText variant="button" weight={active ? "semibold" : "medium"} style={{ flex: 1, color: active ? d.teal : d.ink, textAlign: align }}>{label}</AppText>
        {badge > 0 && (
          <View style={[styles.badge, { backgroundColor: amber ? d.amberTint : d.redTint }]}>
            <AppText variant="bodySmall" weight="bold" maxFontSizeMultiplier={1.2} style={{ color: amber ? d.amber : d.red }}>{count}</AppText>
          </View>
        )}
      </Pressable>
    );
  };

  const name = user?.name || user?.email || APP_NAME;
  const modeName = mode === "services" ? orgT("servicesModeTitle") : role === "donor" ? t("donorLabel") : role === "seeker" ? t("seekerLabel") : "";
  const subtitle = drawerSubtitle(mode, modeName, donor);
  const out = isRTL ? width : -width;

  return (
    <Modal visible={shown} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: d.scrim, opacity: slide }]}>
        <Pressable testID="drawer-scrim" accessibilityRole="button" accessibilityLabel={t("closeLabel")} style={{ flex: 1 }} onPress={onClose} />
      </Animated.View>
      <Animated.View
        testID="drawer"
        accessibilityViewIsModal
        style={[
          styles.panel,
          isRTL ? styles.right : styles.left,
          { width, backgroundColor: d.surface, transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [out, 0] }) }] },
        ]}
      >
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 14, paddingTop: Math.max(insets.top, 20) + 8, paddingBottom: 12 }} showsVerticalScrollIndicator={false}>
          <View style={[styles.person, { flexDirection: row }]}>
            <UserAvatar user={user} name={name} size={48} fontSize={18} backgroundColor={d.buttonBottom} textColor="#FFFFFF" />
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="h3" numberOfLines={1} style={{ color: d.ink, textAlign: align }}>{name}</AppText>
              {!!subtitle && <AppText testID="drawer-subtitle" variant="label" weight="regular" numberOfLines={1} style={{ color: d.muted, textAlign: align }}>{subtitle}</AppText>}
            </View>
            <Pressable testID="drawer-close" onPress={onClose} hitSlop={4} accessibilityRole="button" accessibilityLabel={t("closeLabel")} style={[styles.close, { backgroundColor: d.surface, borderColor: d.border }]}>
              <Icon symbol="close" size={20} color={d.ink} />
            </Pressable>
          </View>
          <ModeSwitch onSwitched={onClose} />

          {heading(t("navigateSectionLabel"))}
          {main.map(link)}
          {heading(t("manageSectionLabel"))}
          {manage.map(link)}
          {heading(t("preferencesSectionLabel"))}
          <Segmented
            label={t("themeLabel")}
            options={[
              { key: "light", label: t("themeLight") },
              { key: "dark", label: t("themeDark") },
              { key: "auto", label: t("themeAuto") },
            ]}
            active={themeMode}
            onPick={setTheme}
          />
          <Segmented
            label={t("languageMenuPrefix")}
            options={[
              { key: "en", label: "English" },
              { key: "ur", label: "اردو" },
            ]}
            active={language}
            onPick={setLanguage}
          />
        </ScrollView>

        <View style={{ paddingHorizontal: 14, paddingTop: 8, paddingBottom: insets.bottom + 10, borderTopWidth: 1, borderTopColor: d.divider }}>
          <Pressable testID="drawer-logout" onPress={logout} accessibilityRole="button" style={({ pressed }) => [styles.link, { flexDirection: row, backgroundColor: pressed ? d.redTint : "transparent" }]}>
            <Icon symbol="logout" size={22} color={d.red} />
            <AppText variant="button" style={{ flex: 1, color: d.red, textAlign: align }}>{t("logOut")}</AppText>
          </Pressable>
        </View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  panel: { position: "absolute", top: 0, bottom: 0, overflow: "hidden" },
  left: { left: 0, borderTopRightRadius: 28, borderBottomRightRadius: 28 },
  right: { right: 0, borderTopLeftRadius: 28, borderBottomLeftRadius: 28 },
  person: { alignItems: "center", gap: 12, paddingHorizontal: 4, paddingBottom: 14 },
  close: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  heading: { marginTop: 16, marginBottom: 4, marginHorizontal: 12 },
  link: { minHeight: 48, borderRadius: 14, alignItems: "center", gap: 14, paddingHorizontal: 12, paddingVertical: 6 },
  badge: { minWidth: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  pref: { alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, minHeight: 52, paddingHorizontal: 12 },
  track: { borderWidth: 1, borderRadius: 16, padding: 3 },
  segment: { minHeight: 38, minWidth: 44, borderRadius: 13, paddingHorizontal: 11, alignItems: "center", justifyContent: "center" },
});
