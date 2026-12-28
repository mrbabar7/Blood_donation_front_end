// The bottom sheet of the campaign and appointment screens (boards 18, 19, 20, 26): a
// scrim that closes it, a grab handle and, when the server refuses, the reason inside
// the sheet, where it is seen.
import React from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from "react-native";
import AppText from "./AppText";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { useReduceMotion } from "../hooks/useReduceMotion";
import { useNearEndScope } from "../hooks/useNearEnd";
import { StickyFooterOutlet, StickyFooterScope } from "./StickyFooter";

export default function LifecycleSheet({ visible, onClose, error, children, testID, hasInput = false }: {
  visible: boolean; onClose: () => void; error?: string | null; children: React.ReactNode; testID: string;
  /** Something is typed in it: it stays above the keyboard. */
  hasInput?: boolean;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const still = useReduceMotion();
  const { NearEndScope, scrollProps } = useNearEndScope();
  return (
    <Modal visible={visible} transparent animationType={still ? "none" : "slide"} onRequestClose={onClose}>
      <KeyboardAvoidingView enabled={hasInput} style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Pressable testID={`${testID}-scrim`} style={{ flex: 1, minHeight: 60, backgroundColor: d.scrim }} onPress={onClose} />
      <View style={{ backgroundColor: d.canvasAlt, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: "88%" }}>
        <StickyFooterScope>
        <View style={{ alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: d.dot, marginTop: 10 }} />
        {/* Above the list, so it is seen wherever the list was scrolled to */}
        {error ? (
          <View testID={`${testID}-error`} accessibilityRole="alert" style={{ marginHorizontal: 18, marginTop: 12, backgroundColor: "#2B1B1E", borderRadius: 14, padding: 12 }}>
            <AppText variant="bodySmall" style={{ color: "#FFFFFF", textAlign: isRTL ? "right" : "left" }}>{error}</AppText>
          </View>
        ) : null}
        <ScrollView {...scrollProps} style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingBottom: 30, gap: 12 }}>
          <NearEndScope>{children}</NearEndScope>
        </ScrollView>
        <StickyFooterOutlet />
        </StickyFooterScope>
      </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function SheetTitle({ children }: { children: string }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  return <AppText variant="h3" weight="bold" accessibilityRole="header" style={{ color: d.ink, textAlign: isRTL ? "right" : "left" }}>{children}</AppText>;
}
