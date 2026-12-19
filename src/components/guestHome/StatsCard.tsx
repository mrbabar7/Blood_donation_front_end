// Trust stats card that overlaps the bottom of the hero. Numbers come from the real /stats call:
// shimmer while loading, then a count-up. A missing / zero figure shows an em-dash (never
// "undefined" or "0 min"), the same empty marker the rest of the app uses.
import React from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { F } from "../../theme/fonts";
import { useDesign } from "../../theme/redesign";
import { useLanguage } from "../../context/LanguageContext";
import GradientTile from "../GradientTile";
import Icon from "../Icon";
import type { GuestStats } from "../../hooks/useGuestHomeData";
import CountUp from "./CountUp";
import ShimmerBox from "./ShimmerBox";

export default function StatsCard({ stats }: { stats: GuestStats }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const loading = !stats.loaded;
  const shimmer = d.dark ? "#27403C" : "#E6EEEB";

  const items: { key: string; kind: "teal" | "red" | "indigo"; icon: any; value: number; label: string; format?: (n: number) => string }[] = [
    { key: "donors", kind: "teal", icon: "people", value: stats.totalDonors, label: t("activeDonorsStat") },
    { key: "lives", kind: "red", icon: "heart", value: stats.livesSupported, label: t("livesSavedStat") },
    {
      key: "match",
      kind: "indigo",
      icon: "flash",
      value: stats.avgMatchMinutes,
      label: t("avgMatchTimeStat"),
      format: (n) => t("avgMatchTimeValueTemplate").replace("{n}", String(n)),
    },
  ];

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: d.surface, borderColor: d.dark ? d.border : "#E3EEEA", flexDirection: isRTL ? "row-reverse" : "row" },
        Platform.OS === "ios"
          ? { shadowColor: "#0A3C32", shadowOpacity: d.dark ? 0.5 : 0.16, shadowRadius: 15, shadowOffset: { width: 0, height: 14 } }
          : { elevation: 6, shadowColor: "#0A3C32" },
      ]}
    >
      {items.map((it, i) => (
        <View key={it.key} style={styles.cell} accessible accessibilityLabel={`${it.label}: ${it.value > 0 ? (it.format ? it.format(it.value) : it.value.toLocaleString()) : "—"}`}>
          {i > 0 ? <View style={[styles.divider, { backgroundColor: d.divider }, isRTL ? { right: 0 } : { left: 0 }]} /> : null}
          <View style={{ marginBottom: 7 }}>
            <GradientTile kind={it.kind} size={34}>
              <Icon name={it.icon} size={18} color="#FFFFFF" />
            </GradientTile>
          </View>
          {loading ? (
            <ShimmerBox width={56} height={22} radius={8} color={shimmer} />
          ) : it.value > 0 ? (
            <CountUp value={it.value} format={it.format} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.value, { color: d.ink }]} />
          ) : (
            <Text style={[styles.value, { color: d.ink }]}>—</Text>
          )}
          <Text numberOfLines={2} style={[styles.label, { color: d.muted }]}>
            {it.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 18, marginTop: -50, borderRadius: 26, borderWidth: 1, paddingVertical: 14, paddingHorizontal: 8, zIndex: 3 },
  cell: { flex: 1, alignItems: "center", paddingHorizontal: 4, justifyContent: "flex-start" },
  divider: { position: "absolute", top: 8, bottom: 8, width: 1 },
  value: { fontFamily: F.displayBold, fontSize: 19, letterSpacing: -0.4, minHeight: 24, textAlign: "center", includeFontPadding: false },
  label: { fontFamily: F.sansSemi, fontSize: 10.5, marginTop: 2, textAlign: "center" },
});
