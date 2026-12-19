import React, { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Text, View, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { textStyle } from "../theme/typography";
import Icon from "./Icon";

// Small self-dismissing confirmation banner (no toast component existed).
// Usage:  const { toast, showToast } = useActionToast();
//         ... showToast(t("requestAcceptedToast")) ... {toast}
// Sits at the top, never blocks touches (pointerEvents none), announces itself
// to screen readers, and follows RTL.
const VISIBLE_MS = 2500;

export function useActionToast() {
  const [message, setMessage] = useState<{ text: string; n: number } | null>(null);
  const showToast = useCallback((text: string) => setMessage((m) => ({ text, n: (m?.n ?? 0) + 1 })), []);
  const hide = useCallback(() => setMessage(null), []);
  return { toast: <ActionToast message={message} onHide={hide} />, showToast };
}

function ActionToast({ message, onHide }: { message: { text: string; n: number } | null; onHide: () => void }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const insets = useSafeAreaInsets();
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!message) return;
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }).start(({ finished }) => finished && onHide());
    }, VISIBLE_MS);
    return () => clearTimeout(timer); // unmount / replaced message: nothing leaks
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [message?.n]);

  if (!message) return null;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={[styles.wrap, { top: insets.top + 8, opacity }]}
    >
      <View style={[styles.card, { backgroundColor: d.surface, borderColor: d.border, flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <Icon name="checkmark-circle" size={20} color={d.green} />
        <Text style={{ ...textStyle("label", "semibold"), color: d.ink, marginHorizontal: 8, flexShrink: 1, textAlign: isRTL ? "right" : "left" }}>
          {message.text}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 16, right: 16, alignItems: "center", zIndex: 50 },
  card: { alignItems: "center", paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, borderWidth: 1, maxWidth: "100%", elevation: 4, shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
});
