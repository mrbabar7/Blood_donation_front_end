// Seeker Home "Start a request" (UI/UX A, board 03): each row opens that type's own
// workflow, which asks for the blood group, the place and the donors itself.
import React from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { HomeTitle } from "./HomeKit";
import LifecycleMethodCard from "./LifecycleMethodCard";
import { useLanguage } from "../context/LanguageContext";
import { START_METHODS } from "../utils/lifecycleStartMethod";

export default function LifecycleStartRequest() {
  const router = useRouter();
  const { t } = useLanguage();
  return (
    <View testID="lc-start-request" style={{ gap: 8 }}>
      <HomeTitle title={t("lc2StartRequest")} hint={t("homeStartHint")} />
      {START_METHODS.map((m) => (
        <LifecycleMethodCard key={m} method={m} testID={`lc-start-${m}`} onPress={() => router.push({ pathname: "/lifecycle/new", params: { method: m } } as any)} />
      ))}
    </View>
  );
}
