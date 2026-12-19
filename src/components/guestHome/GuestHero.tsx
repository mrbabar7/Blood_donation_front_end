// Guest Home hero: green gradient with dot texture, a slow ECG line, floating drops (all of it drifts
// at 30% of the scroll speed), the live-donors pill, the headline, and the two big role tiles.
// Seeker = live radar with donor markers, Donor = beating heart.
import React, { memo } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { interpolate, useAnimatedProps, useAnimatedStyle } from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient as SvgLinearGradient, Mask, Path, Pattern, RadialGradient, Rect, Stop } from "react-native-svg";
import { F } from "../../theme/fonts";
import { useLanguage } from "../../context/LanguageContext";
import CountUp from "./CountUp";
import ShimmerBox from "./ShimmerBox";
import { EASE_SIN, useLoop } from "./motion";

const ECG = "M0 45H110L124 45L134 20L146 72L160 8L176 82L188 45H214L224 36L236 45H360";
const ECG_LEN = 562.9;
const AnimatedPath = Animated.createAnimatedComponent(Path);

// ---------------------------------------------------------------- background decor
const DROPS: { left: number; top: number; size: number; color: string; right?: boolean; phase: number }[] = [
  { left: 300, top: 110, size: 12, color: "rgba(255,255,255,0.25)", phase: 0 },
  { left: 26, top: 238, size: 9, color: "rgba(255,255,255,0.25)", phase: 0.4 },
  { left: 324, top: 300, size: 8, color: "rgba(255,120,135,0.6)", phase: 0.7 },
];

function FloatingDrop({ d, topInset, width }: { d: (typeof DROPS)[number]; topInset: number; width: number }) {
  const v = useLoop(5000, { easing: EASE_SIN, pingPong: true, delay: d.phase * 1000 });
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: -8 * v.value }, { rotate: "-45deg" }] }));
  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left: (d.left / 360) * width,
          top: d.top + topInset - 10,
          width: d.size,
          height: d.size,
          backgroundColor: d.color,
          borderTopLeftRadius: 0,
          borderTopRightRadius: d.size / 2,
          borderBottomLeftRadius: d.size / 2,
          borderBottomRightRadius: d.size / 2,
        },
        style,
      ]}
    />
  );
}

function EcgLine({ top }: { top: number }) {
  const run = useLoop(3200);
  const props = useAnimatedProps(() => ({ strokeDashoffset: ECG_LEN * (1 - run.value) }));
  const dash = `${ECG_LEN * 0.16} ${ECG_LEN * 0.84}`;
  return (
    <Svg width="100%" height={56} viewBox="0 0 360 90" preserveAspectRatio="none" style={{ position: "absolute", left: 0, top, opacity: 0.85 }}>
      <Path d={ECG} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth={2} />
      <AnimatedPath d={ECG} fill="none" stroke="#6CF0D2" strokeOpacity={0.35} strokeWidth={7} strokeLinecap="round" strokeDasharray={dash} animatedProps={props} />
      <AnimatedPath d={ECG} fill="none" stroke="#9FF6E0" strokeWidth={2.5} strokeLinecap="round" strokeDasharray={dash} animatedProps={props} />
    </Svg>
  );
}

const HeroDecor = memo(function HeroDecor({ scrollY, topInset, width }: { scrollY: SharedValue<number>; topInset: number; width: number }) {
  const parallax = useAnimatedStyle(() => ({ transform: [{ translateY: Math.max(0, scrollY.value) * 0.3 }] }));
  return (
    <>
      <LinearGradient colors={["#0A7A66", "#075A4B"]} start={{ x: 0.45, y: 0 }} end={{ x: 0.55, y: 1 }} style={StyleSheet.absoluteFill} />
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="gh-indigo" cx="1" cy="0" rx="1.2" ry="0.7" fx="1" fy="0">
            <Stop offset="0" stopColor="#37468C" stopOpacity={1} />
            <Stop offset="0.6" stopColor="#37468C" stopOpacity={0} />
          </RadialGradient>
          <Pattern id="gh-dots" width="20" height="20" patternUnits="userSpaceOnUse">
            <Circle cx="10" cy="10" r="1" fill="#fff" fillOpacity={0.14} />
          </Pattern>
          <SvgLinearGradient id="gh-fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#fff" />
            <Stop offset="0.75" stopColor="#000" />
          </SvgLinearGradient>
          <Mask id="gh-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#gh-fade)" />
          </Mask>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#gh-indigo)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#gh-dots)" mask="url(#gh-mask)" />
      </Svg>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, parallax]}>
        <EcgLine top={topInset + 68} />
        {DROPS.map((d, i) => (
          <FloatingDrop key={i} d={d} topInset={topInset} width={width} />
        ))}
      </Animated.View>
    </>
  );
});

// ---------------------------------------------------------------- live pill
function LivePill({ liveCount, shimmer }: { liveCount: number | null; shimmer: string }) {
  const { t, isRTL } = useLanguage();
  const pulse = useLoop(1800);
  const ring = useAnimatedStyle(() => {
    const p = Math.min(pulse.value / 0.7, 1);
    return { opacity: pulse.value < 0.7 ? 0.7 * (1 - p) : 0, transform: [{ scale: 1 + p * 2.25 }] };
  });
  if (liveCount === null) return <ShimmerBox width={200} height={30} radius={20} color={shimmer} />;
  if (liveCount <= 0) return null;
  return (
    <View style={[styles.live, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
      <View style={[styles.liveDotWrap, isRTL ? { marginLeft: 8 } : { marginRight: 8 }]}>
        <Animated.View style={[styles.liveRing, ring]} />
        <View style={styles.liveDot} />
      </View>
      <CountUp
        value={liveCount}
        format={(n) => t("guestLiveBadge").replace("{n}", n.toLocaleString())}
        numberOfLines={1}
        style={[styles.liveText, isRTL ? null : { letterSpacing: 1.1 }]}
      />
    </View>
  );
}

// ---------------------------------------------------------------- role tile scenes
const WEDGES: [string, number][] = [
  ["M42 42L5.63 63.00A42 42 0 0 1 0.00 42.00Z", 0.08],
  ["M42 42L0.00 42.00A42 42 0 0 1 5.63 21.00Z", 0.2],
  ["M42 42L5.63 21.00A42 42 0 0 1 21.00 5.63Z", 0.35],
  ["M42 42L21.00 5.63A42 42 0 0 1 42.00 0.00Z", 0.55],
];

function Blip({ left, top, color, label, delay, pop }: { left: number; top: number; color: string; label: string; delay: number; pop: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const phase = (pop.value - delay / 3.6 + 1) % 1;
    return { transform: [{ scale: interpolate(phase, [0, 0.12, 0.22, 0.28, 0.88, 1], [0, 0, 1.2, 1, 1, 0]) }] };
  });
  return (
    <Animated.View style={[styles.blip, { left, top, backgroundColor: color }, style]}>
      <Text style={styles.blipText}>{label}</Text>
    </Animated.View>
  );
}

function RadarScene() {
  const spin = useLoop(2800);
  const pop = useLoop(3600);
  const spinStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value * 360}deg` }] }));
  return (
    <View style={{ width: 84, height: 84 }}>
      <Svg width={84} height={84} viewBox="0 0 84 84" style={StyleSheet.absoluteFill}>
        <Circle cx={42} cy={42} r={41.25} fill="none" stroke="#fff" strokeOpacity={0.5} strokeWidth={1.5} strokeDasharray="4 4" />
        <Circle cx={42} cy={42} r={24.5} fill="none" stroke="#fff" strokeOpacity={0.38} strokeWidth={1.5} strokeDasharray="4 4" />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, spinStyle]}>
        <Svg width={84} height={84} viewBox="0 0 84 84">
          {WEDGES.map(([d, o], i) => (
            <Path key={i} d={d} fill="#fff" fillOpacity={o} />
          ))}
        </Svg>
      </Animated.View>
      <View style={styles.meHalo} />
      <View style={styles.me} />
      <Blip left={2} top={6} color="#1EA891" label="AR" delay={0} pop={pop} />
      <Blip left={56} top={2} color="#F2B24A" label="FN" delay={0.7} pop={pop} />
      <Blip left={58} top={54} color="#8FA09C" label="BS" delay={1.4} pop={pop} />
    </View>
  );
}

function HeartScene() {
  const beat = useLoop(1400);
  const rip = useLoop(2800);
  const heart = useAnimatedStyle(() => ({ transform: [{ scale: interpolate(beat.value, [0, 0.12, 0.26, 0.4, 0.54, 1], [1, 1.2, 1, 1.13, 1, 1]) }] }));
  const r1 = useAnimatedStyle(() => ({ opacity: 0.9 * (1 - rip.value), transform: [{ scale: 0.6 + 1.3 * rip.value }] }));
  const r2 = useAnimatedStyle(() => {
    const q = (rip.value + 0.5) % 1;
    return { opacity: 0.9 * (1 - q), transform: [{ scale: 0.6 + 1.3 * q }] };
  });
  return (
    <View style={{ width: 64, height: 64, alignItems: "center", justifyContent: "center" }}>
      <Animated.View style={[styles.ripple, r1]} />
      <Animated.View style={[styles.ripple, r2]} />
      <Animated.View style={heart}>
        <Svg width={38} height={38} viewBox="0 0 24 24" fill="#fff" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M12 20.5s-7.500-4.600-7.500-10.200A4.300 4.300 0 0 1 12 7.800a4.300 4.300 0 0 1 7.500 2.500c0 5.600-7.500 10.200-7.500 10.200z" />
        </Svg>
      </Animated.View>
    </View>
  );
}

function RoleTile({ kind, title, subtitle, onPress }: { kind: "seeker" | "donor"; title: string; subtitle: string; onPress: () => void }) {
  const { isRTL } = useLanguage();
  const seeker = kind === "seeker";
  const edge = seeker ? "#2C3872" : "#8E1228";
  const colors = seeker ? (["#7480EE", "#3F4DB3"] as const) : (["#F5667E", "#C71F3C"] as const);
  return (
    <Pressable style={{ flex: 1 }} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title} — ${subtitle}`}>
      {({ pressed }) => (
        <View
          style={[
            { borderRadius: 26, backgroundColor: edge, paddingBottom: 6 },
            Platform.OS === "ios" ? { shadowColor: "#001914", shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 14 } } : { elevation: 8 },
          ]}
        >
          <View style={[styles.tileFace, { transform: [{ translateY: pressed ? 4 : 0 }] }]}>
            <LinearGradient pointerEvents="none" colors={[colors[0], colors[1]]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
            <View style={styles.scene}>{seeker ? <RadarScene /> : <HeartScene />}</View>
            <View>
              <Text numberOfLines={1} style={[styles.tileTitle, { textAlign: isRTL ? "right" : "left" }]}>
                {title}
              </Text>
              <Text numberOfLines={1} style={[styles.tileSub, { textAlign: isRTL ? "right" : "left" }]}>
                {subtitle}
              </Text>
            </View>
            <View style={[styles.arrow, isRTL ? { left: 11 } : { right: 11 }]}>
              <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}>
                <Path d="M9 5l7 7-7 7" />
              </Svg>
            </View>
          </View>
        </View>
      )}
    </Pressable>
  );
}

// ---------------------------------------------------------------- hero
function GuestHero({
  scrollY,
  topInset,
  width,
  liveCount,
  onPickRole,
}: {
  scrollY: SharedValue<number>;
  topInset: number;
  width: number;
  liveCount: number | null; // null = still loading, 0 = no data (pill hidden)
  onPickRole: (role: "donor" | "seeker") => void;
}) {
  const { t, isRTL } = useLanguage();
  const align = isRTL ? ("right" as const) : ("left" as const);
  const headline = t("guestHeadline").split("\n");
  const first = headline[0];
  const rest = headline.slice(1).join(" ");
  return (
    <View style={[styles.hero, { paddingTop: topInset + 76 }]}>
      <HeroDecor scrollY={scrollY} topInset={topInset} width={width} />
      <View style={{ alignItems: isRTL ? "flex-end" : "flex-start" }}>
        <LivePill liveCount={liveCount} shimmer="rgba(255,255,255,0.18)" />
      </View>
      <Text accessibilityRole="header" style={[styles.h1, isRTL ? styles.h1RTL : null, { textAlign: align }]}>
        {first}
        {rest ? <Text style={{ color: "#8FF3DA" }}>{"\n" + rest}</Text> : null}
      </Text>
      <Text style={[styles.sub, { textAlign: align }]}>{t("splashTagline")}</Text>
      <Text style={[styles.iam, { textAlign: align }, isRTL ? null : { letterSpacing: 1.4 }]}>{isRTL ? t("iAmA") : t("iAmA").toUpperCase()}</Text>
      <View style={[styles.tiles, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <RoleTile kind="seeker" title={t("seeker")} subtitle={t("seekerTileDesc")} onPress={() => onPickRole("seeker")} />
        <RoleTile kind="donor" title={t("donor")} subtitle={t("donorTileDesc")} onPress={() => onPickRole("donor")} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 18, paddingBottom: 78, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, overflow: "hidden", backgroundColor: "#0A7A66" },
  live: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.13)",
    borderColor: "rgba(255,255,255,0.25)",
    borderWidth: 1,
    borderRadius: 20,
    paddingVertical: 7,
    paddingHorizontal: 13,
    maxWidth: "100%",
  },
  liveDotWrap: { width: 8, height: 8, alignItems: "center", justifyContent: "center" },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#FF5A73" },
  liveRing: { position: "absolute", width: 8, height: 8, borderRadius: 4, backgroundColor: "#FF5A73" },
  liveText: { fontFamily: F.sansXBold, fontSize: 10.5, color: "#fff", flexShrink: 1, includeFontPadding: false },
  h1: { fontFamily: F.displayBold, fontSize: 31, lineHeight: 34, letterSpacing: -0.8, color: "#fff", marginTop: 16, marginBottom: 10 },
  h1RTL: { fontFamily: F.sansXBold, fontSize: 28, lineHeight: 44, letterSpacing: 0 },
  sub: { fontFamily: F.sans, fontSize: 13, lineHeight: 20, color: "rgba(255,255,255,0.82)", maxWidth: 300, marginBottom: 16, alignSelf: "stretch" },
  iam: { fontFamily: F.sansXBold, fontSize: 10.5, color: "rgba(255,255,255,0.7)", marginBottom: 9 },
  tiles: { gap: 11 },
  tileFace: {
    minHeight: 152,
    borderRadius: 26,
    overflow: "hidden",
    padding: 12,
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
  scene: { height: 88, alignItems: "center", justifyContent: "center" },
  tileTitle: { fontFamily: F.displayBold, fontSize: 19, letterSpacing: -0.3, color: "#fff" },
  tileSub: { fontFamily: F.sansBold, fontSize: 13, color: "rgba(255,255,255,0.92)", marginTop: 1 },
  arrow: { position: "absolute", bottom: 11, width: 32, height: 32, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.24)", alignItems: "center", justifyContent: "center" },
  me: { position: "absolute", left: 35, top: 35, width: 14, height: 14, borderRadius: 7, backgroundColor: "#fff" },
  meHalo: { position: "absolute", left: 31, top: 31, width: 22, height: 22, borderRadius: 11, backgroundColor: "rgba(255,255,255,0.35)" },
  blip: { position: "absolute", width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: "#fff", alignItems: "center", justifyContent: "center" },
  blipText: { fontFamily: F.sansXBold, fontSize: 7.5, color: "#fff", includeFontPadding: false },
  ripple: { position: "absolute", width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderColor: "rgba(255,255,255,0.7)" },
});

export default memo(GuestHero);
