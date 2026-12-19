import React, { useState } from "react";
import { View, Text, StyleSheet, LayoutChangeEvent } from "react-native";
import Svg, { Line, Circle } from "react-native-svg";
import { useDesign } from "../theme/redesign";
import { textStyle } from "../theme/typography";
import { cardDepth } from "../theme/depth";
import { getInitials } from "../utils/initials";

type RadarDonor = { _id: string; fullName: string; distanceKm?: number | null; distanceBand?: string | null };

// Nearby-donors preview under the results heading (design): a soft street grid, dashed distance
// rings around "you", and up to three donor markers (initials + distance). Purely visual; the
// tappable list below is unchanged.
// Each marker sits on its own bearing; how far it is from "you" follows its real distance.
const SLOTS = [
  { angle: -140, kind: "teal" as const },
  { angle: -62, kind: "amber" as const },
  { angle: 38, kind: "gray" as const },
];
const HEIGHT = 250;

export default function NearbyRadar({ donors }: { donors: RadarDonor[] }) {
  const d = useDesign();
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const cx = w / 2;
  const cy = HEIGHT * 0.5;
  const road = d.dark ? "#1B2A28" : "#DDECE7";
  const ring = d.dark ? "#2F403D" : "#BFD8D0";
  const fill = (k: "teal" | "amber" | "gray") =>
    k === "teal" ? d.logoBottom : k === "amber" ? "#F2B24A" : d.dark ? "#6B7B78" : "#8FA09C";
  return (
    <View style={[styles.shadow, cardDepth(d.dark, 1)]}>
    <View
      onLayout={onLayout}
      accessibilityRole="image"
      accessibilityLabel="Nearby donors"
      style={[styles.box, { backgroundColor: d.dark ? "#0E1918" : "#EEF7F4", borderColor: d.dark ? d.border : "#E3EEEA" }]}
    >
      {w > 0 && (
        <Svg width={w} height={HEIGHT} style={StyleSheet.absoluteFill}>
          <Line x1={0} y1={HEIGHT * 0.3} x2={w} y2={HEIGHT * 0.26} stroke={road} strokeWidth={14} />
          <Line x1={0} y1={HEIGHT * 0.58} x2={w} y2={HEIGHT * 0.62} stroke={road} strokeWidth={14} />
          <Line x1={0} y1={HEIGHT * 0.84} x2={w} y2={HEIGHT * 0.8} stroke={road} strokeWidth={10} />
          <Line x1={w * 0.2} y1={0} x2={w * 0.24} y2={HEIGHT} stroke={road} strokeWidth={12} />
          <Line x1={w * 0.6} y1={0} x2={w * 0.56} y2={HEIGHT} stroke={road} strokeWidth={12} />
          <Circle cx={cx} cy={cy} r={HEIGHT * 0.2} stroke={ring} strokeWidth={1.2} strokeDasharray="4 4" fill="none" />
          <Circle cx={cx} cy={cy} r={HEIGHT * 0.38} stroke={ring} strokeWidth={1.2} strokeDasharray="4 4" fill="none" />
          <Circle cx={cx} cy={cy} r={16} fill={d.indigo + "33"} />
          <Circle cx={cx} cy={cy} r={8} fill="#FFFFFF" stroke={d.indigo} strokeWidth={4} />
        </Svg>
      )}
      {w > 0 &&
        donors.slice(0, SLOTS.length).map((x, i) => {
          const s = SLOTS[i];
          const label = x.distanceKm != null ? `${x.distanceKm} km` : x.distanceBand ? `≈ ${x.distanceBand}` : "";
          const maxKm = Math.max(1, ...donors.slice(0, SLOTS.length).map((y) => Number(y.distanceKm ?? 0)));
          const frac = x.distanceKm != null ? Math.min(1, Number(x.distanceKm) / maxKm) : 0.6;
          const R = Math.min(w / 2 - 36, HEIGHT / 2 - 34) ;
          const r = R * (0.45 + 0.55 * frac);
          const rad = (s.angle * Math.PI) / 180;
          const mx = cx + r * Math.cos(rad) * 1.15;
          const my = cy + r * Math.sin(rad);
          return (
            <View key={x._id} style={{ position: "absolute", left: mx - 24, top: my - 17, width: 48, alignItems: "center" }}>
              <View style={[styles.marker, { backgroundColor: fill(s.kind) }]}>
                <Text style={styles.markerText}>{getInitials(x.fullName)}</Text>
              </View>
              {!!label && <Text numberOfLines={1} style={[styles.label, { color: d.ink }]}>{label}</Text>}
            </View>
          );
        })}
    </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { borderRadius: 24, marginBottom: 14, backgroundColor: "transparent" },
  box: { height: HEIGHT, borderRadius: 24, borderWidth: 1, overflow: "hidden" },
  marker: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#FFFFFF" },
  markerText: { ...textStyle("bodySmall", "bold"), color: "#FFFFFF", fontSize: 11 },
  label: { ...textStyle("bodySmall", "bold"), fontSize: 11, marginTop: 3 },
});
