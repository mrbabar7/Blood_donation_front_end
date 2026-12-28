// The parts of a settings page: a heading, a card, and rows with an icon, a name and an arrow.
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import AppText from "./AppText";
import Icon from "./Icon";
import { Card } from "./DesignKit";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { MaterialSymbolName } from "../theme/materialSymbolPaths";

export function SettingsSection({ title, children }: { title: string; children: React.ReactNode }) {
  const { isRTL } = useLanguage();
  const d = useDesign();
  return (
    <View style={styles.section}>
      <AppText variant="h4" accessibilityRole="header" style={[styles.heading, { color: d.ink, textAlign: isRTL ? "right" : "left" }]}>{title}</AppText>
      <SettingsCard>{children}</SettingsCard>
    </View>
  );
}

/** A white card whose rows and pictures reach its edges. */
function SettingsCard({ children }: { children: React.ReactNode }) {
  return (
    <Card style={styles.card}>
      <View style={styles.clip}>{children}</View>
    </Card>
  );
}

export type SettingsRowProps = {
  label: string;
  onPress: () => void;
  symbol?: MaterialSymbolName;
  icon?: React.ComponentProps<typeof Icon>["name"];
  /** A short explanation under the name. */
  hint?: string;
  /** What is chosen or saved now, before the arrow. */
  value?: string;
  /** The last row of a card has no line under it. */
  last?: boolean;
  testID?: string;
};

export function SettingsRow({ label, onPress, symbol, icon, hint, value, last, testID }: SettingsRowProps) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[label, value, hint].filter(Boolean).join(", ")}
      style={({ pressed }) => [
        styles.row,
        { flexDirection: isRTL ? "row-reverse" : "row", backgroundColor: pressed ? d.canvasAlt : "transparent", borderBottomColor: d.divider, borderBottomWidth: last ? 0 : 1 },
      ]}
    >
      <View style={[styles.tile, { backgroundColor: d.tealTint }]}>
        <Icon symbol={symbol} name={icon} size={21} color={d.teal} />
      </View>
      <View style={styles.text}>
        <AppText variant="button" style={{ color: d.ink, textAlign: align }}>{label}</AppText>
        {!!hint && <AppText variant="label" weight="regular" style={{ color: d.muted, textAlign: align }}>{hint}</AppText>}
      </View>
      {!!value && <AppText variant="label" numberOfLines={1} style={{ color: d.muted }}>{value}</AppText>}
      <View style={isRTL && styles.mirror}>
        <Icon symbol="chevronRight" size={20} color={d.muted} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 24 },
  heading: { marginHorizontal: 4, marginBottom: 10 },
  card: { padding: 0, borderRadius: 20 },
  clip: { borderRadius: 19, overflow: "hidden" },
  row: { alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 10, paddingHorizontal: 14 },
  tile: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, minWidth: 0 },
  mirror: { transform: [{ scaleX: -1 }] },
});
