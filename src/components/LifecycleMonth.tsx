// The month calendar of the new Request Lifecycle, in English and Urdu (Urdu runs
// right to left). It draws the days and moves between months; the caller says how
// each day looks and what a tap does. Used by the Appointment date (board 20, UI/UX
// I.1) and "Pick dates" of the Requests filter (G.4). Days are PKT, YYYY-MM-DD.
import React, { useState } from "react";
import { Pressable, View } from "react-native";
import AppText from "./AppText";
import Icon from "./Icon";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { monthGrid } from "../utils/lifecycleListModel";
import { lang, longDay, monthTitle, weekHeads } from "../utils/lifecycleTime";

export type DayLook = {
  selected?: boolean;
  /** Between the two ends of a range. */
  inRange?: boolean;
  /** Can't be tapped. */
  disabled?: boolean;
  /** Crossed out: the day is over. */
  crossed?: boolean;
  /** Can be tapped, but only to say why it can't be chosen. */
  muted?: boolean;
  /** Read out after the date. */
  note?: string;
};

const CELL = `${100 / 7}%` as const;

export default function LifecycleMonth({
  start,
  minMonth,
  maxMonth,
  dayLook,
  onDay,
  caption,
  testID,
  dayTestID,
  accent,
}: {
  /** The month shown first: any day of it. */
  start: string;
  /** First and last month that can be opened, as YYYY-MM. */
  minMonth?: string;
  maxMonth?: string;
  dayLook: (key: string) => DayLook;
  onDay: (key: string) => void;
  /** A short line under the month's name. */
  caption?: string;
  testID?: string;
  dayTestID: string;
  /** The colour of a chosen day, where it isn't the app's teal. */
  accent?: string;
}) {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const l = lang(language);
  const [month, setMonth] = useState(start.slice(0, 7));
  const [y, m] = month.split("-").map(Number);
  const row = isRTL ? "row-reverse" : "row";
  const step = (n: number) => setMonth(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7));
  const arrow = (n: -1 | 1) => {
    const off = n < 0 ? !!minMonth && month <= minMonth : !!maxMonth && month >= maxMonth;
    const back = isRTL ? n > 0 : n < 0;
    return (
      <Pressable
        testID={n < 0 ? "lc-month-prev" : "lc-month-next"}
        accessibilityRole="button"
        accessibilityLabel={t(n < 0 ? "lc2CalPrevious" : "lc2CalNext")}
        accessibilityState={{ disabled: off }}
        disabled={off}
        onPress={() => step(n)}
        style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: off ? 0.3 : 1 }}
      >
        <Icon name={back ? "chevron-back" : "chevron-forward"} size={20} tone="secondary" />
      </Pressable>
    );
  };

  return (
    <View style={{ gap: 4 }} testID={testID}>
      <View style={{ flexDirection: row, alignItems: "center", justifyContent: "space-between" }}>
        {arrow(-1)}
        <View style={{ alignItems: "center" }}>
          <AppText testID="lc-month-title" variant="body" weight="semibold" style={{ color: d.ink }}>{monthTitle(y, m, l)}</AppText>
          {caption ? <AppText variant="caption" style={{ color: d.muted }}>{caption}</AppText> : null}
        </View>
        {arrow(1)}
      </View>
      <View style={{ flexDirection: row, flexWrap: "wrap" }}>
        {weekHeads(l).map((w) => (
          <View key={w} style={{ width: CELL, alignItems: "center", paddingVertical: 2 }}>
            <AppText variant="caption" numberOfLines={1} style={{ color: d.muted }}>{w}</AppText>
          </View>
        ))}
        {monthGrid(y, m).map((k, i) => {
          if (!k) return <View key={`e${i}`} style={{ width: CELL, height: 44 }} />;
          const look = dayLook(k);
          return (
            <Pressable
              key={k}
              testID={`${dayTestID}-${k}`}
              disabled={look.disabled}
              accessibilityRole="button"
              accessibilityLabel={[longDay(k, l), look.note].filter(Boolean).join(", ")}
              accessibilityState={{ selected: !!(look.selected || look.inRange), disabled: !!look.disabled }}
              onPress={() => onDay(k)}
              style={{ width: CELL, height: 44, alignItems: "center", justifyContent: "center", backgroundColor: look.inRange && !look.selected ? d.tealTint : "transparent" }}
            >
              <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: look.selected ? accent ?? d.teal : "transparent" }}>
                <AppText
                  variant="body"
                  weight={look.selected ? "semibold" : "regular"}
                  style={{
                    color: look.selected ? "#fff" : look.disabled || look.muted ? d.muted : d.ink,
                    opacity: look.disabled ? 0.55 : 1,
                    textDecorationLine: look.crossed ? "line-through" : "none",
                  }}
                >
                  {Number(k.slice(8))}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
