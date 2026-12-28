// The round button of every header: menu, back and notifications, with an optional count.
import React from "react";
import { Pressable, StyleSheet } from "react-native";
import { useDesign } from "../theme/redesign";
import CountBadge from "./CountBadge";

export default function RoundButton({ label, onPress, count = 0, testID, children }: { label: string; onPress?: () => void; count?: number; testID?: string; children: React.ReactNode }) {
  const d = useDesign();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={count > 0 ? `${label}, ${count}` : label}
      style={({ pressed }) => [styles.button, { backgroundColor: pressed ? d.tealTint : d.surface, borderColor: d.border }]}
    >
      {children}
      <CountBadge count={count} edge={d.canvas} style={styles.badge} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  badge: { top: -4, right: -4 },
});
