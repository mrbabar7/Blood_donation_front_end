// The bar at the bottom of the Other Services pages and of a blood bank's workspace.
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { F } from "../theme/fonts";
import { BankText, LineIcon, useBankLook, type LineIconName } from "./BankKit";

export type BottomTab = { id: string; icon: LineIconName; label: string; unread?: number };

export default function BottomTabs({ tabs, active, onOpen, testID }: { tabs: BottomTab[]; active: string | null; onOpen: (id: string) => void; testID: string }) {
  const { c, row } = useBankLook();
  const insets = useSafeAreaInsets();
  return (
    <View accessibilityRole="tablist" style={[styles.bar, { flexDirection: row, backgroundColor: c.surface, borderTopColor: c.line, paddingBottom: Math.max(insets.bottom, 8) + 8 }]}>
      {tabs.map((x) => {
        const on = x.id === active;
        const ink = on ? c.maroonInk : c.muted;
        return (
          <Pressable key={x.id} testID={`${testID}-${x.id}`} onPress={() => onOpen(x.id)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={x.unread ? `${x.label}, ${x.unread}` : x.label} style={({ pressed }) => [styles.item, { opacity: pressed ? 0.6 : 1 }]}>
            <View>
              <LineIcon name={x.icon} size={23} color={ink} weight={x.icon === "more" ? 3 : 1.8} />
              {!!x.unread && (
                <View style={[styles.badge, { backgroundColor: c.maroon, borderColor: c.surface }]}>
                  <BankText maxFontSizeMultiplier={1} color="#FFFFFF" style={styles.badgeText}>{x.unread > 9 ? "9+" : x.unread}</BankText>
                </View>
              )}
            </View>
            <BankText numberOfLines={1} maxFontSizeMultiplier={1.1} color={ink} style={[styles.label, { fontFamily: on ? F.sansBold : F.sansMed }]}>{x.label}</BankText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderTopWidth: 1, paddingTop: 8, paddingHorizontal: 8 },
  item: { flex: 1, minHeight: 52, alignItems: "center", justifyContent: "center", gap: 4 },
  label: { fontSize: 12, lineHeight: 17, textAlign: "center" },
  badge: { position: "absolute", top: -6, right: -10, minWidth: 18, height: 18, borderRadius: 9, borderWidth: 1.5, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
  badgeText: { fontSize: 10, lineHeight: 14, fontFamily: F.sansBold, textAlign: "center" },
});
