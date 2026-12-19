import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { useRole } from "../context/RoleContext";
import { textStyle } from "../theme/typography";
import { cardDepth } from "../theme/depth";
import { BUTTON_RADIUS } from "../theme/tokens";
import Icon from "./Icon";

// New design: the "Seeker mode | Donor mode" glass switch under the Home header. It reuses the same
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
    <View style={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 10 }}>
      <View style={[styles.track, cardDepth(d.dark, 1), { backgroundColor: d.dark ? d.surface : d.segment, borderColor: d.border, flexDirection: rowDir }]}>
        {options.map((o) => {
          const on = role === o.key;
          return (
            <Pressable
              key={o.key}
              onPress={() => { if (!on) setRole(o.key); }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={[styles.item, { flexDirection: rowDir }, on && { backgroundColor: d.buttonBottom }]}
            >
              {on && <LinearGradient pointerEvents="none" colors={[d.buttonTop, d.buttonBottom]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />}
              <Icon symbol={o.icon} size="small" color={on ? "#FFFFFF" : d.muted} />
              <Text numberOfLines={1} style={{ ...textStyle("body", "semibold"), color: on ? "#FFFFFF" : d.text2, marginHorizontal: 7 }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 52, borderRadius: BUTTON_RADIUS, padding: 4, borderWidth: 1 },
  item: { flex: 1, borderRadius: BUTTON_RADIUS, overflow: "hidden", alignItems: "center", justifyContent: "center" },
});
