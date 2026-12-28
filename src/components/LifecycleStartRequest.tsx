// Seeker Home "Start a request" (UI/UX A, board 03): each tile opens that type's own
// workflow, which asks for the blood group, the place and the donors itself.
import React from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import AppText from "./AppText";
import { HomeTitle } from "./HomeKit";
import LineIcon, { type LineIconName } from "./LineIcon";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import { METHOD_LOOK, START_METHODS, type StartMethod } from "../utils/lifecycleStartMethod";

const ICONS: Record<StartMethod, LineIconName> = { simple: "drop", streak: "repeat", appointment: "calendar" };

export default function LifecycleStartRequest() {
  const d = useDesign();
  const router = useRouter();
  const { t, isRTL } = useLanguage();
  return (
    <View testID="lc-start-request">
      <HomeTitle title={t("lc2StartRequest")} hint={t("homeStartHint")} />
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8 }}>
        {START_METHODS.map((m) => (
          <Pressable
            key={m}
            testID={`lc-start-${m}`}
            onPress={() => router.push({ pathname: "/lifecycle/new", params: { method: m } } as any)}
            accessibilityRole="button"
            accessibilityLabel={t(METHOD_LOOK[m].name as TranslationKey)}
            accessibilityHint={t(METHOD_LOOK[m].short as TranslationKey)}
            style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 84, borderRadius: 18, borderWidth: 1, borderColor: d.border, backgroundColor: pressed ? d.tealTint : d.surface, alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 4, paddingVertical: 10 })}
          >
            <LineIcon name={ICONS[m]} color={d.teal} />
            <AppText variant="label" weight="bold" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.2} style={{ color: d.ink, textAlign: "center" }}>{t(METHOD_LOOK[m].title as TranslationKey)}</AppText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
