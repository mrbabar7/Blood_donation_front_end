// A page with inputs: it stays above the keyboard on both systems, and the input being filled
// in is always moved into view. `footer` keeps its place and the keyboard covers it.
import React from "react";
import { StyleSheet, type ScrollViewProps } from "react-native";
import KeyboardSafeView from "../components/KeyboardSafeView";
import KeyboardScroll from "../components/KeyboardScroll";
import { PAGE_END } from "./BankKit";

export default function BankForm({ footer, contentContainerStyle, ...scroll }: ScrollViewProps & { footer?: React.ReactNode }) {
  return (
    <KeyboardSafeView footer={footer}>
      <KeyboardScroll {...scroll} contentContainerStyle={[styles.content, contentContainerStyle]} />
    </KeyboardSafeView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: PAGE_END },
});
