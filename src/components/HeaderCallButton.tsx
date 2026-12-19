import React from "react";
import { Pressable, StyleProp, ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useRouter } from "expo-router";
import { useLanguage } from "../context/LanguageContext";
import Icon from "./Icon";

// Material Symbols "call" (outlined) on its native 0 -960 960 960 grid — the
// same icon family the redesign headers use for the bell / menu glyphs.
const CALL_PATH =
  "M798-120q-125 0-247-54.5T329-329Q229-429 174.5-551T120-798q0-18 12-30t30-12h162q14 0 25 9.5t13 22.5l26 140q2 16-1 27t-11 19l-97 98q20 37 47.5 71.5T387-386q31 31 65 57.5t72 48.5l94-94q9-9 23.5-13.5T670-390l138 28q14 4 23 14.5t9 23.5v162q0 18-12 30t-30 12ZM241-600l66-66-17-94h-89q5 41 14 81t26 79Zm358 358q39 17 79.5 27t81.5 13v-88l-94-19-67 67ZM241-600Zm358 358Z";

/**
 * Header entry point for the Calls History screen. Sits next to the bell icon
 * in every shared header (HomeHeader, TabHeader, AppHeader, Profile band).
 *
 *  - variant "material": 24px Material glyph, hitSlop 8 — matches the bell in
 *    the redesign headers (HomeHeader / TabHeader / Profile).
 *  - variant "ionicons": 22px Ionicons glyph — matches the bell in AppHeader.
 *
 * It pushes /call-history as a regular stack screen (not a tab), so the back
 * arrow there returns to whichever screen the person came from.
 */
export default function HeaderCallButton({
  color,
  variant = "material",
  style,
}: {
  color: string;
  variant?: "material" | "ionicons";
  style?: StyleProp<ViewStyle>;
}) {
  const router = useRouter();
  const { t } = useLanguage();
  return (
    <Pressable
      onPress={() => router.push("/call-history")}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={t("callHistoryTitle")}
      style={style}
    >
      {variant === "ionicons" ? (
        <Icon name="call-outline" size="medium" color={color} />
      ) : (
        <Svg width={24} height={24} viewBox="0 -960 960 960">
          <Path d={CALL_PATH} fill={color} />
        </Svg>
      )}
    </Pressable>
  );
}
