// Keeps the main button in reach under content that scrolls: the sheet or screen puts
// <StickyFooterOutlet/> below its ScrollView inside <StickyFooterScope>, and <StickyFooter>
// anywhere inside shows its content there. Without a scope it stays in place.
import React from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useKeyboardShown } from "../hooks/useKeyboardShown";
import { useDesign } from "../theme/redesign";
import { createSlot } from "./slot";

const footer = createSlot();
export const StickyFooterScope = footer.Scope;

/** `padding` is the space on both sides; a sheet is wider spaced than a screen. */
export function StickyFooterOutlet({ padding }: { padding?: number }) {
  const node = footer.useFilled();
  return node ? <FooterBar testID="lc-sticky-footer" padding={padding}>{node}</FooterBar> : <BottomInset />;
}

/** Clear of the phone's own buttons; the open keyboard already covers those. */
export function BottomInset() {
  const { bottom } = useSafeAreaInsets();
  return <View style={{ height: useKeyboardShown() ? 0 : bottom }} />;
}

/** The bar at the bottom of a screen that keeps its main button in reach. */
export function FooterBar({ children, testID, padding = 16 }: { children: React.ReactNode; testID?: string; padding?: number }) {
  const d = useDesign();
  return (
    <View testID={testID} style={{ backgroundColor: d.surface, borderTopWidth: 1, borderTopColor: d.divider, paddingHorizontal: padding, paddingTop: 12, paddingBottom: 12 }}>
      {children}
      <BottomInset />
    </View>
  );
}

export default footer.Fill;
