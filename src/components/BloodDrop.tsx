import React from "react";
import { View, Text } from "react-native";
import Svg, { Path, Defs, LinearGradient as SvgGradient, Stop } from "react-native-svg";
import { textStyle } from "../theme/typography";

// Red blood drop with a label (blood group) inside — used on the Home hero cards.
export default function BloodDrop({ label, width = 78, fontScale = 1 }: { label?: string; width?: number; fontScale?: number }) {
  const h = Math.round(width * 1.18);
  return (
    <View style={{ width, height: h, alignItems: "center", justifyContent: "center" }}>
      <Svg width={width} height={h} viewBox="0 0 78 92" style={{ position: "absolute" }}>
        <Defs>
          <SvgGradient id="dropG" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#F75D73" />
            <Stop offset="1" stopColor="#D2405D" />
          </SvgGradient>
        </Defs>
        <Path d="M39 4 C39 4 8 38 8 58 a31 31 0 0 0 62 0 C70 38 39 4 39 4 Z" fill="url(#dropG)" />
        <Path d="M22 52 C22 42 28 34 33 28" stroke="rgba(255,255,255,0.45)" strokeWidth={4} strokeLinecap="round" fill="none" />
      </Svg>
      {!!label && <Text style={{ ...textStyle("h3", "bold", "mono"), fontSize: Math.round(18 * fontScale), color: "#FFFFFF", marginTop: Math.round(width * 0.25) }}>{label}</Text>}
    </View>
  );
}
