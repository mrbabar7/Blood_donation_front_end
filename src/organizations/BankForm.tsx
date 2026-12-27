// A page with inputs: it stays above the keyboard on both systems, and the input being filled
// in is always moved into view. `footer` stands above the keyboard too.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View, type ScrollViewProps } from "react-native";
import { PAGE_END } from "./BankKit";
import { scrollToShow } from "./keyboardScroll";

const ios = Platform.OS === "ios";

export default function BankForm({ children, footer, contentContainerStyle, onScroll, ...scroll }: ScrollViewProps & { footer?: React.ReactNode }) {
  const [keyboard, setKeyboard] = useState(false);
  const list = useRef<ScrollView>(null);
  const area = useRef<View>(null);
  const offset = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const showInput = useCallback(() => {
    clearTimeout(timer.current);
    // Once the page has made room for the keyboard.
    timer.current = setTimeout(() => {
      const input = TextInput.State.currentlyFocusedInput?.();
      if (!input || !area.current) return;
      area.current.measureInWindow((_x, top, _w, height) =>
        input.measureInWindow((_ix, y, _iw, tall) => {
          const to = scrollToShow({ offset: offset.current, top, height, y, tall });
          if (to !== null) list.current?.scrollTo({ y: to, animated: true });
        }),
      );
    }, 80);
  }, []);

  // Android draws the app behind the keyboard, so the window doesn't shrink by itself. The space is
  // only kept while the keyboard is open: Android can leave some of it behind afterwards.
  useEffect(() => {
    const subs = [
      Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", () => { setKeyboard(true); showInput(); }),
      Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboard(false)),
    ];
    return () => {
      clearTimeout(timer.current);
      subs.forEach((s) => s.remove());
    };
  }, [showInput]);

  return (
    <KeyboardAvoidingView style={styles.fill} behavior="padding" enabled={ios || keyboard}>
      <View ref={area} collapsable={false} style={styles.fill} onLayout={() => keyboard && showInput()} onFocus={() => keyboard && showInput()}>
        <ScrollView
          ref={list}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={ios ? "interactive" : "none"}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          {...scroll}
          onScroll={(e) => { offset.current = e.nativeEvent.contentOffset.y; onScroll?.(e); }}
          contentContainerStyle={[styles.content, contentContainerStyle]}
        >
          {children}
        </ScrollView>
      </View>
      {footer}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: PAGE_END },
});
