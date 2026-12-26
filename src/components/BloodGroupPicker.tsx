// The eight blood groups in an even grid of four, for requests and Guided Search.
import React from "react";
import { Pressable, View } from "react-native";
import AppText from "./AppText";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { bloodGroups } from "../theme/tokens";

export default function BloodGroupPicker({ value, onChange }: { value: string | null; onChange: (group: string) => void }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: isRTL ? "row-reverse" : "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 }}>
      {bloodGroups.map((g) => {
        const on = g === value;
        return (
          <Pressable
            key={g}
            testID={`bg-${g}`}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, checked: on }}
            onPress={() => onChange(g)}
            style={({ pressed }) => ({ width: "23.5%", height: 50, borderRadius: 16, borderWidth: on ? 2 : 1, borderColor: on ? d.red : d.border, backgroundColor: on ? d.redTint : d.surface, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1 })}
          >
            <AppText mono variant="body" weight={on ? "bold" : "semibold"} maxFontSizeMultiplier={1.2} style={{ color: on ? d.red : d.ink }}>{`\u200E${g}\u200E`}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
