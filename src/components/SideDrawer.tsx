import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  Modal,
  Animated,
  Dimensions,
  ScrollView,
  StyleSheet,
} from "react-native";
import { useRouter, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "../theme/ThemeContext";
import { useLanguage } from "../context/LanguageContext";
import { useAuth } from "../context/AuthContext";
import { useRole } from "../context/RoleContext";
import { useUnreadCount } from "../context/NotificationsContext";
import { useDesign } from "../theme/redesign";
import { F } from "../theme/fonts";
import { authApi } from "../api/auth";
import { donorApi } from "../api/donor";
import { seekerApi } from "../api/seeker";
import { fetchLifecycleBadge } from "../api/requests";
import { APP_NAME } from "../constants/brand";
import LogoutOverlay from "./LogoutOverlay";
import { MaterialSymbolName } from "../theme/materialSymbolPaths";
import { textStyle, textScale } from "../theme/typography";
import { LinearGradient } from "expo-linear-gradient";
import Icon from "./Icon";
import UserAvatar from "./UserAvatar";

// Panel width from the redesign PDF (screen 10b): 316px on a 391px-wide screen.
const WIDTH = Math.min(316, Dimensions.get("window").width * 0.81);

type NavItem = {
  label: string;
  icon: MaterialSymbolName;
  to: any;
  badge?: number;
  tone?: "red" | "amber";
};

function Segmented({
  options,
  active,
  onPick,
}: {
  options: { key: string; label: string }[];
  active: string;
  onPick: (key: string) => void;
}) {
  const d = useDesign();
  return (
    <View style={[styles.segTrack, { backgroundColor: d.segment }]}>
      {options.map((o) => {
        const on = o.key === active;
        return (
          <Pressable
            key={o.key}
            onPress={() => onPick(o.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[
              styles.segItem,
              on
                ? { backgroundColor: d.surface, borderColor: d.border }
                : { borderColor: "transparent" },
            ]}
          >
            <Text
              style={{
                ...textStyle("bodySmall", "semibold"),
                color: on ? d.ink : d.text2,
              }}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// Drawer layout measured from the redesign PDF, screen 10b "Side drawer":
// brand row, profile card (tap = switch role), NAVIGATE / MANAGE groups,
// then PREFERENCES (theme, language) and Log out pinned to the bottom.
export default function SideDrawer({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const d = useDesign();
  const { theme, setMode } = useAppTheme();
  const { language, setLanguage, t, isRTL } = useLanguage();
  const { signOut, user } = useAuth();
  const { role, setRole } = useRole();
  const unreadCount = useUnreadCount();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const translateX = useRef(new Animated.Value(-WIDTH)).current;
  const [loggingOut, setLoggingOut] = useState(false);
  const [donorInfo, setDonorInfo] = useState<{
    bloodType?: string;
    district?: string;
  } | null>(null);
  const [openRequests, setOpenRequests] = useState(0);
  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";

  // Same links as before, grouped under NAVIGATE / MANAGE.
  const NAV_LINKS: NavItem[] = [
    { label: t("tabHome"), icon: "home", to: "/(tabs)/home" },
    {
      label: t("myRequests"),
      icon: "listAlt",
      to: "/(tabs)/requests",
      badge: openRequests,
      tone: "amber",
    },
    {
      label: t("notificationsTitle"),
      icon: "notifications",
      to: "/(tabs)/alerts",
      badge: unreadCount,
      tone: "red",
    },
    { label: t("directoriesLabel"), icon: "apartment", to: "/directories" },
    { label: t("callHistoryTitle"), icon: "phone", to: "/(tabs)/calls" },
  ];
  const MANAGE_LINKS: NavItem[] = [
    { label: t("navMyListings"), icon: "storefront", to: "/my-directories" },
    ...(role === "donor" && donorInfo
      ? [
          {
            label: t("digitalDonorCard"),
            icon: "badge" as const,
            to: "/donor-card",
          },
        ]
      : []),
    { label: t("navProfile"), icon: "person", to: "/(tabs)/profile" },
  ];

  useEffect(() => {
    Animated.timing(translateX, {
      toValue: visible ? 0 : -WIDTH,
      duration: 240,
      useNativeDriver: true,
    }).start();
  }, [visible]);

  // Refresh the profile card details and the My requests count whenever the
  // drawer opens: "Donor · O+ · Lahore" and the number of requests that still
  // need attention (pending ones for a donor, open requests for a seeker).
  useEffect(() => {
    if (!visible || !user) return;
    donorApi
      .checkStatus()
      .then((res) =>
        setDonorInfo(
          res.data.registered
            ? {
                bloodType: res.data.donor.bloodType,
                district: res.data.donor.district,
              }
            : null,
        ),
      )
      .catch(() => {});
    if (role === "donor") {
      Promise.all([donorApi.myIncomingRequests("pending"), fetchLifecycleBadge("donor").catch(() => 0)])
        .then(([res, n]) => setOpenRequests((res.data.requests ?? []).length + n))
        .catch(() => setOpenRequests(0));
    } else if (role === "seeker") {
      Promise.all([seekerApi.myRequestCounts(), fetchLifecycleBadge("seeker").catch(() => 0)])
        .then(([{ active }, n]) => setOpenRequests(active + n))
        .catch(() => setOpenRequests(0));
    }
  }, [visible, role, user?.email]);

  const go = (to: any) => {
    onClose();
    router.push(to);
  };

  const logout = async () => {
    // LogoutOverlay blocks all touches for the duration of the sign-out so the
    // user can't navigate mid-logout with the session half cleared.
    if (loggingOut) return;
    setLoggingOut(true);
    onClose();
    try {
      try {
        await authApi.logOut();
      } catch {}
      await signOut();
      await setRole(null);
      router.replace("/guest-home");
    } finally {
      setLoggingOut(false);
    }
  };

  const isActive = (to: string) => pathname === to.replace("/(tabs)", "");

  const renderRow = (l: NavItem) => {
    const active = isActive(l.to);
    const color = active ? d.teal : d.text2;
    return (
      <Pressable
        key={l.label}
        onPress={() => go(l.to)}
        accessibilityRole="button"
        style={[
          styles.row,
          { flexDirection: rowDir },
          active && { backgroundColor: d.tealTint },
        ]}
      >
        <Icon symbol={l.icon} size="medium" color={color} />
        <Text
          style={[
            styles.rowLabel,
            {
              fontFamily: active ? F.sansSemi : F.sans,
              color: active ? d.teal : d.ink,
              textAlign: align,
            },
            isRTL ? { marginRight: 12 } : { marginLeft: 12 },
          ]}
        >
          {l.label}
        </Text>
        {!!l.badge && l.badge > 0 && (
          <View
            style={[
              styles.badge,
              { backgroundColor: l.tone === "amber" ? d.amberTint : d.redTint },
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                { color: l.tone === "amber" ? d.amber : d.red },
              ]}
            >
              {l.badge > 9 ? "9+" : l.badge}
            </Text>
          </View>
        )}
      </Pressable>
    );
  };

  const displayName = user?.name || user?.email || APP_NAME;
  const roleWord =
    role === "donor"
      ? t("donorLabel")
      : role === "seeker"
        ? t("seekerLabel")
        : "";
  const roleLabel = [roleWord, donorInfo?.bloodType, donorInfo?.district]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      {/* LogoutOverlay is an independent sibling (not nested in the drawer
        Modal) so it keeps blocking the screen for the whole logout even after
        the drawer's own visibility flips to false. */}
      <Modal
        visible={visible}
        transparent
        animationType="none"
        onRequestClose={onClose}
      >
        <Pressable
          style={[styles.backdrop, { backgroundColor: d.scrim }]}
          onPress={onClose}
        />
        <Animated.View
          style={[
            styles.panel,
            {
              width: WIDTH,
              backgroundColor: d.surface,
              transform: [{ translateX }],
            },
          ]}
        >
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingTop: Math.max(insets.top, 28) + 8 }}
            showsVerticalScrollIndicator={false}
          >
            {/* Brand + profile card */}
            <View style={{ paddingHorizontal: 18, paddingBottom: 16 }}>
              {/* <View style={{ flexDirection: rowDir, alignItems: "center" }}>
                <View
                  style={[
                    styles.tile,
                    { backgroundColor: d.logoBottom, overflow: "hidden" },
                  ]}
                >
                  <LinearGradient
                    pointerEvents="none"
                    colors={[d.logoTop, d.logoBottom]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={StyleSheet.absoluteFill}
                  />
                  <Icon symbol="bloodtype" size="medium" color="#FFFFFF" />
                </View>
                <Text
                  style={[
                    styles.brand,
                    { color: d.ink },
                    isRTL ? { marginRight: 10 } : { marginLeft: 10 },
                  ]}
                >
                  {APP_NAME}
                </Text>
              </View> */}

              <Pressable
                onPress={() => go("/role-select")}
                accessibilityRole="button"
                accessibilityLabel={t("drawerSwitchRole")}
                style={[
                  styles.card,
                  {
                    flexDirection: rowDir,
                    backgroundColor: d.cardBg,
                    borderColor: d.borderSoft,
                  },
                ]}
              >
                <UserAvatar
                  user={user}
                  name={displayName}
                  size={34}
                  fontSize={15}
                  backgroundColor={d.dark ? "#8FE3CB" : "#BFEBE0"}
                  textColor={d.dark ? "#06402F" : d.teal}
                />
                <View
                  style={[
                    { flex: 1 },
                    isRTL ? { marginRight: 10 } : { marginLeft: 10 },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[styles.name, { color: d.ink, textAlign: align }]}
                  >
                    {displayName}
                  </Text>
                  {!!roleLabel && (
                    <Text
                      style={[styles.sub, { color: d.muted, textAlign: align }]}
                    >
                      {roleLabel}
                    </Text>
                  )}
                </View>
                <Icon symbol="swapHoriz" size="small" tone="secondary" />
              </Pressable>
            </View>
            <View style={{ height: 1, backgroundColor: d.divider }} />

            {/* NAVIGATE */}
            <View style={{ paddingHorizontal: 10 }}>
              <Text
                style={[
                  styles.section,
                  { color: d.muted, textAlign: align, marginTop: 20 },
                ]}
              >
                {t("navigateSectionLabel").toUpperCase()}
              </Text>
              {NAV_LINKS.map(renderRow)}
              <View
                style={[
                  styles.divider,
                  { backgroundColor: d.divider, marginTop: 14 },
                ]}
              />

              {/* MANAGE */}
              <Text
                style={[
                  styles.section,
                  { color: d.muted, textAlign: align, marginTop: 13 },
                ]}
              >
                {t("manageSectionLabel").toUpperCase()}
              </Text>
              {MANAGE_LINKS.map(renderRow)}
            </View>
          </ScrollView>

          {/* PREFERENCES + Log out — pinned to the bottom */}
          <View
            style={{
              paddingHorizontal: 10,
              paddingBottom: Math.max(insets.bottom, 0) + 14,
            }}
          >
            <View style={[styles.divider, { backgroundColor: d.divider }]} />
            <Text
              style={[
                styles.section,
                {
                  color: d.muted,
                  textAlign: align,
                  marginTop: 12,
                  marginBottom: 9,
                },
              ]}
            >
              {t("preferencesSectionLabel").toUpperCase()}
            </Text>

            <View style={[styles.prefRow, { flexDirection: rowDir }]}>
              <Text style={[styles.prefLabel, { color: d.ink }]}>
                {t("themeLabel")}
              </Text>
              <Segmented
                options={[
                  { key: "light", label: t("themeLight") },
                  { key: "dark", label: t("themeDark") },
                ]}
                active={theme.mode}
                onPick={(k) => setMode(k as "light" | "dark")}
              />
            </View>
            <View
              style={[styles.prefRow, { flexDirection: rowDir, marginTop: 16 }]}
            >
              <Text style={[styles.prefLabel, { color: d.ink }]}>
                {t("languageMenuPrefix")}
              </Text>
              <Segmented
                options={[
                  { key: "en", label: "EN" },
                  { key: "ur", label: "اردو" },
                ]}
                active={language}
                onPick={(k) => setLanguage(k as "en" | "ur")}
              />
            </View>

            <View
              style={[
                styles.divider,
                { backgroundColor: d.divider, marginTop: 12 },
              ]}
            />
            <Pressable
              onPress={logout}
              disabled={loggingOut}
              accessibilityRole="button"
              style={[
                styles.row,
                { flexDirection: rowDir, marginTop: 2, marginBottom: 0 },
                loggingOut && { opacity: 0.6 },
              ]}
            >
              <Icon symbol="logout" size="medium" color={d.red} />
              <Text
                style={[
                  styles.rowLabel,
                  { fontFamily: F.sansSemi, color: d.red, textAlign: align },
                  isRTL ? { marginRight: 10 } : { marginLeft: 10 },
                ]}
              >
                {t("logOut")}
              </Text>
            </Pressable>
          </View>
        </Animated.View>
      </Modal>
      <LogoutOverlay visible={loggingOut} />
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  panel: { position: "absolute", left: 0, top: 0, bottom: 0 },
  tile: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  brand: { ...textStyle("bodyLarge", "semibold") },
  card: {
    marginTop: 12,
    borderWidth: 1,
    borderRadius: 18,
    paddingVertical: 9.5,
    paddingHorizontal: 9.5,
    alignItems: "center",
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#FFFFFF", ...textStyle("body", "semibold") },
  name: { ...textStyle("body", "semibold") },
  sub: { ...textStyle("bodySmall"), marginTop: 1 },
  section: {
    fontFamily: F.monoSemi,
    fontSize: 10,
    lineHeight: 12,
    paddingHorizontal: 10,
    marginBottom: 5,
  },
  row: {
    height: 46,
    borderRadius: 14,
    alignItems: "center",
    paddingHorizontal: 10,
    marginBottom: 2,
  },
  rowLabel: { flex: 1, ...textScale("body") },
  badge: {
    minWidth: 22,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 5,
  },
  badgeText: { ...textStyle("bodySmall", "semibold", "mono") },
  divider: { height: 1 },
  prefRow: {
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
  },
  prefLabel: { ...textStyle("body") },
  segTrack: { flexDirection: "row", borderRadius: 14, padding: 4 },
  segItem: {
    height: 30,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
});
