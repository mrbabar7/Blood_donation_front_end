import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, View, Pressable, StyleSheet, StyleProp, ViewStyle } from "react-native";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { useOrgText } from "../i18n/organizationTranslations";
import { useModeSwitch } from "../navigation/useModeSwitch";
import { useReduceMotion } from "../hooks/useReduceMotion";
import AppText from "./AppText";
import Icon from "./Icon";

const MODES = ["seeker", "donor", "services"] as const;
const SLIDE_MS = 260;

type Spot = { x: number; width: number };

// The one switch between Seeker, Donor and Other Services. Home, Profile, the side drawer
// and the Other Services workspace all show this same control.
export default function ModeSwitch({ style, onSwitched, plain = false }: {
  style?: StyleProp<ViewStyle>;
  /** Called when the change is saved, or has failed. */
  onSwitched?: () => void;
  /** Words only, in the maroon of Other Services: the look of its home. */
  plain?: boolean;
}) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const { t: orgT } = useOrgText();
  const { mode, switchTo } = useModeSwitch();
  const still = useReduceMotion();
  const options = {
    seeker: { label: t("seekerLabel"), icon: "searchBold" as const },
    donor: { label: t("donorLabel"), icon: "volunteerActivismBold" as const },
    services: { label: orgT(plain ? "tabServices" : "servicesModeTitle"), icon: "apartment" as const },
  };

  // The coloured thumb slides to the chosen mode. It needs the place of all three first;
  // until then the chosen one is simply coloured.
  const [spots, setSpots] = useState<Partial<Record<(typeof MODES)[number], Spot>>>({});
  const measured = MODES.every((m) => spots[m]);
  const index = mode ? MODES.indexOf(mode) : -1;
  const slide = useRef(new Animated.Value(Math.max(index, 0))).current;
  useEffect(() => {
    if (index < 0) return;
    if (still) return slide.setValue(index);
    const move = Animated.timing(slide, { toValue: index, duration: SLIDE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    move.start();
    return () => move.stop();
  }, [index, still, slide]);
  const along = (pick: (s: Spot) => number) => slide.interpolate({ inputRange: [0, 1, 2], outputRange: MODES.map((m) => pick(spots[m]!)) });
  const colour = plain ? d.garnet : d.teal;

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t("drawerSwitchRole")}
      style={[styles.track, plain && styles.plainTrack, { backgroundColor: d.surface, borderColor: d.border, flexDirection: isRTL ? "row-reverse" : "row" }, style]}
    >
      {measured && index >= 0 && (
        <Animated.View pointerEvents="none" style={[styles.thumb, plain && styles.plainThumb, { backgroundColor: colour, left: along((s) => s.x), width: along((s) => s.width) }]} />
      )}
      {MODES.map((key) => {
        const { label, icon } = options[key];
        const on = mode === key;
        return (
          <Pressable
            key={key}
            testID={`mode-${key}`}
            onLayout={({ nativeEvent: { layout } }) => setSpots((old) => (old[key]?.x === layout.x && old[key]?.width === layout.width ? old : { ...old, [key]: { x: layout.x, width: layout.width } }))}
            onPress={() => void switchTo(key).then(onSwitched)}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ checked: on }}
            style={({ pressed }) => [styles.item, plain ? styles.plainItem : key === "services" && styles.wide, { opacity: pressed ? 0.8 : 1 }, on && !measured && { backgroundColor: colour }]}
          >
            {!plain && <Icon symbol={icon} size="small" color={on ? d.onTeal : d.muted} />}
            <AppText variant={plain ? "body" : "bodySmall"} weight={plain ? "bold" : "semibold"} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.label, plain && styles.plainLabel, { color: on ? (plain ? "#FFFFFF" : d.onTeal) : d.text2 }]}>
              {label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { minHeight: 62, borderRadius: 18, padding: 4, borderWidth: 1 },
  item: { flex: 1, minHeight: 52, borderRadius: 14, overflow: "hidden", alignItems: "center", justifyContent: "center", paddingVertical: 6, paddingHorizontal: 2 },
  thumb: { position: "absolute", top: 4, bottom: 4, borderRadius: 14 },
  plainTrack: { minHeight: 0, borderRadius: 15, gap: 4 },
  plainItem: { minHeight: 44, borderRadius: 11 },
  plainThumb: { borderRadius: 11 },
  plainLabel: { marginTop: 0 },
  wide: { flex: 1.35 }, // the longest label, so it fits in the side drawer too
  label: { marginTop: 2, textAlign: "center" },
});
