import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, View, Pressable, StyleSheet, StyleProp, ViewStyle, useWindowDimensions } from "react-native";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { useOrgText } from "../i18n/organizationTranslations";
import { useModeSwitch } from "../navigation/useModeSwitch";
import { useReduceMotion } from "../hooks/useReduceMotion";
import AppText from "./AppText";
import LineIcon, { type LineIconName } from "./LineIcon";

const MODES = ["seeker", "donor", "services"] as const;
const ICONS: Record<(typeof MODES)[number], LineIconName> = { seeker: "search", donor: "give", services: "grid" };
const SLIDE_MS = 260;
/** Below this width the longest name gets more room than the other two. */
const NARROW = 350;

// Each mode has its own Home with its own switch. The new one takes over the thumb where the
// last one had it, so the thumb still slides across.
let last: { index: number; at: number } | null = null;
const leftAt = (index: number) => (last && Date.now() - last.at < 1000 ? last.index : index);

type Spot = { x: number; width: number };
const EDGE = 4;
const WIDE = 1.45;

// The one switch between Seeker, Donor and Other Services. Home, Profile, the side drawer
// and the Other Services workspace all show this same control.
export default function ModeSwitch({ style, onSwitched, onCard = false }: {
  style?: StyleProp<ViewStyle>;
  /** Called when the change is saved, or has failed. */
  onSwitched?: () => void;
  /** On the green welcome card of a Home. */
  onCard?: boolean;
}) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const { t: orgT } = useOrgText();
  const { mode, switchTo } = useModeSwitch();
  const still = useReduceMotion();
  const narrow = useWindowDimensions().width < NARROW;
  const labels = { seeker: t("seekerLabel"), donor: t("donorLabel"), services: orgT("servicesModeTitle") };

  // The coloured thumb slides to the chosen mode. Its place follows from the width of the
  // switch; until that is known the chosen one is simply coloured.
  const [width, setWidth] = useState(0);
  const measured = width > 0;
  const weights = MODES.map((m) => (m === "services" && (narrow || !onCard) ? WIDE : 1));
  const gap = onCard ? 2 : 0;
  const unit = (width - 2 * EDGE - (onCard ? 0 : 2) - 2 * gap) / weights.reduce((sum, w) => sum + w, 0);
  const spots = weights.map((w, i) => {
    const before = weights.slice(0, i).reduce((sum, x) => sum + x * unit + gap, 0);
    return { x: EDGE + (isRTL ? width - 2 * EDGE - (onCard ? 0 : 2) - before - w * unit : before), width: w * unit };
  });
  const index = mode ? MODES.indexOf(mode) : -1;
  const slide = useRef(new Animated.Value(leftAt(Math.max(index, 0)))).current;
  useEffect(() => {
    if (index < 0) return;
    if (still) return slide.setValue(index);
    if (!measured) return;
    const move = Animated.timing(slide, { toValue: index, duration: SLIDE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    move.start();
    return () => move.stop();
  }, [index, still, slide, measured]);
  const along = (pick: (s: Spot) => number) => slide.interpolate({ inputRange: [0, 1, 2], outputRange: spots.map(pick) });
  const look = onCard
    ? { track: d.heroDeep, edge: d.heroDeep, thumb: d.heroPill, on: d.heroPillInk, off: "#FFFFFF" }
    : { track: d.surface, edge: d.border, thumb: d.teal, on: d.onTeal, off: d.text2 };
  const choose = (key: (typeof MODES)[number]) => {
    if (index >= 0) last = { index, at: Date.now() };
    void switchTo(key).then(onSwitched);
  };

  return (
    <View
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      accessibilityRole="radiogroup"
      accessibilityLabel={t("drawerSwitchRole")}
      style={[styles.track, onCard && styles.cardTrack, { backgroundColor: look.track, borderColor: look.edge, flexDirection: isRTL ? "row-reverse" : "row" }, style]}
    >
      {measured && index >= 0 && (
        <Animated.View pointerEvents="none" style={[styles.thumb, { backgroundColor: look.thumb, left: along((s) => s.x), width: along((s) => s.width) }]} />
      )}
      {MODES.map((key) => {
        const on = mode === key;
        const ink = on ? look.on : look.off;
        return (
          <Pressable
            key={key}
            testID={`mode-${key}`}
            onPress={() => choose(key)}
            accessibilityRole="radio"
            accessibilityLabel={labels[key]}
            accessibilityState={{ checked: on }}
            style={({ pressed }) => [styles.item, onCard && styles.cardItem, { flex: weights[MODES.indexOf(key)] }, { opacity: pressed ? 0.8 : 1 }, on && !measured && { backgroundColor: look.thumb }]}
          >
            <LineIcon name={ICONS[key]} size={20} color={ink} />
            <AppText variant="bodySmall" weight="bold" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15} style={[styles.label, isRTL && styles.labelUrdu, { color: ink }]}>
              {labels[key]}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { minHeight: 62, borderRadius: 18, padding: EDGE, borderWidth: 1 },
  cardTrack: { borderWidth: 0, gap: 2 },
  item: { minWidth: 0, minHeight: 52, borderRadius: 14, overflow: "hidden", alignItems: "center", justifyContent: "center", paddingVertical: 6, paddingHorizontal: 2, gap: 3 },
  cardItem: { minHeight: 56 },
  thumb: { position: "absolute", top: EDGE, bottom: EDGE, borderRadius: 14 },
  label: { fontSize: 12, lineHeight: 16, textAlign: "center" },
  labelUrdu: { lineHeight: 20 },
});
