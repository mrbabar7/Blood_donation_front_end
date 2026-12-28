// The red count on the bell and on the tabs. Nothing is drawn for zero. The number is read
// out by the button it stands on.
import React from "react";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { F } from "../theme/fonts";

export default function CountBadge({ count, edge, style }: { count: number; /** The colour behind it, for its outline. */ edge: string; style?: StyleProp<ViewStyle> }) {
  if (!(count > 0)) return null;
  return (
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.badge, { borderColor: edge }, style]}>
      <Text maxFontSizeMultiplier={1} style={styles.text}>{count > 9 ? "9+" : count}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { position: "absolute", minWidth: 20, height: 20, borderRadius: 10, borderWidth: 2, paddingHorizontal: 4, backgroundColor: "#C4223B", alignItems: "center", justifyContent: "center" },
  text: { color: "#FFFFFF", fontFamily: F.sansBold, fontSize: 10, lineHeight: 14, includeFontPadding: false, textAlign: "center" },
});
