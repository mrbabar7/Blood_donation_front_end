import React from "react";
import { View, Text, Pressable, StyleSheet, StyleProp, ViewStyle } from "react-native";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { useOrgText } from "../i18n/organizationTranslations";
import { useModeSwitch } from "../navigation/useModeSwitch";
import { textStyle } from "../theme/typography";
import Icon from "./Icon";

// The one switch between Seeker, Donor and Other Services. Home, Profile, the side drawer
// and the Other Services workspace all show this same control.
export default function ModeSwitch({ style, onSwitched }: { style?: StyleProp<ViewStyle>; onSwitched?: () => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const { t: orgT } = useOrgText();
  const { mode, switchTo } = useModeSwitch();
  const options = [
    { key: "seeker" as const, label: t("seekerLabel"), icon: "searchBold" as const },
    { key: "donor" as const, label: t("donorLabel"), icon: "volunteerActivismBold" as const },
    { key: "services" as const, label: orgT("servicesModeTitle"), icon: "apartment" as const },
  ];
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t("drawerSwitchRole")}
      style={[styles.track, { backgroundColor: d.surface, borderColor: d.border, flexDirection: isRTL ? "row-reverse" : "row" }, style]}
    >
      {options.map((o) => {
        const on = mode === o.key;
        return (
          <Pressable
            key={o.key}
            testID={`mode-${o.key}`}
            onPress={() => {
              void switchTo(o.key);
              onSwitched?.();
            }}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked: on }}
            style={({ pressed }) => [styles.item, o.key === "services" && styles.wide, { opacity: pressed ? 0.8 : 1 }, on && { backgroundColor: d.teal }]}
          >
            <Icon symbol={o.icon} size="small" color={on ? d.onTeal : d.muted} />
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.label, { color: on ? d.onTeal : d.text2 }]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { minHeight: 60, borderRadius: 18, padding: 4, borderWidth: 1 },
  item: { flex: 1, borderRadius: 14, overflow: "hidden", alignItems: "center", justifyContent: "center", paddingVertical: 6, paddingHorizontal: 2 },
  wide: { flex: 1.35 }, // the longest label, so it fits in the side drawer too
  label: { ...textStyle("bodySmall", "semibold"), marginTop: 2, textAlign: "center" },
});
