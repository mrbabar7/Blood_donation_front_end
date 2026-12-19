import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  InteractionManager,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Animated, {
  Easing,
  interpolate,
  interpolateColor,
  useAnimatedProps,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";
import { useLanguage } from "../src/context/LanguageContext";
import { useDesign } from "../src/theme/redesign";
import { F } from "../src/theme/fonts";
import { APP_NAME } from "../src/constants/brand";
import { TranslationKey } from "../src/i18n/translations";
import BrandMark from "../src/components/BrandMark";
import OnboardingHero from "../src/components/onboarding/OnboardingHero";
import { OnboardingArt } from "../src/components/onboarding/OnboardingArt";

const ONBOARDED_KEY = "blood_donation_onboarded";

const slides: {
  tagKey: TranslationKey;
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
}[] = [
  {
    tagKey: "onboardingTag1",
    titleKey: "onboarding1Title",
    bodyKey: "onboarding1Body",
  },
  {
    tagKey: "onboardingTag2",
    titleKey: "onboarding2Title",
    bodyKey: "onboarding2Body",
  },
  {
    tagKey: "onboardingTag3",
    titleKey: "onboarding3Title",
    bodyKey: "onboarding3Body",
  },
];
const LAST = slides.length - 1;

// Design colours (light). Dark mode swaps in the app's dark tokens for the sheet + controls; the
// green hero and the illustrations are the same in both.
const BTN_TOP = "#13a58d";
const BTN_BOTTOM = "#0b816b";
const RING_R = 34;
const RING_C = 2 * Math.PI * RING_R;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const SLIDE_EASE = Easing.bezier(0.2, 0.8, 0.2, 1);

type Palette = {
  sheet: string;
  ink: string;
  body: string;
  chipBg: string;
  chipText: string;
  chipDot: string;
  dotIdle: string;
  active: string;
  ringTrack: string;
};

type PageProps = {
  index: number;
  active: boolean;
  width: number;
  height: number;
  sheetTop: number;
  artTop: number;
  artAvail: number;
  s: number;
  artReady: boolean;
  isRTL: boolean;
  palette: Palette;
  tag: string;
  title: string;
  body: string;
};

// One slide: illustration (in the hero) + eyebrow / title / body (in the sheet).
const Page = memo(function Page({
  index,
  active,
  width,
  height,
  sheetTop,
  artTop,
  artAvail,
  s,
  artReady,
  isRTL,
  palette,
  tag,
  title,
  body,
}: PageProps) {
  const Art = OnboardingArt[index];
  const align = isRTL ? "right" : "left";
  return (
    <View style={{ width, height }}>
      {artReady || index === 0 ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: (width - 300 * s) / 2,
            top: artTop + Math.max(0, (artAvail - 270 * s) / 2),
          }}
        >
          <Art s={s} active={active} />
        </View>
      ) : null}
      <View
        style={{
          position: "absolute",
          left: 28,
          right: 28,
          top: sheetTop + 20,
        }}
        accessible
        accessibilityRole="header"
        accessibilityLabel={`${title}. ${body}`}
      >
        <View
          style={[
            styles.chip,
            {
              backgroundColor: palette.chipBg,
              alignSelf: isRTL ? "flex-end" : "flex-start",
              flexDirection: isRTL ? "row-reverse" : "row",
            },
          ]}
        >
          <View
            style={[
              styles.chipDot,
              { backgroundColor: palette.chipDot },
              isRTL ? { marginLeft: 7 } : { marginRight: 7 },
            ]}
          />
          <Text
            maxFontSizeMultiplier={1.15}
            style={[
              styles.chipText,
              { color: palette.chipText },
              isRTL ? null : { letterSpacing: 1.4 },
            ]}
          >
            {tag}
          </Text>
        </View>
        <Text
          maxFontSizeMultiplier={1.15}
          style={[
            styles.title,
            { color: palette.ink, textAlign: align },
            isRTL ? styles.titleRTL : { letterSpacing: -0.5 },
          ]}
        >
          {title}
        </Text>
        <Text
          maxFontSizeMultiplier={1.15}
          style={[
            styles.body,
            { color: palette.body, textAlign: align },
            isRTL && styles.bodyRTL,
          ]}
        >
          {body}
        </Text>
      </View>
    </View>
  );
});

function Dot({
  i,
  scrollX,
  width,
  palette,
  onPress,
  isRTL,
}: {
  i: number;
  scrollX: any;
  width: number;
  palette: Palette;
  onPress: () => void;
  isRTL: boolean;
}) {
  const style = useAnimatedStyle(() => {
    const p = scrollX.value / width;
    return {
      width: interpolate(p, [i - 1, i, i + 1], [8, 28, 8], "clamp"),
      backgroundColor: interpolateColor(
        p,
        [i - 1, i, i + 1],
        [palette.dotIdle, palette.active, palette.dotIdle],
      ),
    };
  });
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`${i + 1} / ${slides.length}`}
    >
      <Animated.View
        style={[
          styles.dot,
          style,
          i < LAST && (isRTL ? { marginLeft: 7 } : { marginRight: 7 }),
        ]}
      />
    </Pressable>
  );
}

export default function Onboarding() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const [index, setIndex] = useState(0);
  const [artReady, setArtReady] = useState(false);
  const scrollRef = useRef<Animated.ScrollView>(null);
  const scrollX = useSharedValue(0);
  const isLast = index === LAST;

  // The first illustration paints immediately; the other two mount right after the screen is up.
  useEffect(() => {
    const h = InteractionManager.runAfterInteractions(() => setArtReady(true));
    return () => h.cancel();
  }, []);

  const palette: Palette = d.dark
    ? {
        sheet: d.surface,
        ink: d.ink,
        body: d.text2,
        chipBg: d.tealTint,
        chipText: d.teal,
        chipDot: d.teal,
        dotIdle: d.dot,
        active: d.teal,
        ringTrack: d.dot,
      }
    : {
        sheet: "#FFFFFF",
        ink: "#0C3B34",
        body: "#5A7F76",
        chipBg: "#E5F6F2",
        chipText: "#0B816B",
        chipDot: "#12B392",
        dotIdle: "#CFE6E0",
        active: "#0B816B",
        ringTrack: "#CFE6E0",
      };

  // ---- layout (design is 360 x 740; everything below adapts to the real screen)
  const bottomBase = Math.max(30, insets.bottom + 14); // distance of the button's face from the bottom
  // Urdu text runs taller (more lines, taller line height), so its sheet gets a little more room.
  const sheetH = Math.max(
    Math.round(height * 0.47),
    (isRTL ? 392 : 322) + (bottomBase - 30),
  );
  const sheetTop = height - sheetH;
  const barTop = insets.top + 10;
  const artTop = barTop + 56;
  const artAvail = Math.max(120, sheetTop - 12 - artTop);
  const s = Math.max(0.5, Math.min(1.15, artAvail / 270, (width - 36) / 300));

  const finish = useCallback(async () => {
    await AsyncStorage.setItem(ONBOARDED_KEY, "1");
    router.replace("/permissions");
  }, [router]);

  const goTo = useCallback(
    (i: number) => {
      scrollRef.current?.scrollTo({ x: i * width, animated: true });
      setIndex(i);
    },
    [width],
  );
  const next = () => (isLast ? finish() : goTo(index + 1));

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.value = e.contentOffset.x;
  });

  // ---- footer animations
  const progress = useSharedValue(1 / slides.length);
  const btnW = useSharedValue(62);
  const ringOpacity = useSharedValue(1);
  useEffect(() => {
    progress.value = withTiming((index + 1) / slides.length, { duration: 500 });
    btnW.value = withTiming(isLast ? 178 : 62, {
      duration: 450,
      easing: SLIDE_EASE,
    });
    ringOpacity.value = withTiming(isLast ? 0 : 1, { duration: 300 });
  }, [index, isLast, progress, btnW, ringOpacity]);
  const ringProps = useAnimatedProps(() => ({
    strokeDashoffset: RING_C * (1 - progress.value),
  }));
  const btnStyle = useAnimatedStyle(() => ({ width: btnW.value }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: ringOpacity.value }));

  const side = isRTL ? { left: 26 } : { right: 26 };
  const faceBottom = bottomBase; // bottom of the button face
  const counter = `${String(index + 1).padStart(2, "0")}/${String(slides.length).padStart(2, "0")}`;

  return (
    <View style={[styles.container, { backgroundColor: palette.sheet }]}>
      <StatusBar style="light" />
      <OnboardingHero width={width} height={sheetTop + 38} scrollX={scrollX} />

      {/* white sheet */}
      <View
        pointerEvents="none"
        style={[
          styles.sheet,
          { top: sheetTop, backgroundColor: palette.sheet },
          Platform.OS === "ios"
            ? {
                shadowColor: "#03322A",
                shadowOpacity: 0.18,
                shadowRadius: 15,
                shadowOffset: { width: 0, height: -8 },
              }
            : null,
        ]}
      />

      <Animated.ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        onMomentumScrollEnd={(e) =>
          setIndex(Math.round(e.nativeEvent.contentOffset.x / width))
        }
        style={StyleSheet.absoluteFill}
      >
        {slides.map((sl, i) => (
          <Page
            key={i}
            index={i}
            active={index === i}
            width={width}
            height={height}
            sheetTop={sheetTop}
            artTop={artTop}
            artAvail={artAvail}
            s={s}
            artReady={artReady}
            isRTL={isRTL}
            palette={palette}
            tag={t(sl.tagKey)}
            title={t(sl.titleKey)}
            body={t(sl.bodyKey)}
          />
        ))}
      </Animated.ScrollView>

      {/* top bar: brand pill + Skip */}
      <View
        style={[
          styles.bar,
          { top: barTop, flexDirection: isRTL ? "row-reverse" : "row" },
        ]}
      >
        <View
          style={[
            styles.pill,
            { flexDirection: isRTL ? "row-reverse" : "row" },
          ]}
        >
          <BrandMark size={24} />
          <Text
            style={[
              styles.pillText,
              isRTL ? { marginRight: 8 } : { marginLeft: 8 },
            ]}
          >
            {APP_NAME}
          </Text>
        </View>
        <Pressable
          onPress={finish}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={t("skip")}
          style={styles.skip}
        >
          <Text style={styles.skipText}>{t("skip")}</Text>
        </Pressable>
      </View>

      {/* footer: counter + dots, progress ring + next button */}
      <View
        pointerEvents="box-none"
        style={[
          styles.counterBlock,
          { bottom: faceBottom + 22 },
          isRTL
            ? { right: 28, alignItems: "flex-end" }
            : { left: 28, alignItems: "flex-start" },
        ]}
      >
        <Text style={[styles.count, { color: palette.active }]}>{counter}</Text>
        <View
          style={[
            styles.dots,
            { flexDirection: isRTL ? "row-reverse" : "row" },
          ]}
        >
          {slides.map((_, i) => (
            <Dot
              key={i}
              i={i}
              scrollX={scrollX}
              width={width}
              palette={palette}
              isRTL={isRTL}
              onPress={() => goTo(i)}
            />
          ))}
        </View>
      </View>

      <Animated.View
        pointerEvents="none"
        style={[
          styles.ring,
          { bottom: faceBottom + 31 - 37 },
          isRTL ? { left: 20 } : { right: 20 },
          ringStyle,
        ]}
      >
        <Svg width={74} height={74} viewBox="0 0 74 74">
          <Circle
            cx={37}
            cy={37}
            r={RING_R}
            fill="none"
            stroke={palette.ringTrack}
            strokeWidth={3}
          />
          <AnimatedCircle
            cx={37}
            cy={37}
            r={RING_R}
            fill="none"
            stroke={palette.active}
            strokeWidth={3}
            strokeLinecap="round"
            strokeDasharray={`${RING_C} ${RING_C}`}
            transform="rotate(-90 37 37)"
            animatedProps={ringProps}
          />
        </Svg>
      </Animated.View>

      <Animated.View
        style={[styles.btnWrap, { bottom: faceBottom - 5 }, side, btnStyle]}
      >
        <Pressable
          onPress={next}
          accessibilityRole="button"
          accessibilityLabel={isLast ? t("continueLabel") : t("next")}
          style={styles.btnPress}
        >
          {({ pressed }) => (
            <>
              <View
                style={[
                  styles.btnEdge,
                  Platform.OS === "ios"
                    ? {
                        shadowColor: BTN_BOTTOM,
                        shadowOpacity: 0.3,
                        shadowRadius: 12,
                        shadowOffset: { width: 0, height: 10 },
                      }
                    : null,
                ]}
              />
              <View
                style={[
                  styles.btnFace,
                  pressed ? { transform: [{ scale: 0.97 }] } : null,
                ]}
              >
                <LinearGradient
                  pointerEvents="none"
                  colors={[BTN_TOP, BTN_BOTTOM]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 0, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
                <View
                  style={[
                    styles.btnRow,
                    { flexDirection: isRTL ? "row-reverse" : "row" },
                  ]}
                >
                  {isLast ? (
                    <Text
                      style={[
                        styles.btnLabel,
                        isRTL ? { marginLeft: 8 } : { marginRight: 8 },
                      ]}
                    >
                      {t("continueLabel")}
                    </Text>
                  ) : null}
                  <Svg
                    width={20}
                    height={20}
                    viewBox="0 0 24 24"
                    style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}
                  >
                    <Path
                      d="M5 12h14M13 6l6 6-6 6"
                      fill="none"
                      stroke="#fff"
                      strokeWidth={2.8}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                </View>
              </View>
            </>
          )}
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
  },
  bar: {
    position: "absolute",
    left: 22,
    right: 22,
    height: 44,
    alignItems: "center",
    justifyContent: "space-between",
  },
  pill: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.96)",
    borderRadius: 22,
    paddingVertical: 6,
    paddingLeft: 8,
    paddingRight: 14,
    ...(Platform.OS === "ios"
      ? {
          shadowColor: "#03322A",
          shadowOpacity: 0.2,
          shadowRadius: 7,
          shadowOffset: { width: 0, height: 4 },
        }
      : null),
  },
  pillText: {
    fontFamily: F.sansXBold,
    fontSize: 13.5,
    color: "#0C3B34",
    includeFontPadding: false,
  },
  skip: {
    backgroundColor: "rgba(255,255,255,0.18)",
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  skipText: {
    fontFamily: F.sansBold,
    fontSize: 12.5,
    color: "#FFFFFF",
    includeFontPadding: false,
  },
  chip: {
    alignItems: "center",
    borderRadius: 14,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  chipText: {
    fontFamily: F.sansXBold,
    fontSize: 10.5,
    includeFontPadding: false,
  },
  title: {
    fontFamily: F.sansXBold,
    fontSize: 25,
    lineHeight: 29,
    marginBottom: 10,
  },
  titleRTL: { lineHeight: 36 },
  body: { fontFamily: F.sans, fontSize: 13.5, lineHeight: 21 },
  bodyRTL: { lineHeight: 24 },
  counterBlock: { position: "absolute" },
  count: { fontFamily: F.sansXBold, fontSize: 12, marginBottom: 20 },
  dots: { alignItems: "center" },
  dot: { height: 8, borderRadius: 4 },
  ring: { position: "absolute", width: 74, height: 74 },
  btnWrap: { position: "absolute", height: 67 },
  btnPress: { flex: 1 },
  btnEdge: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    height: 62,
    borderRadius: 31,
    // Sits exactly behind the face (no offset) and only carries the soft shadow;
    // the old dark ledge peeking out under the button is gone.
    backgroundColor: BTN_BOTTOM,
  },
  btnFace: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    height: 62,
    borderRadius: 31,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  btnRow: { alignItems: "center", justifyContent: "center" },
  btnLabel: {
    fontFamily: F.sansXBold,
    fontSize: 15,
    color: "#FFFFFF",
    includeFontPadding: false,
  },
});
