// First-visit guidance (board 22; onboarding specification): a small tip anchored to the
// real control, with progress, Back, Skip and Next. It never covers the control, brings
// controls further down into view, waits for any popup to close, and runs once per
// screen on this installation.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { useFocusEffect } from "expo-router";
import AppText from "./AppText";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { usePopupTurn } from "../hooks/usePopupTurn";
import type { CoachScroller } from "../hooks/useCoachScroll";
import { placeTip, scrollBy, spotlight, type CoachRect } from "../utils/coachModel";
import { isGuided, markGuided } from "../utils/coachProgress";

export type CoachStep = {
  title: string;
  description: string;
  /** The control the step explains. A step whose control isn't on the screen is left out. */
  target?: React.RefObject<View | null>;
  /** The control doesn't move with the page (a header button, the bar above the tabs). */
  fixed?: boolean;
  /** Another screen key this step also covers. */
  covers?: string;
};

const RING = "#7CE0BE";
const SCRIM = "rgba(9,30,25,0.55)";
const SCROLL_MS = 380;

export default function CoachMarks({ active, screen, steps, scroller }: { active: boolean; screen: string; steps: CoachStep[]; scroller?: CoachScroller }) {
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const [fresh, setFresh] = useState<string | null>(null);
  const ready = active && focused;
  useEffect(() => {
    if (!ready) return;
    let live = true;
    isGuided(screen).then((seen) => {
      if (live) setFresh(seen ? null : screen);
    });
    return () => {
      live = false;
    };
  }, [ready, screen]);

  const turn = usePopupTurn(`guide:${screen}`, ready && fresh === screen ? "wants" : "none");
  if (!turn || !ready) return null;
  return (
    <Tour
      steps={steps}
      scroller={scroller}
      onEnd={(shown) => {
        markGuided([screen, ...shown.flatMap((s) => (s.covers ? [s.covers] : []))]);
        setFresh(null);
      }}
    />
  );
}

function Tour({ steps: all, scroller, onEnd }: { steps: CoachStep[]; scroller?: CoachScroller; onEnd: (shown: CoachStep[]) => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const { width, height } = useWindowDimensions();
  // Chosen once, when the guidance opens, so the step count doesn't change half-way
  const [steps] = useState(() => all.filter((s) => !s.target || s.target.current));
  const [index, setIndex] = useState(0);
  const [spot, setSpot] = useState<CoachRect | null>(null);
  const [placed, setPlaced] = useState(false);
  const [tipHeight, setTipHeight] = useState(0);
  const moved = useRef(false);
  const step = steps[index];

  const end = useCallback(() => {
    if (moved.current) scroller?.toTop();
    onEnd(steps);
  }, [onEnd, scroller, steps]);

  const none = !steps.length;
  useEffect(() => {
    if (none) end();
  }, [none, end]);

  useEffect(() => {
    if (!step) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setPlaced(false);
    const node = step.target?.current;
    const show = (r: CoachRect | null) => {
      if (!live) return;
      setSpot(r && spotlight(r, width, height));
      setPlaced(true);
    };
    if (!node) {
      show(null);
      return;
    }
    const measure = (then: (r: CoachRect) => void) => node.measureInWindow((x, y, w, h) => live && then({ x, y, width: w, height: h }));
    measure((r) => {
      const dy = step.fixed || !scroller ? 0 : scrollBy(r, height);
      if (!dy) return show(r);
      moved.current = true;
      scroller?.by(dy);
      timer = setTimeout(() => measure(show), SCROLL_MS);
    });
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [step, scroller, width, height]);

  if (!step) return null;
  const last = index === steps.length - 1;
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";
  const tip = placeTip(spot, tipHeight, height);
  const visible = placed && tipHeight > 0;
  const tipWidth = Math.min(width - 24, 420);
  const tipLeft = (width - tipWidth) / 2;
  const arrow = spot ? Math.max(18, Math.min(tipWidth - 34, spot.x + spot.width / 2 - tipLeft - 8)) : 0;
  const link = (key: "coachBack" | "coachSkip", onPress: () => void) => (
    <Pressable testID={`coach-${key === "coachBack" ? "back" : "skip"}`} accessibilityRole="button" onPress={onPress} style={{ minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 }}>
      <AppText variant="label" weight="bold" style={{ color: d.dark ? d.teal : "#0B5C49" }}>{t(key)}</AppText>
    </Pressable>
  );

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={end}>
      <View style={{ flex: 1 }} testID="coach">
        {placed && spot ? (
          <>
            <View style={[styles.scrim, { top: 0, left: 0, right: 0, height: spot.y }]} />
            <View style={[styles.scrim, { top: spot.y, left: 0, width: spot.x, height: spot.height }]} />
            <View style={[styles.scrim, { top: spot.y, left: spot.x + spot.width, right: 0, height: spot.height }]} />
            <View style={[styles.scrim, { top: spot.y + spot.height, left: 0, right: 0, bottom: 0 }]} />
            <View pointerEvents="none" testID="coach-spot" style={{ position: "absolute", left: spot.x - 4, top: spot.y - 4, width: spot.width + 8, height: spot.height + 8, borderRadius: 18, borderWidth: 4, borderColor: RING }} />
          </>
        ) : (
          <View style={[StyleSheet.absoluteFillObject, { backgroundColor: SCRIM }]} />
        )}

        <View
          testID="coach-tip"
          accessibilityViewIsModal
          onLayout={(e) => setTipHeight(e.nativeEvent.layout.height)}
          style={{ position: "absolute", left: tipLeft, width: tipWidth, top: tip.top, opacity: visible ? 1 : 0, backgroundColor: d.surface, borderRadius: 16, padding: 14, paddingBottom: 8, gap: 4, elevation: 12, shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 15, shadowOffset: { width: 0, height: 10 } }}
        >
          {spot && tip.side !== "none" ? (
            <View pointerEvents="none" style={{ position: "absolute", left: arrow, width: 16, height: 16, borderRadius: 3, backgroundColor: d.surface, transform: [{ rotate: "45deg" }], ...(tip.side === "below" ? { top: -6 } : { bottom: -6 }) }} />
          ) : null}
          <AppText variant="body" weight="bold" accessibilityRole="header" accessibilityLiveRegion="polite" style={{ color: d.ink, textAlign: align }}>{step.title}</AppText>
          <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{step.description}</AppText>
          <View style={{ flexDirection: row, alignItems: "center", gap: 4, flexWrap: "wrap" }}>
            <AppText testID="coach-step" variant="caption" weight="bold" style={{ color: d.muted, flexGrow: 1, textAlign: align }}>
              {steps.length > 1 ? t("coachStep").replace("{current}", String(index + 1)).replace("{total}", String(steps.length)) : ""}
            </AppText>
            {index > 0 ? link("coachBack", () => setIndex((i) => i - 1)) : null}
            {last ? null : link("coachSkip", end)}
            <Pressable testID="coach-next" accessibilityRole="button" onPress={() => (last ? end() : setIndex((i) => i + 1))} style={({ pressed }) => ({ minHeight: 44, borderRadius: 999, backgroundColor: d.teal, paddingHorizontal: 18, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.85 : 1 })}>
              <AppText variant="label" weight="bold" style={{ color: d.onTeal }}>{t(last ? "coachDone" : "coachNext")}</AppText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({ scrim: { position: "absolute", backgroundColor: SCRIM } });
