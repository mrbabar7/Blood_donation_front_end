// The one place that keeps content above the keyboard: its lower edge moves up by exactly the
// part the keyboard covers, on a screen as well as inside a sheet. Android draws the app behind
// the system bars and no longer shrinks the window for the keyboard, so every form needs this.
//
// Main buttons at the bottom never move: the keyboard opens over them, and they are there again
// when it closes. A screen passes them as `footer`; a sheet, which has to rise, says with `under`
// how much of its lower end stays behind the keyboard.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, LayoutAnimation, Platform, View, type KeyboardEvent, type ViewProps } from "react-native";
import { keyboardOverlap } from "../utils/keyboardOverlap";

const IOS = Platform.OS === "ios";

type Props = ViewProps & {
  /** The bar at the bottom of a screen. It keeps its place and the keyboard covers it. */
  footer?: React.ReactNode;
  /** How much of the lower end of the content the keyboard may cover. */
  under?: number;
};

export default function KeyboardSafeView({ style, onLayout, footer, under = 0, children, ...rest }: Props) {
  const box = useRef<View>(null);
  const top = useRef<number | null>(Keyboard.metrics()?.screenY ?? null);
  const [overlap, setOverlap] = useState(0);

  const measure = useCallback((move?: KeyboardEvent) => {
    if (top.current === null) return setOverlap(0);
    // The place on the screen, as the keyboard reports its own. measureInWindow counts from below
    // the status bar on Android, which left that much of the page behind the keyboard.
    box.current?.measure((_x, _y, _w, h, _px, y) => {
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

  const content = (
    <View
      ref={box}
      {...rest}
      onLayout={(e) => {
        measure();
        onLayout?.(e);
      }}
      style={[{ flex: 1 }, footer === undefined && style, { paddingBottom: Math.max(0, overlap - under) }]}
    >
      {children}
    </View>
  );
  // A footer that comes and goes (false, null) must not rebuild the form around the open keyboard
  if (footer === undefined) return content;
  return (
    <View style={[{ flex: 1 }, style]}>
      {content}
      {footer}
    </View>
  );
}
