import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { useRole } from "../context/RoleContext";
import { textStyle } from "../theme/typography";
import { BUTTON_RADIUS } from "../theme/tokens";
import Icon from "./Icon";

// The "Seeker mode | Donor mode" switch under the Home header. It reuses the same
// setRole() the Profile and the side drawer already use, so behaviour is unchanged.
export default function ModeSwitch() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const { role, setRole } = useRole();
  const rowDir = isRTL ? "row-reverse" : "row";
  const options = [
    { key: "seeker" as const, label: t("modeSeekerSwitch"), icon: "searchBold" as const },
    { key: "donor" as const, label: t("modeDonorSwitch"), icon: "volunteerActivismBold" as const },
  ];
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8 }}>
      <View style={[styles.track, { backgroundColor: d.surface, borderColor: d.border, flexDirection: rowDir }]}>
        {options.map((o) => {
          const on = role === o.key;
          return (
            <Pressable
              key={o.key}
              onPress={() => { if (!on) setRole(o.key); }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={({ pressed }) => [styles.item, { flexDirection: rowDir, opacity: pressed ? 0.8 : 1 }, on && { backgroundColor: d.teal }]}
            >
              <Icon symbol={o.icon} size="small" color={on ? d.onTeal : d.muted} />
              <Text numberOfLines={1} style={{ ...textStyle("body", "semibold"), color: on ? d.onTeal : d.text2, marginHorizontal: 7 }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 48, borderRadius: BUTTON_RADIUS, padding: 4, borderWidth: 1 },
  item: { flex: 1, borderRadius: BUTTON_RADIUS, overflow: "hidden", alignItems: "center", justifyContent: "center" },
});
