import React, { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDesign } from "../theme/redesign";
import { cardDepth } from "../theme/depth";
import { useLanguage } from "../context/LanguageContext";
import { useReduceMotion } from "../hooks/useReduceMotion";
import AppText from "./AppText";
import Icon from "./Icon";

// Small self-dismissing confirmation at the top of the screen. It never blocks touches
// (except on its own button), announces itself to screen readers, and follows RTL.
//
// On one screen:   const { toast, showToast } = useActionToast(); ... {toast}
// App-wide, for a message that must survive a change of screen: context/ToastContext.
const VISIBLE_MS = 2500;
/** With a button there must be time to read and press it. */
const VISIBLE_WITH_ACTION_MS = 7000;

export type ToastMessage = {
  title: string;
  body?: string;
  tone?: "ok" | "failed";
  action?: { label: string; onPress: () => void };
};

type Shown = ToastMessage & { n: number };

export function useActionToast() {
  const [message, setMessage] = useState<Shown | null>(null);
  const showToast = useCallback((m: string | ToastMessage) => setMessage((old) => ({ ...(typeof m === "string" ? { title: m } : m), n: (old?.n ?? 0) + 1 })), []);
  const hide = useCallback((n: number) => setMessage((m) => (m?.n === n ? null : m)), []);
  return { toast: <ActionToast message={message} onHide={hide} />, showToast };
}

function ActionToast({ message, onHide }: { message: Shown | null; onHide: (n: number) => void }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const insets = useSafeAreaInsets();
  const still = useReduceMotion();
  const shown = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!message) return;
    const { n, title, body, action } = message;
    shown.setValue(still ? 1 : 0);
    if (!still) Animated.timing(shown, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    // Android announces it through the live region below
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility([title, body].filter(Boolean).join(". "));
    const timer = setTimeout(() => {
      if (still) return onHide(n);
      Animated.timing(shown, { toValue: 0, duration: 220, useNativeDriver: true }).start(({ finished }) => finished && onHide(n));
    }, action ? VISIBLE_WITH_ACTION_MS : VISIBLE_MS);
    return () => clearTimeout(timer); // unmount / replaced message: nothing leaks
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [message?.n]);

  if (!message) return null;
  const { title, body, tone = "ok", action } = message;
  const align = isRTL ? "right" : "left";
  return (
    <Animated.View
      testID="toast"
      pointerEvents={action ? "box-none" : "none"}
      accessibilityLiveRegion="polite"
      style={[styles.wrap, { top: insets.top + 8, opacity: shown, transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }] }]}
    >
      <View style={[styles.card, cardDepth(d.dark, 3), { backgroundColor: d.surface, borderColor: d.border, flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <View style={[styles.tile, { backgroundColor: tone === "ok" ? d.buttonBottom : d.redTint }]}>
          <Icon symbol={tone === "ok" ? "check" : "warning"} size={20} color={tone === "ok" ? "#FFFFFF" : d.red} />
        </View>
        <View accessible accessibilityRole="alert" style={styles.text}>
          <AppText variant="button" style={{ color: d.ink, textAlign: align }}>{title}</AppText>
          {!!body && <AppText variant="label" weight="regular" style={{ color: d.text2, textAlign: align }}>{body}</AppText>}
        </View>
        {action && (
          <Pressable
            testID="toast-action"
            accessibilityRole="button"
            onPress={() => {
              onHide(message.n);
              action.onPress();
            }}
            style={({ pressed }) => [styles.action, { backgroundColor: d.tealTint, opacity: pressed ? 0.7 : 1 }]}
          >
            <AppText variant="button" style={{ color: d.teal }}>{action.label}</AppText>
          </Pressable>
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 16, right: 16, alignItems: "center", zIndex: 50 },
  card: { width: "100%", maxWidth: 480, alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 18, borderWidth: 1 },
  tile: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, minWidth: 0 },
  action: { minHeight: 44, borderRadius: 30, paddingHorizontal: 16, alignItems: "center", justifyContent: "center" },
});
