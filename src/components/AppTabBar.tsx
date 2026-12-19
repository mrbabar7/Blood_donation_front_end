import React from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  useWindowDimensions,
} from "react-native";

import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useLanguage } from "../context/LanguageContext";
import { useDesign } from "../theme/redesign";
import { useTabCounts } from "../hooks/useTabCounts";
import { F } from "../theme/fonts";

import Icon from "./Icon";

type IonName = React.ComponentProps<typeof Icon>["name"];

const COLORS = {
  white: "#FFFFFF",

  green: "#168B72",
  greenDark: "#08775F",

  greenLight: "#E9F5F1",
  greenBorder: "#B9DED3",

  inactive: "#89939D",
  border: "#E9ECEF",
};

const TAB_ITEMS: {
  name: string;
  icon: IonName;
  center?: boolean;
}[] = [
  { name: "home", icon: "home-outline" },
  { name: "chats", icon: "chatbubble-ellipses-outline" },
  { name: "requests", icon: "clipboard-outline", center: true },
  { name: "calls", icon: "call-outline" },
  { name: "profile", icon: "person-outline" },
];

/**
 * Fixed navigation dimensions.
 *
 * The actual tab bar remains consistent across devices.
 * Only the center button and small internal dimensions
 * scale slightly on narrower screens.
 */
const BAR_HEIGHT = 76;
const CENTER_SIZE = 58;

export default function AppTabBar({
  focusedName,
  routeNames,
  onNavigate,
  refreshKey,
}: {
  focusedName: string | null;
  routeNames: string[];
  onNavigate: (name: string) => void;
  refreshKey?: unknown;
}) {
  const d = useDesign();
  const insets = useSafeAreaInsets();

  const { width } = useWindowDimensions();
  const { t, isRTL } = useLanguage();

  const { requests: requestCount, chats: chatCount } = useTabCounts(refreshKey);

  /**
   * Responsive scaling:
   * - Normal dimensions on regular and larger screens.
   * - Slightly smaller center button on compact screens.
   * - Prevents the five tabs from becoming crowded.
   */
  const scale = Math.min(1, Math.max(0.86, width / 390));

  const centerSize = CENTER_SIZE * scale;
  const centerOuterSize = centerSize + 10 * scale;

  const bottomInset = Math.max(insets.bottom, 0);

  const labels: Record<string, string> = {
    home: t("tabHome"),
    chats: t("tabChats"),
    requests: t("tabRequests"),
    calls: t("tabCalls"),
    profile: t("tabProfile"),
  };

  const getBadgeCount = (name: string) => {
    if (name === "requests") return requestCount;
    if (name === "chats") return chatCount;

    return 0;
  };

  const renderBadge = (name: string) => {
    const count = getBadgeCount(name);

    if (!count) return null;

    return (
      <View
        style={[
          styles.badge,
          {
            backgroundColor: name === "requests" ? d.amber : d.red,
          },
        ]}
      >
        <Text style={styles.badgeText}>{count > 9 ? "9+" : count}</Text>
      </View>
    );
  };

  const renderItem = (item: (typeof TAB_ITEMS)[number]) => {
    const { name, icon, center } = item;

    if (!routeNames.includes(name)) {
      return <View key={name} style={styles.tabItem} />;
    }

    const focused = focusedName === name;

    /**
     * Center Requests tab.
     */
    if (center) {
      return (
        <View key={name} style={styles.centerSlot}>
          <Pressable
            onPress={() => onNavigate(name)}
            accessibilityRole="tab"
            accessibilityLabel={labels[name]}
            accessibilityState={{ selected: focused }}
            style={({ pressed }) => [
              styles.centerOuter,
              {
                width: centerOuterSize,
                height: centerOuterSize,
                borderRadius: centerOuterSize / 2,
                marginTop: -13 * scale,
              },
              pressed && styles.pressed,
            ]}
          >
            <View
              style={[
                styles.centerButton,
                {
                  width: centerSize,
                  height: centerSize,
                  borderRadius: centerSize / 2,
                  gap: 2 * scale,
                },
                focused && styles.centerButtonActive,
              ]}
            >
              <Icon name={icon} size="large" color={COLORS.white} />

              {renderBadge(name)}
            </View>
          </Pressable>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.centerLabel, { fontSize: 10 * scale, color: focused ? COLORS.green : COLORS.inactive }]}>
            {labels[name]}
          </Text>
        </View>
      );
    }

    /**
     * Regular navigation tabs.
     */
    return (
      <Pressable
        key={name}
        onPress={() => onNavigate(name)}
        accessibilityRole="tab"
        accessibilityLabel={labels[name]}
        accessibilityState={{ selected: focused }}
        style={({ pressed }) => [styles.tabItem, pressed && styles.pressed]}
      >
        <View
          style={[
            styles.iconTile,
            {
              width: 43 * scale,
              height: 35 * scale,
              borderRadius: 10 * scale,
            },
            focused && styles.iconTileActive,
          ]}
        >
          <Icon
            name={icon}
            size="medium"
            color={focused ? COLORS.green : COLORS.inactive}
          />

          {renderBadge(name)}
        </View>

        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[
            styles.label,
            {
              color: focused ? COLORS.green : COLORS.inactive,
              fontFamily: focused ? F.sansSemi : F.sansMed,
              fontSize: 10 * scale,
              lineHeight: 14 * scale,
              marginTop: 4 * scale,
            },
          ]}
        >
          {labels[name]}
        </Text>
      </Pressable>
    );
  };

  return (
    <View
      style={[
        styles.container,
        {
          height: BAR_HEIGHT + bottomInset,
        },
      ]}
    >
      <View
        pointerEvents="none"
        style={[styles.svgBackground, { height: BAR_HEIGHT }]}
      />

      {/*
        Safe-area background.

        This fills only the bottom system-inset area.
        It does not paint the curved center notch.
      */}
      {bottomInset > 0 && (
        <View
          pointerEvents="none"
          style={[
            styles.safeAreaFill,
            {
              height: bottomInset,
            },
          ]}
        />
      )}

      {/* Navigation items */}
      <View
        style={[
          styles.row,
          {
            flexDirection: isRTL ? "row-reverse" : "row",
          },
        ]}
      >
        {TAB_ITEMS.map(renderItem)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  /**
   * Main container must remain transparent.
   *
   * This is what allows the screen behind the
   * center notch to remain visible.
   */
  container: {
    position: "relative",
    backgroundColor: "transparent",
    overflow: "visible",
  },

  /**
   * Clean white navigation surface with a soft elevated top edge.
   */
  svgBackground: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: "#E5EEEB",
    shadowColor: "#153B32",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.07,
    shadowRadius: 12,
    elevation: 12,
  },

  /**
   * White background only for the system safe area.
   */
  safeAreaFill: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.white,
  },

  row: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: BAR_HEIGHT,

    alignItems: "stretch",
    justifyContent: "space-around",
    backgroundColor: "transparent",
  },

  tabItem: {
    flex: 1,
    minWidth: 0,

    alignItems: "center",
    justifyContent: "center",

    paddingTop: 9,
  },

  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.96 }],
  },

  /**
   * Regular tab icon background.
   */
  iconTile: {
    borderWidth: 1,
    borderColor: "transparent",
    backgroundColor: "#F5F7F8",

    alignItems: "center",
    justifyContent: "center",
  },

  iconTileActive: {
    backgroundColor: COLORS.greenLight,
    borderColor: COLORS.greenBorder,
  },

  label: {
    textAlign: "center",
    includeFontPadding: false,
    maxWidth: "100%",
  },

  /**
   * Center Requests tab.
   */
  centerSlot: {
    flex: 1,
    minWidth: 0,

    alignItems: "center",
    justifyContent: "flex-start",
    paddingTop: 0,
    zIndex: 5,
  },

  centerOuter: {
    backgroundColor: COLORS.white,

    alignItems: "center",
    justifyContent: "center",

    shadowColor: "#000000",
    shadowOffset: {
      width: 0,
      height: 3,
    },
    shadowOpacity: 0.12,
    shadowRadius: 7,

    elevation: 8,
  },

  centerButton: {
    backgroundColor: COLORS.green,

    borderWidth: 3,
    borderColor: "#FFFFFF",

    alignItems: "center",
    justifyContent: "center",
  },

  centerButtonActive: {
    backgroundColor: COLORS.greenDark,
    borderColor: "#A9D9CA",
  },

  centerLabel: {
    color: COLORS.white,
    fontFamily: F.sansSemi,
    textAlign: "center",
    includeFontPadding: false,
    maxWidth: "90%",
  },

  /**
   * Notification badges.
   */
  badge: {
    position: "absolute",
    top: -6,
    right: -6,

    minWidth: 17,
    height: 17,
    borderRadius: 9,

    borderWidth: 1.5,
    borderColor: COLORS.white,

    alignItems: "center",
    justifyContent: "center",

    paddingHorizontal: 3,
  },

  badgeText: {
    color: COLORS.white,
    fontSize: 9,
    fontFamily: F.sansSemi,
    includeFontPadding: false,
  },
});
