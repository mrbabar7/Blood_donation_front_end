// "Become a donor in four minutes" card: indigo -> teal gradient, a 4-minute progress ring that fills
// when the card scrolls into view, a faint blood-drop watermark and the red call-to-action
// (a soft pulse draws the eye to it).
import React, { useContext } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Path, Text as SvgText } from "react-native-svg";
import { F } from "../../theme/fonts";
import { useLanguage } from "../../context/LanguageContext";
import Icon from "../Icon";
import Chunky from "./Chunky";
import { EASE_OUT, RevealShownCtx, useLoop } from "./motion";

const DROP = "M480 880C388.7 880 312.5 848.7 251.5 786C190.5 723.3 160 645.3 160 552C160 485.3 186.5 412.8 239.5 334.5C292.5 256.2 372.7 171.3 480 80C587.3 171.3 667.5 256.2 720.5 334.5C773.5 412.8 800 485.3 800 552C800 645.3 769.5 723.3 708.5 786C647.5 848.7 571.3 880 480 880ZM480 820C554.7 820 616.7 794.5 666 743.5C715.3 692.5 740 628.7 740 552C740 499.3 717.8 439.5 673.5 372.5C629.2 305.5 564.7 234.7 480 160C395.3 234.7 330.8 305.5 286.5 372.5C242.2 439.5 220 499.3 220 552C220 628.7 244.7 692.5 294 743.5C343.3 794.5 405.3 820 480 820ZM360 700L600 700L600 640L360 640L360 700ZM450 600L510 600L510 510L600 510L600 450L510 450L510 360L450 360L450 450L360 450L360 510L450 510L450 600Z";
const RING_C = 175.9; // 2 * PI * 28
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function Ring({ unit }: { unit: string }) {
  const shown = useContext(RevealShownCtx);
  const reduce = useReducedMotion();
  const fallback = useSharedValue(1);
  const reveal = shown ?? fallback;
  const prog = useSharedValue(reduce ? 1 : 0);
  useAnimatedReaction(
    () => reveal.value > 0.3,
    (go, prev) => {
      if (go && !prev && !reduce) prog.value = withDelay(300, withTiming(1, { duration: 1600, easing: EASE_OUT }));
    }
  );
  const props = useAnimatedProps(() => ({ strokeDashoffset: RING_C - (RING_C - 44) * prog.value }));
  return (
    <Svg width={64} height={64} viewBox="0 0 64 64">
      <Circle cx={32} cy={32} r={28} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth={5} />
      <AnimatedCircle
        cx={32}
        cy={32}
        r={28}
        fill="none"
        stroke="#fff"
        strokeWidth={5}
        strokeLinecap="round"
        strokeDasharray={`${RING_C} ${RING_C}`}
        transform="rotate(-90 32 32)"
        animatedProps={props}
      />
      <SvgText x={32} y={35} textAnchor="middle" fontSize={15} fontFamily={F.displayBold} fill="#fff">
        4
      </SvgText>
      <SvgText x={32} y={46} textAnchor="middle" fontSize={8} fontFamily={F.sansBold} fill="#fff" fillOpacity={0.85}>
        {unit}
      </SvgText>
    </Svg>
  );
}

export default function DonorCta({ onGetStarted }: { onGetStarted: () => void }) {
  const { t, isRTL } = useLanguage();
  const pulse = useLoop(2400);
  const glow = useAnimatedStyle(() => {
    const p = Math.min(pulse.value / 0.7, 1);
    return { opacity: pulse.value < 0.7 ? 0.55 * (1 - p) : 0, transform: [{ scaleX: 1 + 0.09 * p }, { scaleY: 1 + 0.5 * p }] };
  });
  const align = isRTL ? ("right" as const) : ("left" as const);
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);
  // "min" / "منٹ" taken from the existing "{n} min" string so it follows the language
  const unit = t("avgMatchTimeValueTemplate").replace("{n}", "").trim();

  const features: { key: "becomeDonorFeature1" | "becomeDonorFeature2" | "becomeDonorFeature3"; icon: any; stroke: number }[] = [
    { key: "becomeDonorFeature1", icon: "shield-checkmark-outline", stroke: 1.8 },
    { key: "becomeDonorFeature2", icon: "checkmark", stroke: 2.2 },
    { key: "becomeDonorFeature3", icon: "flash-outline", stroke: 1.8 },
  ];

  return (
    <View
      style={[
        styles.card,
        Platform.OS === "ios" ? { shadowColor: "#37468C", shadowOpacity: 0.35, shadowRadius: 17, shadowOffset: { width: 0, height: 18 } } : { elevation: 8, shadowColor: "#37468C" },
      ]}
    >
      <View style={styles.clip}>
        <LinearGradient colors={["#37468C", "#2A6A9E", "#0A7A66"]} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <Svg width={150} height={150} viewBox="0 0 960 960" style={[styles.watermark, isRTL ? { left: -20 } : { right: -20 }]} pointerEvents="none">
          <Path d={DROP} fill="#fff" fillOpacity={0.1} />
        </Svg>
        <View style={[styles.ring, isRTL ? { left: 16 } : { right: 16 }]} pointerEvents="none">
          <Ring unit={unit} />
        </View>
        <View style={styles.tile}>
          <Icon name="heart-outline" size={22} color="#FFFFFF" />
        </View>
        <Text accessibilityRole="header" style={[styles.title, isRTL ? styles.titleRTL : null, { textAlign: align }]}>
          {t("becomeDonorHeadline")}
        </Text>
        {features.map((f) => (
          <View key={f.key} style={[styles.feature, { flexDirection: rowDir }]}>
            <Icon name={f.icon} size={20} color="#FFFFFF" />
            <Text style={[styles.featureText, { textAlign: align }, isRTL ? { marginRight: 10 } : { marginLeft: 10 }]}>{t(f.key)}</Text>
          </View>
        ))}
        <View style={{ marginTop: 8 }}>
          <Animated.View pointerEvents="none" style={[styles.glow, glow]} />
          <Chunky variant="red" height={52} onPress={onGetStarted} accessibilityLabel={t("getStartedAction")}>
            <Text style={styles.btnText}>{t("getStartedAction")}</Text>
          </Chunky>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 18, marginTop: 26, borderRadius: 30 },
  clip: { borderRadius: 30, overflow: "hidden", paddingTop: 20, paddingHorizontal: 18, paddingBottom: 20 },
  watermark: { position: "absolute", bottom: 30 },
  ring: { position: "absolute", top: 16, width: 64, height: 64 },
  tile: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.4)",
    alignSelf: "flex-start",
  },
  title: { fontFamily: F.displayBold, fontSize: 22, lineHeight: 25, color: "#fff", marginTop: 14, marginBottom: 14, maxWidth: 230 },
  titleRTL: { fontFamily: F.sansXBold, fontSize: 21, lineHeight: 36, alignSelf: "stretch" },
  feature: { alignItems: "center", marginBottom: 10, opacity: 0.95 },
  featureText: { flex: 1, fontFamily: F.sans, fontSize: 13.5, lineHeight: 19, color: "#fff" },
  glow: { position: "absolute", left: 0, right: 0, top: 0, height: 52, borderRadius: 15, backgroundColor: "rgba(255,100,120,0.55)" },
  btnText: { fontFamily: F.sansXBold, fontSize: 15.5, color: "#fff", includeFontPadding: false },
});
