// The registration has arrived. Shown only after the server has said so; it is not the approval,
// and the page says what happens until then.
import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useOrgText } from "../i18n/organizationTranslations";
import { BankButton, BankCard, BankText, LineIcon, useBankLook, PAGE_END } from "./BankKit";
import { BankFooter, TrackSteps } from "./BankParts";
import { useBackStep } from "./useBackStep";

// Where each piece of confetti goes: sideways, down, how far it turns, and when it starts.
const PIECES = Array.from({ length: 18 }, (_, i) => ({
  x: Math.round(Math.sin(i * 2.4) * (60 + (i % 5) * 22)),
  y: 90 + ((i * 37) % 80),
  turn: `${(i % 2 ? 1 : -1) * (160 + i * 14)}deg`,
  from: (i % 6) * 0.04,
  long: i % 3 === 0,
}));

export default function BankSent({ again, name, onView }: { again: boolean; name: string; onView: () => void }) {
  const { c } = useBankLook();
  const { t } = useOrgText();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const pop = useRef(new Animated.Value(1)).current;
  const fall = useRef(new Animated.Value(0)).current;
  const [party, setParty] = useState(false);
  const home = () => (typeof (router as any).dismissTo === "function" ? (router as any).dismissTo("/(tabs)/services") : router.replace("/(tabs)/services"));
  useBackStep(true, home);

  // Nothing moves until the phone has said that motion is fine.
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((still) => {
        if (!live || still) return;
        pop.setValue(0.5);
        Animated.spring(pop, { toValue: 1, friction: 5, tension: 90, useNativeDriver: true }).start();
        if (again) return; // sending a correction is a smaller thing
        setParty(true);
        Animated.timing(fall, { toValue: 1, duration: 1900, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => live && setParty(false));
      })
      .catch(() => {});
    return () => {
      live = false;
      pop.stopAnimation();
      fall.stopAnimation();
    };
  }, [again, fall, pop]);

  const colors = [c.maroon, c.openInk, c.amberInk, c.infoInk];
  return (
    <View testID="registration-sent" style={{ flex: 1, backgroundColor: c.page }}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 56 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.top}>
          {party && (
            <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={styles.party}>
              {PIECES.map((p, i) => (
                <Animated.View
                  key={i}
                  style={[
                    p.long ? styles.ribbon : styles.dot,
                    {
                      backgroundColor: colors[i % colors.length],
                      opacity: fall.interpolate({ inputRange: [0, p.from, p.from + 0.08, 0.7, 1], outputRange: [0, 0, 1, 1, 0] }),
                      transform: [
                        { translateX: fall.interpolate({ inputRange: [0, p.from, 0.45, 1], outputRange: [0, 0, p.x, p.x * 1.15] }) },
                        { translateY: fall.interpolate({ inputRange: [0, p.from, 0.35, 1], outputRange: [0, 0, -50 - (i % 4) * 12, p.y] }) },
                        { rotate: fall.interpolate({ inputRange: [0, 1], outputRange: ["0deg", p.turn] }) },
                      ],
                    },
                  ]}
                />
              ))}
            </View>
          )}
          <Animated.View style={[styles.mark, { backgroundColor: c.goodTint, transform: [{ scale: pop }] }]}>
            <LineIcon name="check" size={46} color={c.openInk} weight={2.4} />
          </Animated.View>
        </View>
        <View accessible accessibilityLiveRegion="polite" style={{ gap: 6 }}>
          <BankText size="page" style={styles.center}>{t(again ? "sentAgainTitle" : "sentTitle")}</BankText>
          {!!name && <BankText size="strong" style={styles.center}>{name}</BankText>}
          <BankText style={[styles.center, { fontSize: 15, lineHeight: 22 }]}>{t(again ? "sentAgainBody" : "sentBody")}</BankText>
        </View>
        <BankCard>
          <BankText size="strong">{t("sentNext")}</BankText>
          <TrackSteps
            steps={[
              { key: again ? "bsSentAgain" : "bsSubmitted", state: "done", hint: "sentNow" },
              { key: "bsChecks", state: "now", hint: "sentChecksHint" },
              { key: "bsVideo", state: "next", hint: "bsVideoHint" },
              { key: "bsApproval", state: "next", hint: "bsApprovalHint" },
            ]}
          />
        </BankCard>
      </ScrollView>
      <BankFooter>
        <View style={{ gap: 10 }}>
          <BankButton kind="primary" label={t("sentView")} onPress={onView} />
          <BankButton kind="plain" label={t("sentHome")} onPress={home} />
        </View>
      </BankFooter>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 20, paddingHorizontal: 16, paddingBottom: PAGE_END },
  top: { alignItems: "center", justifyContent: "center" },
  party: { position: "absolute", alignItems: "center", justifyContent: "center", width: 1, height: 1 },
  mark: { width: 92, height: 92, borderRadius: 46, alignItems: "center", justifyContent: "center" },
  dot: { position: "absolute", width: 8, height: 8, borderRadius: 2 },
  ribbon: { position: "absolute", width: 5, height: 14, borderRadius: 2.5 },
  center: { textAlign: "center" },
});
