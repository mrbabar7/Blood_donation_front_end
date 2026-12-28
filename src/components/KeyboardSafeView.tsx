// The one place that keeps content above the keyboard: its lower edge moves up by exactly the
// part the keyboard covers, on a screen as well as inside a sheet. Android draws the app behind
// the system bars and no longer shrinks the window for the keyboard, so every form needs this.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, LayoutAnimation, Platform, View, type KeyboardEvent, type ViewProps } from "react-native";
import { keyboardOverlap } from "../utils/keyboardOverlap";

const IOS = Platform.OS === "ios";

export default function KeyboardSafeView({ style, onLayout, children, ...rest }: ViewProps) {
  const box = useRef<View>(null);
  const top = useRef<number | null>(Keyboard.metrics()?.screenY ?? null);
  const [overlap, setOverlap] = useState(0);

  const measure = useCallback((move?: KeyboardEvent) => {
    if (top.current === null) return setOverlap(0);
    box.current?.measureInWindow((_x, y, _w, h) => {
      if (!h) return;
      if (IOS && move?.duration) LayoutAnimation.configureNext({ duration: move.duration, update: { type: LayoutAnimation.Types.keyboard } });
      // The keyboard may have closed while the view was being measured
      setOverlap(keyboardOverlap(y + h, top.current));
    });
  }, []);

  useEffect(() => {
    const shown = Keyboard.addListener(IOS ? "keyboardWillChangeFrame" : "keyboardDidShow", (e) => {
      top.current = e.endCoordinates.screenY;
      measure(e);
    });
    const hidden = Keyboard.addListener(IOS ? "keyboardWillHide" : "keyboardDidHide", () => {
      top.current = null;
      measure();
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [measure]);

  return (
    <View
      ref={box}
      {...rest}
      onLayout={(e) => {
        measure();
        onLayout?.(e);
      }}
      style={[{ flex: 1 }, style, { paddingBottom: overlap }]}
    >
      {children}
    </View>
  );
}
