// First-visit guidance (board 22; onboarding specification): a small tip anchored to the
// real control, with progress, Back, Skip and Next. It never covers the control, brings
// controls further down into view, waits for any popup to close, and shows each step once
// on this installation.
//
// The screen decides what is explained: a step is offered only while its control is rendered
// and has a size. A step whose control isn't there is left for a later visit, never ticked off.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppText from "./AppText";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { usePopupTurn } from "../hooks/usePopupTurn";
import type { CoachScroller } from "../hooks/useCoachScroll";
import { coachArea, placeTip, sameRect, scrollBy, spotlight, type CoachRect } from "../utils/coachModel";
import { markGuided, stepsGuided } from "../utils/coachProgress";

export type CoachStep = {
  /** Remembers that this step was seen; unique on its screen and never changed. */
  id: string;
  title: string;
  description: string;
  /** The control the step explains. */
  target: React.RefObject<View | null>;
  /** False while what the step says doesn't apply to this user, even though the control is there. */
  when?: boolean;
  /** The control doesn't move with the page (a header button, the bar above the tabs). */
  fixed?: boolean;
};

const RING = "#7CE0BE";
const SCRIM = "rgba(9,30,25,0.55)";
/** How often a control is measured while it settles, and then while its tip is open. */
const SETTLE_MS = 90;
const WATCH_MS = 300;
/** Controls that aren't there after this many tries are left for another visit. */
const LOOKS = 10;
const TRIES = 8;

/** Where a control is on the screen, or null when it isn't rendered. `measure` counts from the top of the screen, as the
 *  guidance's own window does; `measureInWindow` leaves the status bar out on Android, which put the ring too high. */
const measure = (step: CoachStep | undefined) =>
  new Promise<CoachRect | null>((done) => {
    const node = step && step.when !== false ? step.target.current : null;
    if (!node) return done(null);
    node.measure((_x, _y, width, height, x, y) => done(width > 0 && height > 0 ? { x, y, width, height } : null));
  });

export default function CoachMarks({ active, screen, steps, scroller }: { active: boolean; screen: string; steps: CoachStep[]; scroller?: CoachScroller }) {
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const ready = active && focused;
  const latest = useRef(steps);
  latest.current = steps;
  // The steps not seen yet whose controls are on the screen now
  const [offered, setOffered] = useState<string[]>([]);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let before = "";
    const look = async (seen: ReadonlySet<string>, left: number) => {
      const fresh = latest.current.filter((s) => !seen.has(s.id));
      const rects = await Promise.all(fresh.map(measure));
      if (!live || !fresh.length) return;
      const ids = fresh.filter((_, i) => rects[i]).map((s) => s.id);
      // Twice the same: the screen has stopped filling in
      if (ids.length && ids.join() === before) return setOffered(ids);
      before = ids.join();
      if (left > 1) timer = setTimeout(() => void look(seen, left - 1), WATCH_MS);
    };
    void stepsGuided(screen, latest.current.map((s) => s.id)).then((seen) => {
      if (live) void look(seen, LOOKS);
    });
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
      setOffered([]);
    };
  }, [ready, screen]);

  const turn = usePopupTurn(`guide:${screen}`, ready && offered.length ? "wants" : "none");
  if (!turn || !ready || !offered.length) return null;
  return <Tour ids={offered} steps={steps} scroller={scroller} onSeen={(ids) => markGuided(screen, ids)} onEnd={() => setOffered([])} />;
}

function Tour({ ids, steps: all, scroller, onSeen, onEnd }: { ids: string[]; steps: CoachStep[]; scroller?: CoachScroller; onSeen: (ids: string[]) => void; onEnd: () => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const insets = useSafeAreaInsets();
  // The window this guidance is drawn in: known once it is laid out, and again after a rotation
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  // Fixed when the guidance opens, so the step count doesn't grow half-way; a control that goes away leaves it
  const [list, setList] = useState(ids);
  const [index, setIndex] = useState(0);
  const [spot, setSpot] = useState<CoachRect | null>(null);
  const [tipHeight, setTipHeight] = useState(0);
  const moved = useRef(false);
  const id = list[index];
  const step = all.find((s) => s.id === id);
  const steps = useRef(all);
  steps.current = all;

  const end = useCallback(() => {
    if (moved.current) scroller?.toTop();
    onEnd();
  }, [onEnd, scroller]);
  // Closing or skipping is an answer to the steps on offer, not to those whose controls weren't there
  const skip = () => {
    onSeen(list);
    end();
  };
  const next = () => {
    onSeen([id]);
    if (index === list.length - 1) end();
    else setIndex(index + 1);
  };

  const ended = useRef(end);
  ended.current = end;
  const width = size?.width ?? 0;
  const height = size?.height ?? 0;
  const { top, bottom } = insets;
  useEffect(() => {
    if (!width || !height || !id) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last: CoachRect | null = null;
    let shown: CoachRect | null = null;
    let scrolled = false;
    let missed = 0;
    const area = coachArea(width, height, { top, bottom });
    setSpot(null);
    const watch = async () => {
      const now = steps.current.find((s) => s.id === id);
      const rect = await measure(now);
      if (!live) return;
      const settled = !!rect && !!last && sameRect(rect, last);
      last = rect;
      let lit = rect && settled ? spotlight(rect, area) : null;
      if (rect && settled && !scrolled && scroller && !now?.fixed) {
        // Once for each step and window size: a page can end before the control reaches its place
        scrolled = true;
        const dy = scrollBy(rect, area);
        if (dy) {
          moved.current = true;
          scroller.by(dy);
          last = null;
          lit = null;
        }
      } else if (!rect || (settled && !lit)) missed += 1;
      if (lit) {
        missed = 0;
        if (!shown || !sameRect(lit, shown)) setSpot((shown = lit));
      } else if (missed >= TRIES) {
        // Gone, or it can't be brought into view: not marked as seen, so another visit can show it
        const rest = list.filter((x) => x !== id);
        if (!rest.length) return ended.current();
        setIndex(Math.min(index, rest.length - 1));
        setList(rest);
        return;
      }
      timer = setTimeout(() => void watch(), shown && lit ? WATCH_MS : SETTLE_MS);
    };
    void watch();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [id, index, list, scroller, width, height, top, bottom]);

  if (!step) return null;
  const last = index === list.length - 1;
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";
  const tip = placeTip(spot, tipHeight, coachArea(width, height, { top, bottom }));
  const visible = !!spot && tipHeight > 0;
  const tipWidth = Math.min(width - 24, 420);
  // Beside its control on a wide screen, and always inside the window
  const middle = spot ? spot.x + spot.width / 2 : width / 2;
  const tipLeft = Math.max(12, Math.min(width - 12 - tipWidth, middle - tipWidth / 2));
  const arrow = Math.max(18, Math.min(tipWidth - 34, middle - tipLeft - 8));
  const link = (key: "coachBack" | "coachSkip", onPress: () => void) => (
    <Pressable testID={`coach-${key === "coachBack" ? "back" : "skip"}`} accessibilityRole="button" onPress={onPress} style={{ minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 }}>
      <AppText variant="label" weight="bold" style={{ color: d.dark ? d.teal : "#0B5C49" }}>{t(key)}</AppText>
    </Pressable>
  );

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent supportedOrientations={["portrait", "landscape"]} onRequestClose={skip}>
      <View style={{ flex: 1 }} testID="coach" onLayout={(e) => { const box = e.nativeEvent.layout; setSize({ width: box.width, height: box.height }); }}>
        {spot ? (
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

        {width ? (
        <View
          testID="coach-tip"
          accessibilityViewIsModal
          pointerEvents={visible ? "auto" : "none"}
          onLayout={(e) => setTipHeight(e.nativeEvent.layout.height)}
          style={{ position: "absolute", left: tipLeft, width: tipWidth, top: tip.top, opacity: visible ? 1 : 0, backgroundColor: d.surface, borderRadius: 16, padding: 14, paddingBottom: 8, gap: 4, elevation: 12, shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 15, shadowOffset: { width: 0, height: 10 } }}
        >
          {spot ? (
            <View pointerEvents="none" style={{ position: "absolute", left: arrow, width: 16, height: 16, borderRadius: 3, backgroundColor: d.surface, transform: [{ rotate: "45deg" }], ...(tip.side === "below" ? { top: -6 } : { bottom: -6 }) }} />
          ) : null}
          <AppText variant="body" weight="bold" accessibilityRole="header" accessibilityLiveRegion="polite" style={{ color: d.ink, textAlign: align }}>{step.title}</AppText>
          <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{step.description}</AppText>
          <View style={{ flexDirection: row, alignItems: "center", gap: 4, flexWrap: "wrap" }}>
            <AppText testID="coach-step" variant="caption" weight="bold" style={{ color: d.muted, flexGrow: 1, textAlign: align }}>
              {list.length > 1 ? t("coachStep").replace("{current}", String(index + 1)).replace("{total}", String(list.length)) : ""}
            </AppText>
            {index > 0 ? link("coachBack", () => setIndex((i) => i - 1)) : null}
            {last ? null : link("coachSkip", skip)}
            <Pressable testID="coach-next" accessibilityRole="button" onPress={next} style={({ pressed }) => ({ minHeight: 44, borderRadius: 999, backgroundColor: d.teal, paddingHorizontal: 18, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.85 : 1 })}>
              <AppText variant="label" weight="bold" style={{ color: d.onTeal }}>{t(last ? "coachDone" : "coachNext")}</AppText>
            </Pressable>
          </View>
        </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({ scrim: { position: "absolute", backgroundColor: SCRIM } });
