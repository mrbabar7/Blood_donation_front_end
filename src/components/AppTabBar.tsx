// The bar at the bottom of the main pages. The same five tabs in the same places in every
// mode; only the Home behind the first one differs.
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLanguage } from "../context/LanguageContext";
import { useRole } from "../context/RoleContext";
import { useSharedTabCounts, useTabCounts, type TabCounts } from "../hooks/useTabCounts";
import { activeTab, TABS, tabRoute, type TabId, type TabRoute } from "../navigation/tabs";
import { useMissedCalls } from "../calls";
import { useDesign } from "../theme/redesign";
import AppText from "./AppText";
import CountBadge from "./CountBadge";
import { useGuestLayout } from "./GuestLayout";
import LineIcon from "./LineIcon";

function TabBar({ active, counts, onOpen }: { active: TabId | null; counts: TabCounts; onOpen: (route: TabRoute) => void }) {
  const d = useDesign();
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useLanguage();
  const { mode } = useRole();
  const missed = useMissedCalls();
  return (
    <View accessibilityRole="tablist" style={[styles.bar, { flexDirection: isRTL ? "row-reverse" : "row", backgroundColor: d.surface, borderTopColor: d.border, paddingBottom: insets.bottom }]}>
      {TABS.map(({ id, icon, label }) => {
        const on = id === active;
        const count = id === "requests" || id === "chats" ? counts[id] : id === "calls" ? missed : 0;
        return (
          <Pressable
            key={id}
            testID={`tab-${id}`}
            onPress={() => onOpen(tabRoute(id, mode))}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={count > 0 ? `${t(label)}, ${count}` : t(label)}
            style={({ pressed }) => [styles.tab, pressed && { opacity: 0.6 }]}
          >
            {on && <View style={[styles.mark, { backgroundColor: d.teal }]} />}
            <View>
              <LineIcon name={icon} color={on ? d.teal : d.text2} weight={2} />
              <CountBadge count={count} edge={d.surface} style={styles.badge} />
            </View>
            <AppText variant="bodySmall" weight={on ? "bold" : "semibold"} numberOfLines={1} maxFontSizeMultiplier={1.1} style={[styles.label, { color: on ? d.teal : d.text2 }, isRTL && styles.labelUrdu]}>
              {t(label)}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The bar of the tab pages. It loads the counts, also for the bars under other pages. */
export default function AppTabBar({ focusedName, onNavigate, refreshKey }: { focusedName: string | null; onNavigate: (route: TabRoute) => void; refreshKey?: unknown }) {
  const counts = useTabCounts(refreshKey, { share: true });
  return <TabBar active={activeTab(focusedName)} counts={counts} onOpen={onNavigate} />;
}

/** The same bar under a page of Other Services that was opened from a tab. Donors, seekers
 *  and visitors who get there another way don't see it. */
export function ServicesPageBar({ from }: { from: TabId }) {
  const { mode } = useRole();
  const shared = useSharedTabCounts();
  if (useGuestLayout() || mode !== "services") return null;
  // A page opened from a notification can have no tab pages behind it to share their counts.
  return shared ? <PageBar from={from} counts={shared} /> : <CountingPageBar from={from} />;
}

function CountingPageBar({ from }: { from: TabId }) {
  return <PageBar from={from} counts={useTabCounts(0)} />;
}

function PageBar({ from, counts }: { from: TabId; counts: TabCounts }) {
  const router = useRouter();
  return <TabBar active={from} counts={counts} onOpen={(route) => router.dismissTo(`/(tabs)/${route}` as "/(tabs)/services")} />;
}

const styles = StyleSheet.create({
  bar: { borderTopWidth: 1, paddingHorizontal: 4 },
  tab: { flex: 1, minWidth: 0, height: 64, alignItems: "center", justifyContent: "center", gap: 4 },
  mark: { position: "absolute", top: -1, width: 28, height: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
  badge: { top: -7, left: 13 },
  label: { fontSize: 12, lineHeight: 16, textAlign: "center" },
  labelUrdu: { lineHeight: 22 },
});
