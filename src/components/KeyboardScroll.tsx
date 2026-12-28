// The scrolling part of a form or a sheet: when the keyboard opens, or another input is chosen,
// the input being filled in is moved into view. Goes inside a <KeyboardSafeView>.
import React, { useCallback, useEffect, useRef } from "react";
import { Keyboard, Platform, ScrollView, TextInput, View, type ScrollViewProps, type StyleProp, type ViewStyle } from "react-native";
import { useKeyboardShown } from "../hooks/useKeyboardShown";
import { scrollToShow } from "../utils/keyboardScroll";

const ios = Platform.OS === "ios";

export type KeyboardScrollProps = ScrollViewProps & {
  ref?: React.Ref<ScrollView>;
  /** The space the list takes; it fills its parent when left out. */
  area?: StyleProp<ViewStyle>;
};

export default function KeyboardScroll({ ref, area: areaStyle = { flex: 1 }, onScroll, children, ...rest }: KeyboardScrollProps) {
  const keyboard = useKeyboardShown();
  const list = useRef<ScrollView>(null);
  const area = useRef<View>(null);
  const offset = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const showInput = useCallback(() => {
    clearTimeout(timer.current);
    // Once the page has made room for the keyboard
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
  useEffect(() => {
    const sub = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", showInput);
    return () => {
      clearTimeout(timer.current);
      sub.remove();
    };
  }, [showInput]);

  return (
    <View ref={area} collapsable={false} style={areaStyle} onLayout={() => keyboard && showInput()} onFocus={() => keyboard && showInput()}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={ios ? "interactive" : "none"}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        {...rest}
        ref={(node) => {
          list.current = node;
          if (typeof ref === "function") ref(node);
          else if (ref) ref.current = node;
        }}
        onScroll={(e) => {
          offset.current = e.nativeEvent.contentOffset.y;
          onScroll?.(e);
        }}
      >
        {children}
      </ScrollView>
    </View>
  );
}
