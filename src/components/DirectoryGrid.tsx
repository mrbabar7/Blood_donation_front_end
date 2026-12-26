// "Other services" on both Homes: the three directories side by side in one card.
import React from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import AppText from "./AppText";
import { HomeIcon, HomePanel, HomeTitle } from "./HomeKit";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";

export type DirType = "bloodbanks" | "hospitals" | "ambulances";
export const DIRECTORY_TYPES: DirType[] = ["bloodbanks", "hospitals", "ambulances"];

export default function DirectoryGrid() {
  const d = useDesign();
  const router = useRouter();
  const { t, isRTL } = useLanguage();
  const look = {
    bloodbanks: { title: t("orgTypeBloodbanks"), sub: t("orgDescBloodbanks"), icon: { symbol: "bloodtype" as const }, bg: d.redTint, fg: d.red },
    hospitals: { title: t("orgTypeHospitals"), sub: t("orgDescHospitals"), icon: { name: "medkit-outline" as const }, bg: d.tealTint, fg: d.teal },
    ambulances: { title: t("orgTypeAmbulances"), sub: t("orgDescAmbulances"), icon: { name: "car-outline" as const }, bg: d.amberTint, fg: d.amber },
  };
  return (
    <View>
      <HomeTitle title={t("directoriesLabel")} />
      <HomePanel style={{ flexDirection: isRTL ? "row-reverse" : "row", padding: 6 }}>
        {DIRECTORY_TYPES.map((type) => (
          <Pressable
            key={type}
            testID={`home-dir-${type}`}
            onPress={() => router.push({ pathname: "/directory/[type]", params: { type } })}
            accessibilityRole="button"
            accessibilityLabel={look[type].title}
            accessibilityHint={look[type].sub}
            style={({ pressed }) => ({ flex: 1, alignItems: "center", gap: 8, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 14, backgroundColor: pressed ? d.segment : "transparent" })}
          >
            <HomeIcon icon={look[type].icon} bg={look[type].bg} fg={look[type].fg} size={44} />
            <AppText variant="caption" weight="semibold" maxFontSizeMultiplier={1.2} style={{ color: d.ink, textAlign: "center" }}>{look[type].title}</AppText>
          </Pressable>
        ))}
      </HomePanel>
    </View>
  );
}
