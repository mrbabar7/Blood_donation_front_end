// Seeker Home "Start a request" (UI/UX A, board 03): each row opens that type's own
// workflow, which asks for the blood group, the place and the donors itself.
import React from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import AppText from "./AppText";
import LifecycleMethodCard from "./LifecycleMethodCard";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { START_METHODS } from "../utils/lifecycleStartMethod";

export default function LifecycleStartRequest() {
  const d = useDesign();
  const router = useRouter();
  const { t, isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  return (
    <View testID="lc-start-request" style={{ gap: 10, marginBottom: 18 }}>
      <View>
        <AppText variant="h3" weight="bold" accessibilityRole="header" style={{ color: d.ink, textAlign: align }}>{t("lc2StartRequest")}</AppText>
        <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{t("homeStartHint")}</AppText>
      </View>
      {START_METHODS.map((m) => (
        <LifecycleMethodCard key={m} method={m} testID={`lc-start-${m}`} onPress={() => router.push({ pathname: "/lifecycle/new", params: { method: m } } as any)} />
      ))}
    </View>
  );
}
