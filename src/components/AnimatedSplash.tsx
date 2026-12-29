// The splash screen. It starts exactly like the phone's own splash (the same logo, size and
// place on the same background), so the two look like one: the logo grows into place, then the
// name and the credit appear. It only draws; app/index.tsx decides when and where to go next.
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Image,
  StyleSheet,
  View,
  useColorScheme,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppText from "./AppText";
import { APP_NAME, APP_POWERED_BY } from "../constants/brand";
import { useLanguage } from "../context/LanguageContext";
import { useReduceMotion } from "../hooks/useReduceMotion";
import { hideNativeSplash } from "../services/splashService";

const LOGO = require("../../assets/images/splash-logo.png");
// const LOGO_H = 160;
// const LOGO_W = 116;
const LOGO_H = 130;
const LOGO_W = 90;
/** The logo on the phone's own splash is this high and stands in the middle of the screen. */
const NATIVE_LOGO_H = 83;
/** From the middle of the screen to the top of the logo. */
const ABOVE_MIDDLE = 150;

/** Long enough to read the name. */
const SHOWN_MS = 1000;
/** A longer start says that it is still working. */
const SLOW_MS = 3000;

// The phone's own splash follows the phone's light or dark setting, so this does too, not the
// choice made in the app
const LIGHT = {
  bg: "#E4F6F2",
  ink: "#122C28",
  text: "#546966",
  track: "#C2DED6",
  bar: "#0A7A66",
};
const DARK = {
  bg: "#06100F",
  ink: "#F0F8F7",
  text: "#AAC0BF",
  track: "#2A3836",
  bar: "#5FD2AC",
};

function Progress({
  track,
  bar,
  still,
}: {
  track: string;
  bar: string;
  still: boolean;
}) {
  const slide = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.timing(slide, {
        toValue: 1,
        duration: 1200,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [slide, still]);
  return (
    <View style={[styles.track, { backgroundColor: track }]}>
      <Animated.View
        style={[
          styles.bar,
          {
            backgroundColor: bar,
            transform: [
              {
                translateX: still
                  ? 38
                  : slide.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-44, 120],
                    }),
              },
            ],
          },
        ]}
      />
    </View>
  );
}

export default function AnimatedSplash({
  onComplete,
}: {
  onComplete: () => void;
}) {
  const c = useColorScheme() === "dark" ? DARK : LIGHT;
  const { t, isRTL } = useLanguage();
  const insets = useSafeAreaInsets();
  const still = useReduceMotion();
  const [drawn, setDrawn] = useState(false);
  const [slow, setSlow] = useState(false);
  const grow = useRef(new Animated.Value(0)).current;
  const words = useRef(new Animated.Value(0)).current;

  // The phone's splash goes once this logo is drawn, or soon after if it can't be
  const show = useCallback(() => {
    hideNativeSplash();
    setDrawn(true);
  }, []);
  useEffect(() => {
    const late = setTimeout(show, 700);
    return () => clearTimeout(late);
  }, [show]);

  // Timers, not the end of an animation, move the app on: an animation can be cut short
  useEffect(() => {
    if (!drawn) return;
    const done = setTimeout(onComplete, SHOWN_MS);
    const waiting = setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      clearTimeout(done);
      clearTimeout(waiting);
    };
  }, [drawn, onComplete]);

  useEffect(() => {
    if (!drawn) return;
    if (still) {
      grow.setValue(1);
      words.setValue(1);
      return;
    }
    const run = Animated.parallel([
      Animated.timing(grow, {
        toValue: 1,
        duration: 480,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(words, {
        toValue: 1,
        duration: 360,
        delay: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    run.start();
    return () => run.stop();
  }, [drawn, still, grow, words]);

  const rtlLine = isRTL && { lineHeight: 28 };
  return (
    <View testID="splash" style={[styles.screen, { backgroundColor: c.bg }]}>
      <StatusBar style={c === DARK ? "light" : "dark"} />
      <View style={styles.middle}>
        <Animated.View
          style={{
            transform: [
              {
                translateY: grow.interpolate({
                  inputRange: [0, 1],
                  outputRange: [ABOVE_MIDDLE - LOGO_H / 2, 0],
                }),
              },
              {
                scale: grow.interpolate({
                  inputRange: [0, 1],
                  outputRange: [NATIVE_LOGO_H / LOGO_H, 1],
                }),
              },
            ],
          }}
        >
          <Image
            source={LOGO}
            onLoadEnd={show}
            fadeDuration={0}
            resizeMode="contain"
            accessible={false}
            style={{ width: LOGO_W, height: LOGO_H }}
          />
        </Animated.View>
        <Animated.View
          style={[
            styles.words,
            {
              opacity: words,
              transform: [
                {
                  translateY: words.interpolate({
                    inputRange: [0, 1],
                    outputRange: [10, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <AppText
            variant="h1"
            weight="bold"
            accessibilityRole="header"
            maxFontSizeMultiplier={1.1}
            style={[styles.name, { color: c.ink }]}
          >
            {APP_NAME}
          </AppText>
          <AppText
            variant="body"
            weight="medium"
            style={[styles.tagline, { color: c.text }, rtlLine]}
          >
            {t("appTagline")}
          </AppText>
        </Animated.View>
        {slow ? (
          <View
            testID="splash-slow"
            accessibilityRole="progressbar"
            accessibilityLiveRegion="polite"
            accessibilityLabel={t("connectingStatus")}
            style={styles.slow}
          >
            <Progress track={c.track} bar={c.bar} still={still} />
            <AppText
              variant="body"
              weight="medium"
              style={[{ color: c.text }, rtlLine]}
            >
              {t("connectingStatus")}
            </AppText>
          </View>
        ) : null}
      </View>
      <Animated.View
        style={[styles.credit, { bottom: insets.bottom + 28, opacity: words }]}
      >
        <AppText variant="label" weight="medium" style={{ color: c.text }}>
          {APP_POWERED_BY}
        </AppText>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: "hidden" },
  middle: {
    position: "absolute",
    left: 0,
    right: 0,
    top: "50%",
    marginTop: -ABOVE_MIDDLE,
    alignItems: "center",
  },
  words: { alignItems: "center", marginTop: 24, paddingHorizontal: 24 },
  name: { fontSize: 30, lineHeight: 38, textAlign: "center" },
  tagline: { fontSize: 15, lineHeight: 22, marginTop: 6, textAlign: "center" },
  slow: { alignItems: "center", gap: 12, marginTop: 36 },
  track: { width: 120, height: 3, borderRadius: 2, overflow: "hidden" },
  bar: { width: 44, height: 3, borderRadius: 2 },
  credit: { position: "absolute", left: 24, right: 24, alignItems: "center" },
});
