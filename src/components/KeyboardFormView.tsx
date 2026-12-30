import React from "react";
import { type ScrollView, type ScrollViewProps } from "react-native";
import KeyboardSafeView from "./KeyboardSafeView";
import KeyboardScroll from "./KeyboardScroll";
import { BottomInset } from "./StickyFooter";
import { useAppTheme } from "../theme/ThemeContext";

// Standard wrapper for every screen that hosts text inputs: the focused field stays above the
// keyboard, and a tap on a button works on the first tap while the keyboard is open.
export default function KeyboardFormView({ scrollRef, footer, children, ...rest }: ScrollViewProps & {
  scrollRef?: React.Ref<ScrollView>;
  /** A bar under the form; it keeps its place and the keyboard covers it. Null when the screen has the tab bar
   *  below it; left out, the end of the page stays clear of the phone's own buttons. */
  footer?: React.ReactNode;
}) {
  const { theme } = useAppTheme();
  return (
    <KeyboardSafeView style={{ backgroundColor: theme.bg }} footer={footer}>
      <KeyboardScroll ref={scrollRef} {...rest}>
        {children}
        {footer === undefined ? <BottomInset /> : null}
      </KeyboardScroll>
    </KeyboardSafeView>
  );
}
