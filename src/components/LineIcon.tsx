// The app's line icons: one weight and one style, drawn on a 24 by 24 grid.
import React from "react";
import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useLanguage } from "../context/LanguageContext";

const LINES = {
  bell: "M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z M10 21h4",
  pin: "M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  drop: "M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3z",
  ambulance: "M3 7h11v10H3z M14 10h4l3 3v4h-7z M7 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z M17 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  hospital: "M5 21V4h14v17 M3 21h18 M12 7v6 M9 10h6 M10 21v-4h4v4",
  next: "M9 5l7 7-7 7",
  back: "M15 5l-7 7 7 7",
  plus: "M12 5v14 M5 12h14",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  list: "M6 3h12v18H6z M9 8h6 M9 12h6 M9 16h3",
  chat: "M4 5h16v11H9l-5 4z",
  person: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7",
  check: "M5 12.5l4.5 4.5L19 7.5",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M16.5 16.5L21 21",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2z",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M8.5 12l2.5 2.5 4.5-5",
  down: "M6 9l6 6 6-6",
  more: "M5 12h.01 M12 12h.01 M19 12h.01",
  form: "M6 3h8l4 4v14H6z M14 3v4h4",
  calendar: "M4 6h16v14H4z M4 10h16 M8 3v5 M16 3v5",
  close: "M6 6l12 12 M18 6L6 18",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5l3.5 2",
  warning: "M12 4l9 16H3z M12 10v4 M12 17h.01",
  stock: "M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8",
  camera: "M4 8h4l1.5-2.5h5L16 8h4v11H4z M12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z",
  menu: "M4 7h16 M4 12h16 M4 17h10",
  give: "M12 11s-4-2.4-4-5a2.2 2.2 0 0 1 4-1.3A2.2 2.2 0 0 1 16 6c0 2.6-4 5-4 5z M3 14h3l3-1h3.5a1.5 1.5 0 0 1 0 3H10 M12.5 16l5-2.5a1.6 1.6 0 0 1 1.6 2.7L13 20H6l-3-1",
  grid: "M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M16.5 13v7 M13 16.5h7",
  compass: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M15.500 8.500l-2 5-5 2 2-5z",
  filter: "M4 7h16 M7 12h10 M10 17h4",
  repeat: "M4 12a8 8 0 0 1 14-5l2 2 M20 4v5h-5 M20 12a8 8 0 0 1-14 5l-2-2 M4 20v-5h5",
  card: "M3 5h18v14H3z M7 10h5 M7 14h8",
  star: "M12 4l2.400 5 5.600.7-4 3.800 1 5.500-5-2.700L7 19l1-5.500-4-3.800L9.600 9z",
  siren: "M6 18v-5a6 6 0 0 1 12 0v5 M4 21h16v-3H4z M12 3V1.500 M4.500 6L3.500 5 M19.500 6l1-1",
  done: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M8 12.5l2.8 2.8L16 9.5",
  offline: "M3 9a13 13 0 0 1 18 0 M6.500 13a8 8 0 0 1 11 0 M12 18h.01 M4 3l16 18",
} as const;
export type LineIconName = keyof typeof LINES;

// These point along the line of reading, so they turn around in Urdu.
const TURNING: LineIconName[] = ["next", "back", "menu"];

export default function LineIcon({ name, size = 24, color, weight = 1.8 }: { name: LineIconName; size?: number; color: string; weight?: number }) {
  const { isRTL } = useLanguage();
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={isRTL && TURNING.includes(name) ? { transform: [{ scaleX: -1 }] } : undefined}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path d={LINES[name]} stroke={color} strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}
