// The app's bottom sheet. Every sheet is this one, so all of them behave the same way:
//  * the title and the main button (<StickyFooter>) stay in place while the content scrolls;
//  * while typing, the sheet rises until the keyboard covers only its footer;
//  * nothing is hidden behind the phone's own buttons;
//  * the scrim, the close button, a drag down and Android Back close it, unless `busy`;
//  * when something is refused, the reason is shown inside the sheet, where it is seen.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Animated, Dimensions, Modal, PanResponder, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppButton from "./AppButton";
import AppText from "./AppText";
import Icon from "./Icon";
import KeyboardSafeView from "./KeyboardSafeView";
import KeyboardScroll, { type KeyboardScrollProps } from "./KeyboardScroll";
import { createSlot } from "./slot";
import StickyFooter, { StickyFooterOutlet, StickyFooterScope } from "./StickyFooter";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { useKeyboardShown } from "../hooks/useKeyboardShown";
import { useNearEndScope } from "../hooks/useNearEnd";
import { useReduceMotion } from "../hooks/useReduceMotion";

const titleSlot = createSlot();
/** The title of a sheet, set by its content. */
export function SheetTitle({ children }: { children: string }) {
  return <titleSlot.Fill>{children}</titleSlot.Fill>;
}

/** The end of what the sheet was for: it stays open and says so. */
export function SheetDone({ title, body, onDone }: { title: string; body?: string; onDone: () => void }) {
  const d = useDesign();
  const { t } = useLanguage();
  return (
    <View accessibilityLiveRegion="polite" style={styles.done}>
      <View style={[styles.doneTile, { backgroundColor: d.okBg }]}><Icon name="checkmark-circle-outline" size={32} color={d.teal} /></View>
      <AppText variant="h3" weight="bold" style={{ color: d.ink, textAlign: "center" }}>{title}</AppText>
      {body ? <AppText variant="button" weight="medium" style={{ color: d.text2, textAlign: "center" }}>{body}</AppText> : null}
      <StickyFooter><AppButton label={t("doneLabel")} onPress={onDone} /></StickyFooter>
    </View>
  );
}

const SIDE = 20;
/** Dragged down this far, the sheet closes. */
const CLOSE_AT = 80;

export type BottomSheetProps = {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  testID: string;
  error?: string | null;
  /** Something is being sent: it can't be closed. */
  busy?: boolean;
  /** Beside the title, for example "Reset". */
  action?: { label: string; onPress: () => void; testID?: string };
  /** Opens at this share of the screen instead of the height of its content. */
  height?: `${number}%`;
  /** False when the content has a list of its own. */
  scroll?: boolean;
  scrollProps?: KeyboardScrollProps;
};

export default function BottomSheet(p: BottomSheetProps) {
  const still = useReduceMotion();
  return (
    <Modal visible={p.visible} transparent statusBarTranslucent navigationBarTranslucent animationType={still ? "none" : "fade"} onRequestClose={p.busy ? () => {} : p.onClose}>
      <titleSlot.Scope>
        <StickyFooterScope>
          <Panel {...p} still={still} />
        </StickyFooterScope>
      </titleSlot.Scope>
    </Modal>
  );
}

function Panel({ onClose, children, testID, error, busy = false, action, height, scroll = true, scrollProps, still }: BottomSheetProps & { still: boolean }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const insets = useSafeAreaInsets();
  const typing = useKeyboardShown();
  const near = useNearEndScope();
  const [foot, setFoot] = useState(0);
  const heading = titleSlot.useFilled();
  const row = isRTL ? "row-reverse" : "row";

  const down = useRef(new Animated.Value(0)).current;
  const live = useRef({ onClose, busy });
  live.current = { onClose, busy };
  useLayoutEffect(() => {
    if (still) return;
    down.setValue(Dimensions.get("window").height / 2);
    Animated.timing(down, { toValue: 0, duration: 240, useNativeDriver: true }).start();
    // It slides in once, when it opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const back = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(back.current), []);
  const drag = useMemo(() => {
    const rest = () => Animated.timing(down, { toValue: 0, duration: 160, useNativeDriver: true }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => g.dy > 6 && g.dy > Math.abs(g.dx) && !live.current.busy,
      onPanResponderMove: (_e, g) => down.setValue(Math.max(0, g.dy)),
      onPanResponderTerminate: rest,
      onPanResponderRelease: (_e, g) => {
        if (g.dy < CLOSE_AT && g.vy < 0.8) return rest();
        live.current.onClose();
        // Still open: the screen kept it, so it comes back up
        back.current = setTimeout(rest, 350);
      },
    });
  }, [down]);

  const body = <near.NearEndScope>{children}</near.NearEndScope>;
  return (
    <KeyboardSafeView under={foot} style={{ justifyContent: "flex-end", paddingTop: insets.top + 12 }}>
      <Pressable testID={`${testID}-scrim`} accessibilityRole="button" accessibilityLabel={t("closeLabel")} disabled={busy} style={[StyleSheet.absoluteFill, { backgroundColor: d.scrim }]} onPress={onClose} />
      <Animated.View
        testID={testID}
        accessibilityViewIsModal
        style={[styles.sheet, { backgroundColor: d.surface, height: height && typing ? "100%" : height, maxHeight: typing ? "100%" : "94%", transform: [{ translateY: down }] }]}
      >
        <View {...drag.panHandlers}>
          <View style={[styles.handle, { backgroundColor: d.border }]} />
          {heading ? (
            <View style={[styles.head, { flexDirection: row }, isRTL ? { paddingRight: SIDE, paddingLeft: 12 } : { paddingLeft: SIDE, paddingRight: 12 }]}>
              <AppText variant="h3" weight="bold" accessibilityRole="header" numberOfLines={3} style={[styles.title, { color: d.ink, textAlign: isRTL ? "right" : "left" }, isRTL && { lineHeight: 34 }]}>{heading}</AppText>
              {action ? (
                <Pressable testID={action.testID} accessibilityRole="button" onPress={action.onPress} style={styles.action}>
                  <AppText variant="button" weight="bold" style={{ color: d.teal }}>{action.label}</AppText>
                </Pressable>
              ) : null}
              <Pressable testID={`${testID}-close`} accessibilityRole="button" accessibilityLabel={t("closeLabel")} disabled={busy} onPress={onClose} style={({ pressed }) => [styles.close, { opacity: busy ? 0.4 : pressed ? 0.6 : 1 }]}>
                <Icon name="close" size={24} color={d.text2} />
              </Pressable>
            </View>
          ) : (
            <View style={{ height: 14 }} />
          )}
        </View>
        {/* Above the content, so it is seen wherever that was scrolled to */}
        {error ? (
          <View testID={`${testID}-error`} accessibilityRole="alert" style={[styles.error, { flexDirection: row, backgroundColor: d.redTint }]}>
            <Icon name="alert-circle-outline" size={20} color={d.errorInk} />
            <AppText variant="body" weight="medium" style={{ flex: 1, color: d.errorInk, textAlign: isRTL ? "right" : "left" }}>{error}</AppText>
          </View>
        ) : null}
        {scroll ? (
          <KeyboardScroll {...near.scrollProps} {...scrollProps} area={{ flexShrink: 1, flexGrow: height ? 1 : 0 }} contentContainerStyle={styles.body}>
            {body}
          </KeyboardScroll>
        ) : (
          <View style={{ flexShrink: 1, flexGrow: height ? 1 : 0, paddingHorizontal: SIDE }}>{body}</View>
        )}
        <View onLayout={(e) => setFoot(e.nativeEvent.layout.height)}>
          <StickyFooterOutlet padding={SIDE} />
        </View>
      </Animated.View>
    </KeyboardSafeView>
  );
}

const styles = StyleSheet.create({
  sheet: { width: "100%", maxWidth: 640, alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: "hidden" },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, marginTop: 10 },
  head: { alignItems: "center", gap: 4, paddingVertical: 8 },
  title: { flex: 1, fontSize: 20, lineHeight: 26 },
  action: { minHeight: 44, justifyContent: "center", paddingHorizontal: 8 },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  error: { alignItems: "flex-start", gap: 10, marginHorizontal: SIDE, marginTop: 4, marginBottom: 8, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14 },
  done: { alignItems: "center", gap: 8, paddingVertical: 20 },
  doneTile: { width: 64, height: 64, borderRadius: 18, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  body: { paddingHorizontal: SIDE, paddingTop: 4, paddingBottom: 20, gap: 12 },
});
