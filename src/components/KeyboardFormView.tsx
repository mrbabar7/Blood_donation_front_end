import React from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ScrollViewProps,
  StyleSheet,
} from "react-native";
import { useAppTheme } from "../theme/ThemeContext";

type Props = ScrollViewProps & {
  // Only needed if a native header sits above this view; the app's screens
  // draw their own headers inside the scroll content, so 0 is right for them.
  keyboardVerticalOffset?: number;
  scrollRef?: React.Ref<ScrollView>;
  /** A bar under the form; it stays above the keyboard too. */
  footer?: React.ReactNode;
};

// Standard wrapper for every screen that hosts text inputs.
//
// - KeyboardAvoidingView keeps the focused field above the on-screen keyboard
//   ("padding" on iOS, "height" on Android).
// - keyboardShouldPersistTaps="handled" lets a tap on a button/dropdown work
//   on the FIRST tap while the keyboard is open (the default, "never", makes
//   the first tap only dismiss the keyboard) and stops the tap from blurring
//   the field being typed in.
//
// This is declared once at module level so its identity never changes between
// renders — a screen re-rendering on every keystroke therefore can't remount
// the inputs inside it (the classic cause of focus flicker).
export default function KeyboardFormView({
  children,
  style,
  keyboardVerticalOffset = 0,
  scrollRef,
  footer,
  keyboardShouldPersistTaps = "handled",
  ...rest
}: Props) {
  const { theme } = useAppTheme();
  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.bg }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={keyboardVerticalOffset}
    >
      <ScrollView
        ref={scrollRef}
        style={[styles.flex, style]}
        keyboardShouldPersistTaps={keyboardShouldPersistTaps}
        {...rest}
      >
        {children}
      </ScrollView>
      {footer}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
