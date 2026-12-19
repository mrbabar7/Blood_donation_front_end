import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { textStyle } from "../theme/typography";
import Icon from "./Icon";
import { formatAvailabilityDate, remainingLabel } from "../utils/availabilityText";

// Two compact rows shared by the resting donor card and the resting donor
// profile, so the same wording / date format shows everywhere:
//   [calendar]  Available on: 03 Dec 2026
//   [clock]     Available in 42 days
// Either row is omitted when its data is missing (no blank placeholders).
export default function AvailabilitySummary({
  nextAvailableDate,
  daysRemaining,
  color,
}: {
  nextAvailableDate?: string | null;
  daysRemaining?: number;
  /** Text colour; defaults to the resting (warning) palette text. */
  color?: string;
}) {
  const d = useDesign();
  const { t, language, isRTL } = useLanguage();
  const rowDir = isRTL ? "row-reverse" : "row";
  const ink = color ?? d.warnText;

  const date = formatAvailabilityDate(nextAvailableDate, language === "ur" ? "ur-PK" : "en-GB");
  const rem = remainingLabel(nextAvailableDate, Date.now(), daysRemaining);
  const remText = rem.key === "availInDays" ? t("availInDays").replace("{n}", String(rem.n)) : t(rem.key);

  const row = (icon: "calendar-outline" | "time-outline", text: string) => (
    <View style={[styles.row, { flexDirection: rowDir }]}>
      <Icon name={icon} size="small" color={d.warnIcon} />
      <Text style={[styles.text, { color: ink, textAlign: isRTL ? "right" : "left" }, isRTL ? { marginRight: 8 } : { marginLeft: 8 }]}>{text}</Text>
    </View>
  );

  return (
    <View accessible accessibilityLabel={[date ? t("availOnDate").replace("{date}", date) : "", remText].filter(Boolean).join(", ")}>
      {date ? row("calendar-outline", t("availOnDate").replace("{date}", date)) : null}
      {row("time-outline", remText)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: "center", marginVertical: 2 },
  text: { ...textStyle("label", "medium"), flexShrink: 1 },
});
