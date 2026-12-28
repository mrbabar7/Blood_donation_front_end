// "How requests work" guide (board 23, UI/UX J.2). Eight screens: 1–6 for
// seekers, 7–8 for donors; each side can skip to its own. Opened from the Help
// Center, from a card's Help, and once from the first request sent or received.
import React, { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { BottomInset } from "../../src/components/StickyFooter";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AuthHeader } from "../../src/components/AuthKit";
import AppText from "../../src/components/AppText";
import LifecycleButton from "../../src/components/LifecycleButton";
import Icon from "../../src/components/Icon";
import { useDesign } from "../../src/theme/redesign";
import { useLanguage } from "../../src/context/LanguageContext";
import type { TranslationKey } from "../../src/i18n/translations";
import { boldParts, GUIDE_SCREENS, guideStart } from "../../src/utils/lifecycleGuide";

export default function HowRequestsWork() {
  const params = useLocalSearchParams<{ side?: string; screen?: string }>();
  const router = useRouter();
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";
  const [at, setAt] = useState(() => guideStart(params.side, params.screen));
  const screen = GUIDE_SCREENS[at];
  const last = at === GUIDE_SCREENS.length - 1;
  const close = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/home"));

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <AuthHeader title={tr("lc2GuideTitle")} onBack={close} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 20, paddingBottom: 32, gap: 18 }}>
        {/* Seeker / donor parts: each side can skip to its own. */}
        <View style={{ flexDirection: row, backgroundColor: d.segment, borderRadius: 12, padding: 4 }}>
          {(["seeker", "donor"] as const).map((side) => {
            const on = screen.side === side;
            return (
              <Pressable
                key={side}
                testID={`lc-guide-side-${side}`}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => setAt(guideStart(side))}
                style={{ flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: "center", backgroundColor: on ? d.surface : "transparent" }}
              >
                <AppText variant="label" weight={on ? "semibold" : "regular"} style={{ color: on ? d.ink : d.muted }}>
                  {tr(side === "seeker" ? "lc2GuideForSeekers" : "lc2GuideForDonors")}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <View style={{ backgroundColor: d.surface, borderRadius: 24, borderWidth: 1, borderColor: d.border, padding: 20, gap: 12, flexGrow: 1 }}>
          <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: screen.tint, alignItems: "center", justifyContent: "center", alignSelf: isRTL ? "flex-end" : "flex-start" }}>
            <Icon name={screen.icon as any} size={26} color={screen.color} />
          </View>
          <AppText variant="caption" weight="semibold" style={{ color: d.teal, textAlign: align }}>
            {tr("lc2GuideCount").replace("{n}", String(at + 1)).replace("{total}", String(GUIDE_SCREENS.length)).replace("{who}", tr(screen.who === "both" ? "lc2GuideForBoth" : screen.who === "seeker" ? "lc2GuideForSeekers" : "lc2GuideForDonors"))}
          </AppText>
          <AppText variant="h3" weight="semibold" style={{ color: d.ink, textAlign: align }} testID="lc-guide-title">
            {tr(screen.titleKey)}
          </AppText>
          <AppText variant="body" style={{ color: d.text2, textAlign: align, lineHeight: 22 }}>
            {boldParts(tr(screen.bodyKey)).map((p, i) => (p.bold ? <AppText key={i} variant="body" weight="bold" style={{ color: d.ink }}>{p.text}</AppText> : p.text))}
          </AppText>
        </View>

        {/* Progress dots */}
        <View style={{ flexDirection: row, justifyContent: "center", gap: 6 }}>
          {GUIDE_SCREENS.map((s, i) => (
            <View key={s.titleKey} style={{ width: i === at ? 16 : 6, height: 6, borderRadius: 3, backgroundColor: i === at ? d.teal : d.border }} />
          ))}
        </View>

        <View style={{ flexDirection: row, gap: 10 }}>
          {at > 0 ? <LifecycleButton label={tr("lc2GuideBack")} onPress={() => setAt(at - 1)} testID="lc-guide-back" style={{ flex: 1 }} /> : null}
          {last ? null : <LifecycleButton label={tr("lc2GuideSkip")} onPress={close} testID="lc-guide-skip" style={{ flex: 1 }} />}
          <LifecycleButton kind="primary" label={tr(last ? "lc2GuideDone" : "lc2GuideNext")} onPress={() => (last ? close() : setAt(at + 1))} testID="lc-guide-next" style={{ flex: 1 }} />
        </View>
        <BottomInset />
      </ScrollView>
    </View>
  );
}
