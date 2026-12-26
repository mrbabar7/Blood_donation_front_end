import React, { useCallback, useMemo, useRef, useState } from "react";
import { Platform, Pressable, RefreshControl, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  interpolateColor,
  runOnJS,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";
import { useRole } from "../src/context/RoleContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useDesign } from "../src/theme/redesign";
import { F } from "../src/theme/fonts";
import { BUTTON_RADIUS } from "../src/theme/tokens";
import { APP_NAME } from "../src/constants/brand";
import BrandMark from "../src/components/BrandMark";
import Icon from "../src/components/Icon";
import GradientTile, { GradientBox } from "../src/components/GradientTile";
import { useGuestHomeData } from "../src/hooks/useGuestHomeData";
import GuestHero from "../src/components/guestHome/GuestHero";
import StatsCard from "../src/components/guestHome/StatsCard";
import HowItWorks from "../src/components/guestHome/HowItWorks";
import DonorCta from "../src/components/guestHome/DonorCta";
import DirectoryCards from "../src/components/guestHome/DirectoryCards";
import Chunky from "../src/components/guestHome/Chunky";
import { ActiveCtx, Reveal, ScrollCtx, useScreenFocused } from "../src/components/guestHome/motion";
import { useSignedOutOnly } from "../src/navigation/useSignedOutOnly";

const whyReasons: { key: "whyReason1" | "whyReason2" | "whyReason3"; icon: any }[] = [
  { key: "whyReason1", icon: "shield-checkmark-outline" },
  { key: "whyReason2", icon: "pricetag-outline" },
  { key: "whyReason3", icon: "chatbubble-outline" },
];

const aboutRows: {
  labelKey: "aboutUsTitle" | "contactUsTitle" | "ourTeamTitle" | "termsTitle" | "privacyTitle";
  icon: any;
  to: "/about" | "/contact" | "/team" | "/legal/terms" | "/legal/privacy";
}[] = [
  { labelKey: "aboutUsTitle", icon: "information-circle-outline", to: "/about" },
  { labelKey: "contactUsTitle", icon: "mail-outline", to: "/contact" },
  { labelKey: "ourTeamTitle", icon: "people-outline", to: "/team" },
  { labelKey: "termsTitle", icon: "card-outline", to: "/legal/terms" },
  { labelKey: "privacyTitle", icon: "shield-checkmark-outline", to: "/legal/privacy" },
];

const clamp01 = (v: number) => {
  "worklet";
  return Math.min(1, Math.max(0, v));
};

// ---------------------------------------------------------------- header (transparent over the hero,
// turns into a solid bar once the page is scrolled)
function GuestHeader({ scrollY, topInset, onLogin }: { scrollY: SharedValue<number>; topInset: number; onLogin: () => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const solidBg = d.dark ? d.surface : "rgba(241,250,247,0.94)";
  const ink = d.ink;
  const teal = d.teal;

  const bgStyle = useAnimatedStyle(() => ({ opacity: clamp01((scrollY.value - 60) / 50) }));
  const nameStyle = useAnimatedStyle(() => ({ color: interpolateColor(clamp01((scrollY.value - 60) / 50), [0, 1], ["#FFFFFF", ink]) }));
  const tagStyle = useAnimatedStyle(() => ({ color: interpolateColor(clamp01((scrollY.value - 60) / 50), [0, 1], ["rgba(255,255,255,0.85)", teal]) }));
  const btnStyle = useAnimatedStyle(() => {
    const p = clamp01((scrollY.value - 60) / 50);
    return {
      backgroundColor: interpolateColor(p, [0, 1], ["#FFFFFF", "#0B806B"]),
    };
  });
  const btnText = useAnimatedStyle(() => ({ color: interpolateColor(clamp01((scrollY.value - 60) / 50), [0, 1], ["#0A7A66", "#FFFFFF"]) }));

  return (
    <View style={[styles.header, { height: topInset + 62 }]} pointerEvents="box-none">
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: solidBg },
          Platform.OS === "ios" ? { shadowColor: "#0A3C32", shadowOpacity: 0.1, shadowRadius: 9, shadowOffset: { width: 0, height: 6 } } : { elevation: 4 },
          bgStyle,
        ]}
      />
      <View style={[styles.headerRow, { paddingTop: topInset + 10, flexDirection: isRTL ? "row-reverse" : "row" }]} pointerEvents="box-none">
        <View style={styles.logoTile}>
          <BrandMark size={26} />
        </View>
        <View style={[{ flex: 1 }, isRTL ? { marginRight: 10 } : { marginLeft: 10 }]}>
          <Animated.Text numberOfLines={1} style={[styles.name, isRTL ? { fontFamily: F.sansXBold } : null, { textAlign: isRTL ? "right" : "left" }, nameStyle]}>
            {APP_NAME}
          </Animated.Text>
          <Animated.Text numberOfLines={1} style={[styles.tagline, isRTL ? null : { letterSpacing: 1.1 }, { textAlign: isRTL ? "right" : "left" }, tagStyle]}>
            {t("appTagline")}
          </Animated.Text>
        </View>
        <Pressable onPress={onLogin} hitSlop={8} accessibilityRole="button" accessibilityLabel={t("logIn")}>
          {({ pressed }) => (
            <Animated.View style={[styles.loginBtn, { transform: [{ scale: pressed ? 0.97 : 1 }] }, btnStyle]}>
              <Animated.Text style={[styles.loginText, btnText]}>{t("logIn")}</Animated.Text>
            </Animated.View>
          )}
        </Pressable>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- small shared pieces
function SurfaceCard({ children, style }: { children: React.ReactNode; style?: any }) {
  const d = useDesign();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: d.surface, borderColor: d.dark ? d.border : "#E3EEEA" },
        Platform.OS === "ios" ? { shadowColor: "#0A3C32", shadowOpacity: d.dark ? 0.4 : 0.07, shadowRadius: 10, shadowOffset: { width: 0, height: 8 } } : { elevation: 2, shadowColor: "#0A3C32" },
        style,
      ]}
    >
      {children}
    </View>
  );
}

function SectionTitle({ title, sub }: { title: string; sub?: string }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const align = isRTL ? ("right" as const) : ("left" as const);
  return (
    <View>
      <Text accessibilityRole="header" style={[styles.h2, isRTL ? styles.h2RTL : null, { color: d.ink, textAlign: align }]}>
        {title}
      </Text>
      {sub ? <Text style={[styles.sub, { color: d.text2, textAlign: align }]}>{sub}</Text> : null}
    </View>
  );
}

export default function GuestHome() {
  useSignedOutOnly();
  const d = useDesign();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const { setRole } = useRole();
  const { t, isRTL } = useLanguage();
  const { stats, reviews, counts, refresh } = useGuestHomeData();
  const focused = useScreenFocused();
  const scrollRef = useRef<Animated.ScrollView>(null);
  const scrollY = useSharedValue(0);
  const [refreshing, setRefreshing] = useState(false);
  const [solid, setSolid] = useState(false);
  const [barOn, setBarOn] = useState(false);
  const [fabOn, setFabOn] = useState(false);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  // Three on/off flags flip only when a threshold is crossed (not on every scroll event):
  //   solid -> status-bar icons turn dark once the header becomes the light solid bar
  //   barOn / fabOn -> the sticky bar / back-to-top button accept touches only while visible
  useAnimatedReaction(
    () => (scrollY.value > 110 ? 1 : 0) + (scrollY.value > 460 ? 2 : 0) + (scrollY.value > 680 ? 4 : 0),
    (v, prev) => {
      if (v === prev) return;
      runOnJS(setSolid)((v & 1) !== 0);
      runOnJS(setBarOn)((v & 2) !== 0);
      runOnJS(setFabOn)((v & 4) !== 0);
    }
  );

  const scrollCtx = useMemo(() => ({ scrollY, viewH: height }), [scrollY, height]);
  const login = useCallback(() => router.push("/login"), [router]);

  const pickRole = useCallback(
    async (key: "donor" | "seeker") => {
      // Guests can browse read-only info without an account; choosing a role here routes them to
      // sign up / log in to unlock the full donor or seeker experience.
      await setRole(key);
      router.push("/login");
    },
    [setRole, router]
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }, [refresh]);

  // ---- sticky Log in / Get started bar + back-to-top button (appear after the hero scrolls away)
  const barPad = Math.max(18, insets.bottom + 6);
  const barH = 64 + barPad;
  const barStyle = useAnimatedStyle(() => {
    const p = clamp01((scrollY.value - 440) / 40);
    return { opacity: p, transform: [{ translateY: (1 - p) * (barH + 20) }] };
  });
  const fabStyle = useAnimatedStyle(() => {
    const p = clamp01((scrollY.value - 660) / 40);
    return { opacity: p, transform: [{ translateY: (1 - p) * 10 }] };
  });

  const chevron = <Icon name={isRTL ? "chevron-back" : "chevron-forward"} size={16} color="#9DB0AB" />;
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);
  const align = isRTL ? ("right" as const) : ("left" as const);
  const side = (n: number) => (isRTL ? { marginRight: n } : { marginLeft: n });

  const starCount = reviews.count > 0 ? Math.round(reviews.avg) : 0;

  return (
    <ActiveCtx.Provider value={focused}>
      <ScrollCtx.Provider value={scrollCtx}>
        <View style={{ flex: 1, backgroundColor: d.canvas }}>
          <StatusBar style={solid && !d.dark ? "dark" : "light"} />
          <LinearGradient pointerEvents="none" colors={[d.glow, d.canvas]} style={styles.pageGlow} />

          <Animated.ScrollView
            ref={scrollRef}
            onScroll={onScroll}
            scrollEventThrottle={16}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: barH + 40 }}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={d.dark ? d.teal : "#FFFFFF"} colors={[d.teal]} progressViewOffset={insets.top + 50} />
            }
          >
            <GuestHero scrollY={scrollY} topInset={insets.top} width={width} liveCount={stats.loaded ? stats.totalDonors : null} onPickRole={pickRole} />
            <StatsCard stats={stats} />

            <Reveal style={styles.sec}>
              <SectionTitle title={t("guestHowTitle")} sub={t("guestHowSub")} />
              <HowItWorks />
            </Reveal>

            <Reveal>
              <DonorCta onGetStarted={login} />
            </Reveal>

            <Reveal style={styles.sec}>
              <SectionTitle title={t("directoriesLabel")} sub={t("guestDirSub")} />
              <DirectoryCards counts={counts} />
            </Reveal>

            <Reveal style={styles.sec}>
              <SectionTitle title={t("whyAppNameTemplate").replace("{app}", APP_NAME)} />
              <SurfaceCard style={{ marginTop: 12 }}>
                {whyReasons.map((r, i) => (
                  <View
                    key={r.key}
                    style={[styles.lr, { flexDirection: rowDir }, i < whyReasons.length - 1 && { borderBottomWidth: 1, borderBottomColor: d.divider }]}
                  >
                    <GradientTile kind="teal" size={40}>
                      <Icon name={r.icon} size={20} color="#FFFFFF" />
                    </GradientTile>
                    <Text style={[styles.lrTitle, { color: d.ink, flex: 1, textAlign: align }, side(12)]}>{t(r.key)}</Text>
                  </View>
                ))}
              </SurfaceCard>
            </Reveal>

            <Reveal style={[styles.sec, { marginTop: 14 }]}>
              <Pressable onPress={() => router.push("/reviews")} accessibilityRole="button" accessibilityLabel={t("whatPeopleSaying")}>
                <SurfaceCard style={[styles.reviewCard, { flexDirection: rowDir }]}>
                  <GradientTile kind="amber" size={40}>
                    <Icon name="chatbubble-outline" size={20} color="#FFFFFF" />
                  </GradientTile>
                  <View style={[{ flex: 1 }, side(12)]}>
                    <View style={[styles.stars, { flexDirection: rowDir }]}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Icon key={n} name="star" size={13} color={n <= starCount ? "#F5B544" : d.dark ? d.border : "#DCE6E3"} />
                      ))}
                      {reviews.count > 0 ? (
                        <Text style={[styles.ratingText, { color: d.muted }, side(6)]}>
                          {reviews.avg.toFixed(1) + " · " + t("rvCount").replace("{n}", reviews.count.toLocaleString())}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={[styles.lrTitle, { color: d.ink, textAlign: align }]}>{t("whatPeopleSaying")}</Text>
                    <Text style={[styles.lrSub, { color: d.text2, textAlign: align }]}>{t("readRealReviewsDesc")}</Text>
                  </View>
                  {chevron}
                </SurfaceCard>
              </Pressable>
            </Reveal>

            <Reveal style={styles.sec}>
              <SectionTitle title={t("moreWaysToHelp")} />
              <Pressable style={{ marginTop: 12 }} onPress={() => router.push("/guest/directories" as any)} accessibilityRole="button" accessibilityLabel={t("partnerWithUs")}>
                <View
                  style={
                    Platform.OS === "ios"
                      ? { shadowColor: "#37468C", shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 14 }, borderRadius: 26 }
                      : { elevation: 6, shadowColor: "#37468C", borderRadius: 26 }
                  }
                >
                  <LinearGradient colors={["#37468C", "#4A57C9"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.partner, { flexDirection: rowDir }]}>
                    <View style={styles.partnerTile}>
                      <Icon name="people-outline" size={20} color="#FFFFFF" />
                    </View>
                    <View style={[{ flex: 1 }, side(12)]}>
                      <Text style={[styles.partnerTitle, isRTL ? { fontFamily: F.sansXBold } : null, { textAlign: align }]}>{t("partnerWithUs")}</Text>
                      <Text style={[styles.partnerSub, { textAlign: align }]}>{t("providersWelcome")}</Text>
                    </View>
                    <Icon name={isRTL ? "chevron-back" : "chevron-forward"} size={16} color="#FFFFFF" />
                  </LinearGradient>
                </View>
              </Pressable>
            </Reveal>

            <Reveal style={styles.sec}>
              <SectionTitle title={t("aboutTheApp")} />
              <SurfaceCard style={{ marginTop: 12 }}>
                {aboutRows.map((r, i) => (
                  <Pressable
                    key={r.labelKey}
                    onPress={() => router.push(r.to)}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.lr,
                      { flexDirection: rowDir },
                      i < aboutRows.length - 1 && { borderBottomWidth: 1, borderBottomColor: d.divider },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <GradientBox size={40} radius={13} colors={["#9AA9A5", "#7B8B87"]} glow="#9AA9A5" edge="#7B8B87">
                      <Icon name={r.icon} size={20} color="#FFFFFF" />
                    </GradientBox>
                    <Text style={[styles.lrTitle, { color: d.ink, flex: 1, textAlign: align }, side(12)]}>{t(r.labelKey)}</Text>
                    {chevron}
                  </Pressable>
                ))}
              </SurfaceCard>
            </Reveal>

            <Text style={[styles.foot, isRTL ? null : { letterSpacing: 1.3 }, { color: d.dark ? d.muted : "#6E8782" }]}>{t("appTagline")}</Text>
          </Animated.ScrollView>

          <GuestHeader scrollY={scrollY} topInset={insets.top} onLogin={login} />

          {/* back to top */}
          <Animated.View pointerEvents={fabOn ? "auto" : "none"} style={[styles.fab, isRTL ? { left: 14 } : { right: 14 }, { bottom: barH + 12 }, fabStyle]}>
            <Pressable
              onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
              accessibilityRole="button"
              accessibilityLabel={t("guestBackToTop")}
              style={[styles.fabBtn, { backgroundColor: d.surface }]}
            >
              <Icon name="chevron-up" size={22} color={d.ink} />
            </Pressable>
          </Animated.View>

          {/* sticky bar */}
          <Animated.View
            pointerEvents={barOn ? "auto" : "none"}
            style={[
              styles.bar,
              { paddingBottom: barPad, flexDirection: rowDir, backgroundColor: d.dark ? "rgba(20,37,35,0.96)" : "rgba(255,255,255,0.95)", borderTopColor: d.dark ? d.border : "#E3EEEA" },
              barStyle,
            ]}
          >
            <Chunky variant="outline" height={50} ledge={3} onPress={login} accessibilityLabel={t("logIn")} style={{ width: 108 }}>
              <Text style={styles.barLogin}>{t("logIn")}</Text>
            </Chunky>
            <Chunky variant="red" height={50} ledge={4} onPress={login} accessibilityLabel={t("getStartedAction")} style={[{ flex: 1 }, side(10)]}>
              <Text style={styles.barGo}>{t("getStartedAction")}</Text>
            </Chunky>
          </Animated.View>
        </View>
      </ScrollCtx.Provider>
    </ActiveCtx.Provider>
  );
}

const styles = StyleSheet.create({
  pageGlow: { position: "absolute", left: 0, right: 0, top: 0, height: 520 },
  header: { position: "absolute", left: 0, right: 0, top: 0, zIndex: 20 },
  headerRow: { paddingHorizontal: 18, alignItems: "center" },
  logoTile: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "ios" ? { shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 5 } } : { elevation: 4 }),
  },
  name: { fontFamily: F.displayBold, fontSize: 15, lineHeight: 17, includeFontPadding: false },
  tagline: { fontFamily: F.sansXBold, fontSize: 8, marginTop: 2, includeFontPadding: false },
  loginBtn: { height: 40, paddingHorizontal: 18, borderRadius: BUTTON_RADIUS, alignItems: "center", justifyContent: "center" },
  loginText: { fontFamily: F.sansXBold, fontSize: 14, includeFontPadding: false },
  sec: { paddingHorizontal: 18 },
  h2: { fontFamily: F.displayBold, fontSize: 19, letterSpacing: -0.3, marginTop: 28, marginBottom: 4 },
  h2RTL: { fontFamily: F.sansXBold, letterSpacing: 0, fontSize: 18 },
  sub: { fontFamily: F.sans, fontSize: 12.5, lineHeight: 18, marginBottom: 13 },
  card: { borderWidth: 1, borderRadius: 24, overflow: "hidden" },
  lr: { alignItems: "center", paddingVertical: 12, paddingHorizontal: 14 },
  lrTitle: { fontFamily: F.sansXBold, fontSize: 14 },
  lrSub: { fontFamily: F.sansMed, fontSize: 11.5, lineHeight: 15.5, marginTop: 1 },
  reviewCard: { alignItems: "center", padding: 14 },
  stars: { alignItems: "center", marginBottom: 3 },
  ratingText: { fontFamily: F.sansBold, fontSize: 10.5 },
  partner: { alignItems: "center", padding: 14, borderRadius: 26 },
  partnerTile: { width: 40, height: 40, borderRadius: 13, backgroundColor: "rgba(255,255,255,0.22)", alignItems: "center", justifyContent: "center" },
  partnerTitle: { fontFamily: F.displayBold, fontSize: 15, color: "#fff" },
  partnerSub: { fontFamily: F.sans, fontSize: 12, color: "rgba(255,255,255,0.9)", marginTop: 1 },
  foot: { fontFamily: F.sansXBold, fontSize: 10.5, textAlign: "center", paddingTop: 26 },
  fab: { position: "absolute", zIndex: 19, width: 44, height: 44 },
  fabBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "ios" ? { shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 8 } } : { elevation: 6 }),
  },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 20, paddingTop: 10, paddingHorizontal: 16, borderTopWidth: 1 },
  barLogin: { fontFamily: F.sansXBold, fontSize: 14, color: "#122C28", includeFontPadding: false },
  barGo: { fontFamily: F.sansXBold, fontSize: 15, color: "#fff", includeFontPadding: false },
});
