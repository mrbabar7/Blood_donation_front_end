// "Request sent": shown once above the request that a send created. It says who was asked,
// what happens next and what the seeker can do now; the request below is the live card.
import React, { useEffect, useRef } from "react";
import { Animated, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import AppText from "./AppText";
import Icon from "./Icon";
import LifecycleButton from "./LifecycleButton";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { useReduceMotion } from "../hooks/useReduceMotion";
import type { TranslationKey } from "../i18n/translations";
import { METHOD_LOOK, type StartMethod } from "../utils/lifecycleStartMethod";

export default function LifecycleSentBanner({ method, asked, name, skipped = 0, open = 0, onClose }: {
  method: StartMethod;
  /** How many donors were asked. */
  asked: number;
  /** The donor's name when only one was asked. */
  name?: string;
  /** Chosen donors who could not be asked. */
  skipped?: number;
  /** Units that still need a donor. */
  open?: number;
  onClose: () => void;
}) {
  const d = useDesign();
  const router = useRouter();
  const { t, isRTL } = useLanguage();
  const still = useReduceMotion();
  const tr = (k: string, vars: Record<string, string | number> = {}) =>
    Object.entries(vars).reduce((s, [v, x]) => s.split(`{${v}}`).join(String(x)), t(k as TranslationKey));
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) pop.setValue(1);
    else Animated.spring(pop, { toValue: 1, friction: 6, tension: 90, useNativeDriver: true }).start();
  }, [pop, still]);
  const lines = [
    t("sentNext"),
    asked > 1 && method === "simple" ? t("sentSameUnit") : "",
    open ? (open === 1 ? t("sentOpenOne") : tr("sentOpenN", { n: open })) : "",
    skipped ? (skipped === 1 ? t("sentSkippedOne") : tr("sentSkippedN", { n: skipped })) : "",
  ].filter(Boolean);
  return (
    <View testID="lc-sent" accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ backgroundColor: d.okBg, borderWidth: 1, borderColor: d.okBorder, borderRadius: 20, padding: 14, gap: 12 }}>
      <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
        <Animated.View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: d.teal, alignItems: "center", justifyContent: "center", transform: [{ scale: pop }] }}>
          <Icon symbol="check" size={24} color={d.onTeal} />
        </Animated.View>
        <View style={{ flex: 1 }}>
          <AppText variant="h3" weight="bold" style={{ color: d.okText, textAlign: align }}>{tr("sentTypeTitle", { type: tr(METHOD_LOOK[method].name) })}</AppText>
          <AppText testID="lc-sent-who" variant="bodySmall" style={{ color: d.okText, textAlign: align }}>{asked === 1 ? tr("sentToOne", { name: name || t("lc2Donor") }) : tr("sentToN", { n: asked })}</AppText>
        </View>
        <Pressable testID="lc-sent-close" accessibilityRole="button" accessibilityLabel={t("closeLabel")} hitSlop={6} onPress={onClose} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
          <Icon symbol="close" size={18} color={d.okText} />
        </Pressable>
      </View>
      {lines.map((x) => <AppText key={x} variant="bodySmall" style={{ color: d.okText, textAlign: align }}>{x}</AppText>)}
      <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
        <LifecycleButton testID="lc-sent-requests" label={t("sentMyRequests")} onPress={() => router.navigate("/(tabs)/requests")} style={{ flexGrow: 1, flexBasis: "40%" }} />
        <LifecycleButton testID="lc-sent-home" label={t("sentHome")} onPress={() => router.navigate("/(tabs)/home")} style={{ flexGrow: 1, flexBasis: "40%" }} />
      </View>
      <Pressable testID="lc-sent-guide" accessibilityRole="button" hitSlop={10} onPress={() => router.push({ pathname: "/lifecycle/guide", params: { side: "seeker" } } as any)}>
        <AppText variant="label" weight="bold" style={{ color: d.teal, textAlign: "center" }}>{t("lc2GuideTitle")}</AppText>
      </Pressable>
    </View>
  );
}
