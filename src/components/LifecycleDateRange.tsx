// "Pick dates" of the Requests filter sheet (UI/UX G.4): a month calendar where the
// first tap sets the start day and the second the end day (PKT dates, YYYY-MM-DD).
import React, { useState } from "react";
import { Pressable, View } from "react-native";
import AppText from "./AppText";
import Icon from "./Icon";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { monthGrid, pickRange, type DateRange } from "../utils/lifecycleListModel";

const WEEK = ["M", "T", "W", "T", "F", "S", "S"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function LifecycleDateRange({ value, onChange, todayKey }: { value: DateRange; onChange: (r: DateRange) => void; todayKey: string }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const [y0, m0] = (value.from || todayKey).split("-").map(Number);
  const [ym, setYm] = useState({ y: y0, m: m0 });
  const cells = monthGrid(ym.y, ym.m);
  const step = (n: number) => setYm(({ y, m }) => (m + n < 1 ? { y: y - 1, m: 12 } : m + n > 12 ? { y: y + 1, m: 1 } : { y, m: m + n }));
  const inRange = (k: string) => !!value.from && !!value.to && k >= value.from && k <= value.to;
  return (
    <View style={{ gap: 8 }} testID="lc-date-range">
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", justifyContent: "space-between" }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => step(-1)} hitSlop={8}>
          <Icon name="chevron-back" size={18} tone="secondary" />
        </Pressable>
        <AppText variant="label" weight="semibold" style={{ color: d.ink }}>{MONTHS[ym.m - 1]} {ym.y}</AppText>
        <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => step(1)} hitSlop={8}>
          <Icon name="chevron-forward" size={18} tone="secondary" />
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {WEEK.map((w, i) => (
          <View key={`w${i}`} style={{ width: `${100 / 7}%`, alignItems: "center", paddingVertical: 2 }}>
            <AppText variant="caption" style={{ color: d.muted }}>{w}</AppText>
          </View>
        ))}
        {cells.map((k, i) => {
          if (!k) return <View key={`e${i}`} style={{ width: `${100 / 7}%`, height: 36 }} />;
          const edge = k === value.from || k === value.to;
          const future = k > todayKey;
          return (
            <Pressable
              key={k}
              testID={`lc-day-${k}`}
              disabled={future}
              accessibilityRole="button"
              accessibilityState={{ selected: edge || inRange(k), disabled: future }}
              onPress={() => onChange(pickRange(value, k))}
              style={{ width: `${100 / 7}%`, height: 36, alignItems: "center", justifyContent: "center", backgroundColor: inRange(k) && !edge ? d.tealTint : "transparent" }}
            >
              <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: edge ? d.teal : "transparent" }}>
                <AppText variant="bodySmall" style={{ color: edge ? "#fff" : future ? d.muted : d.ink }}>{Number(k.slice(8))}</AppText>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
