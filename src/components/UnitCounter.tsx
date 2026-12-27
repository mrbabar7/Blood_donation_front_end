// How many units a request needs: minus, the number, plus.
import React from "react";
import { Pressable, View } from "react-native";
import AppText from "./AppText";
import Icon from "./Icon";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";

export default function UnitCounter({ id, value, min, max = Infinity, onChange, text }: { id: string; value: number; min: number; max?: number; onChange: (n: number) => void; text?: string }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const button = (symbol: "remove" | "add", off: boolean, to: number, label: string) => (
    <Pressable
      testID={`${id}-${symbol === "add" ? "plus" : "minus"}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={() => onChange(to)}
      style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: off ? d.border : d.teal, alignItems: "center", justifyContent: "center", backgroundColor: off ? d.segment : d.tealTint, opacity: off ? 0.5 : pressed ? 0.8 : 1 })}
    >
      <Icon symbol={symbol} size={22} color={off ? d.muted : d.teal} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
      {button("remove", value <= min, value - 1, t("newFewerUnits"))}
      <AppText testID={id} accessibilityLiveRegion="polite" variant="h2" weight="bold" style={{ color: d.ink, textAlign: "center", flex: 1 }}>{text ?? (value === 1 ? t("lc2OneUnit") : t("lc2UnitsCount").replace("{n}", String(value)))}</AppText>
      {button("add", value >= max, value + 1, t("newMoreUnits"))}
    </View>
  );
}
