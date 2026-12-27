// The bar under the main pages in Other Services mode: Services, My requests, Chats, Profile.
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useOrgText } from "../i18n/organizationTranslations";
import { useTabCounts } from "../hooks/useTabCounts";
import { useRole } from "../context/RoleContext";
import { useGuestLayout } from "./GuestLayout";
import { F } from "../theme/fonts";
import { BankText, LineIcon, useBankLook } from "../organizations/BankKit";

export const SERVICES_TABS = [
  { name: "services", icon: "home", label: "tabServices" },
  { name: "requests", icon: "list", label: "tabMyRequests" },
  { name: "chats", icon: "chat", label: "tabChats" },
  { name: "profile", icon: "person", label: "tabProfile" },
] as const;

export default function ServicesTabBar({ focusedName, onNavigate, refreshKey }: { focusedName: string | null; onNavigate: (name: string) => void; refreshKey?: unknown }) {
  const { c, row } = useBankLook();
  const { t } = useOrgText();
  const insets = useSafeAreaInsets();
  const { chats } = useTabCounts(refreshKey);
  return (
    <View accessibilityRole="tablist" style={[styles.bar, { flexDirection: row, backgroundColor: c.surface, borderTopColor: c.line, paddingBottom: Math.max(insets.bottom, 8) + 8 }]}>
      {SERVICES_TABS.map((x) => {
        const on = x.name === focusedName;
        const ink = on ? c.maroonInk : c.muted;
        const unread = x.name === "chats" ? chats : 0;
        return (
          <Pressable key={x.name} testID={`services-tab-${x.name}`} onPress={() => onNavigate(x.name)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={unread ? `${t(x.label)}, ${unread}` : t(x.label)} style={({ pressed }) => [styles.item, { opacity: pressed ? 0.6 : 1 }]}>
            <View>
              <LineIcon name={x.icon} size={23} color={ink} />
              {!!unread && (
                <View style={[styles.badge, { backgroundColor: c.maroon, borderColor: c.surface }]}>
                  <BankText maxFontSizeMultiplier={1} color="#FFFFFF" style={styles.badgeText}>{unread > 9 ? "9+" : unread}</BankText>
                </View>
              )}
            </View>
            <BankText numberOfLines={1} maxFontSizeMultiplier={1.1} color={ink} style={[styles.label, { fontFamily: on ? F.sansBold : F.sansMed }]}>{t(x.label)}</BankText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The same bar under a page opened from one of those tabs. Donors and seekers who get there
 *  another way, and visitors, don't see it: their own pages have another bar or none. */
export function ServicesPageBar({ from }: { from: (typeof SERVICES_TABS)[number]["name"] }) {
  const { mode } = useRole();
  const router = useRouter();
  const guest = useGuestLayout();
  if (guest || mode !== "services") return null;
  return <ServicesTabBar focusedName={from} onNavigate={(name) => router.dismissTo(`/(tabs)/${name}` as "/(tabs)/services")} />;
}

const styles = StyleSheet.create({
  bar: { borderTopWidth: 1, paddingTop: 8, paddingHorizontal: 8 },
  item: { flex: 1, minHeight: 52, alignItems: "center", justifyContent: "center", gap: 4 },
  label: { fontSize: 12, lineHeight: 17, textAlign: "center" },
  badge: { position: "absolute", top: -6, right: -10, minWidth: 18, height: 18, borderRadius: 9, borderWidth: 1.5, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
  badgeText: { fontSize: 10, lineHeight: 14, fontFamily: F.sansBold, textAlign: "center" },
});
