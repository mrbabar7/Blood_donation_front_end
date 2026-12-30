// The parts of a settings page: a heading, a card, and rows with an icon, a name and an arrow,
// a switch or a choice.
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import AppText from "./AppText";
import Icon from "./Icon";
import { Card, LargeButton, Toggle } from "./DesignKit";
import Skeleton, { SkeletonGroup } from "./Skeleton";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { MaterialSymbolName } from "../theme/materialSymbolPaths";

type IconName = React.ComponentProps<typeof Icon>["name"];

function useSide() {
  const { t, isRTL } = useLanguage();
  return { t, isRTL, align: isRTL ? "right" : "left", row: isRTL ? "row-reverse" : "row" } as const;
}

export function SettingsSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <SettingsHeading>{title}</SettingsHeading>
      <SettingsCard>{children}</SettingsCard>
    </View>
  );
}

export function SettingsHeading({ children }: { children: string }) {
  const d = useDesign();
  const { align } = useSide();
  return <AppText variant="h4" accessibilityRole="header" style={[styles.heading, { color: d.ink, textAlign: align }]}>{children}</AppText>;
}

/** A white card whose rows and pictures reach its edges. */
export function SettingsCard({ children }: { children: React.ReactNode }) {
  return (
    <Card style={styles.card}>
      <View style={styles.clip}>{children}</View>
    </Card>
  );
}

export function SettingsTile({ symbol, icon, danger }: { symbol?: MaterialSymbolName; icon?: IconName; danger?: boolean }) {
  const d = useDesign();
  return (
    <View style={[styles.tile, { backgroundColor: danger ? d.redTint : d.tealTint }]}>
      <Icon symbol={symbol} name={icon} size={21} color={danger ? d.red : d.teal} />
    </View>
  );
}

/** A green tick and a word, such as "Verified" or "On". */
export function SettingsTick({ children }: { children: string }) {
  const d = useDesign();
  const { row } = useSide();
  return (
    <View style={[styles.tick, { flexDirection: row }]}>
      <Icon symbol="taskAlt" size={16} color={d.teal} />
      <AppText variant="label" weight="semibold" style={{ color: d.teal }}>{children}</AppText>
    </View>
  );
}

export type SettingsRowProps = {
  label: string;
  /** Without it the row only informs: no arrow, nothing to press. */
  onPress?: () => void;
  symbol?: MaterialSymbolName;
  icon?: IconName;
  /** A short explanation under the name. */
  hint?: string;
  /** What is chosen or saved now, before the arrow. */
  value?: string;
  /** Shows the value as an invitation to act ("Add") or as confirmed ("Verified"). */
  valueTone?: "action" | "ok";
  danger?: boolean;
  /** The last row of a card has no line under it. */
  last?: boolean;
  testID?: string;
};

export function SettingsRow({ label, onPress, symbol, icon, hint, value, valueTone, danger, last, testID }: SettingsRowProps) {
  const d = useDesign();
  const { isRTL, align, row } = useSide();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : "text"}
      accessibilityLabel={[label, value, hint].filter(Boolean).join(", ")}
      style={({ pressed }) => [
        styles.row,
        { flexDirection: row, backgroundColor: pressed ? d.canvasAlt : "transparent", borderBottomColor: d.divider, borderBottomWidth: last ? 0 : 1 },
      ]}
    >
      <SettingsTile symbol={symbol} icon={icon} danger={danger} />
      <View style={styles.text}>
        <AppText variant="button" style={{ color: danger ? d.red : d.ink, textAlign: align }}>{label}</AppText>
        {!!hint && <AppText variant="label" weight="regular" style={{ color: d.muted, textAlign: align }}>{hint}</AppText>}
      </View>
      {!!value &&
        (valueTone === "ok" ? (
          <SettingsTick>{value}</SettingsTick>
        ) : (
          <AppText variant="label" weight={valueTone && "semibold"} numberOfLines={1} style={{ color: valueTone ? d.teal : d.muted }}>{value}</AppText>
        ))}
      {!!onPress && (
        <View style={isRTL && styles.mirror}>
          <Icon symbol="chevronRight" size={20} color={d.muted} />
        </View>
      )}
    </Pressable>
  );
}

/** `value` undefined: not known yet, so no switch is shown in a made-up position. */
export function SettingsSwitch({ label, hint, value, onChange, disabled, last, testID }: { label: string; hint?: string; value: boolean | undefined; onChange: (v: boolean) => void; disabled?: boolean; last?: boolean; testID?: string }) {
  const d = useDesign();
  const { align, row } = useSide();
  return (
    <View testID={testID} style={[styles.row, { flexDirection: row, borderBottomColor: d.divider, borderBottomWidth: last ? 0 : 1 }]}>
      <View style={styles.text}>
        <AppText variant="button" style={{ color: d.ink, textAlign: align }}>{label}</AppText>
        {!!hint && <AppText variant="label" weight="regular" style={{ color: d.muted, textAlign: align }}>{hint}</AppText>}
      </View>
      {value === undefined ? (
        <SkeletonGroup><Skeleton width={52} height={28} radius={14} /></SkeletonGroup>
      ) : (
        <Toggle label={label} value={value} onChange={onChange} disabled={disabled} />
      )}
    </View>
  );
}

/** One of several answers; put them in a View with accessibilityRole="radiogroup". */
export function SettingsChoice({ label, hint, selected, onPress, disabled, last, big, testID }: { label: string; hint?: string; selected: boolean; onPress: () => void; disabled?: boolean; last?: boolean; big?: boolean; testID?: string }) {
  const d = useDesign();
  const { align, row } = useSide();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={[label, hint].filter(Boolean).join(", ")}
      style={({ pressed }) => [
        styles.row,
        { flexDirection: row, backgroundColor: selected ? d.tealTint : pressed ? d.canvasAlt : "transparent", borderBottomColor: d.divider, borderBottomWidth: last ? 0 : 1 },
        big && { minHeight: 80 },
      ]}
    >
      <View style={styles.text}>
        <AppText variant={big ? "h3" : "button"} style={{ color: d.ink, textAlign: align }}>{label}</AppText>
        {!!hint && <AppText variant="label" weight="regular" style={{ color: d.muted, textAlign: align }}>{hint}</AppText>}
      </View>
      <View style={[styles.radio, { borderColor: selected ? d.teal : d.muted }]}>
        {selected && <View style={[styles.dot, { backgroundColor: d.teal }]} />}
      </View>
    </Pressable>
  );
}

/** Something to know about the page: blue for information, amber for a caution. */
export function SettingsNote({ children, symbol, icon, tone = "info", style }: { children: string; symbol?: MaterialSymbolName; icon?: IconName; tone?: "info" | "warn"; style?: React.ComponentProps<typeof View>["style"] }) {
  const d = useDesign();
  const { align, row } = useSide();
  const c = tone === "info" ? { bg: d.infoBg, line: d.infoBorder, icon: d.infoIcon, text: d.infoText } : { bg: d.warnBg, line: d.warnBorder, icon: d.warnIcon, text: d.warnText };
  return (
    <View style={[styles.note, { flexDirection: row, backgroundColor: c.bg, borderColor: c.line }, style]}>
      <Icon symbol={symbol} name={icon} size={19} color={c.icon} />
      <AppText variant="label" weight="regular" style={{ flex: 1, color: c.text, textAlign: align }}>{children}</AppText>
    </View>
  );
}

/** The rows of a card whose content is on the way; `tile` when they start with a picture. */
export function SettingsRowsLoading({ rows, tile, testID }: { rows: number; tile?: boolean; testID?: string }) {
  const d = useDesign();
  const { isRTL, row } = useSide();
  return (
    <SkeletonGroup testID={testID}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={[styles.row, { flexDirection: row, borderBottomColor: d.divider, borderBottomWidth: i === rows - 1 ? 0 : 1 }]}>
          {tile ? <Skeleton width={40} height={40} radius={12} /> : null}
          <View style={[styles.text, { gap: 8, alignItems: isRTL ? "flex-end" : "flex-start" }]}>
            <Skeleton width={i % 2 ? "40%" : "52%"} height={14} />
            <Skeleton width={i % 2 ? "72%" : "62%"} height={11} />
          </View>
        </View>
      ))}
    </SkeletonGroup>
  );
}

/** The page or part could not be loaded: says so instead of showing answers that may be wrong. */
export function SettingsFailed({ title, body, onRetry, testID }: { title: string; body: string; onRetry: () => void; testID?: string }) {
  const d = useDesign();
  const { t } = useSide();
  return (
    <View testID={testID} style={styles.failed}>
      <View style={[styles.failedTile, { backgroundColor: d.warnBg }]}>
        <Icon name="cloud-offline-outline" size={27} color={d.warnIcon} />
      </View>
      <AppText variant="h3" style={{ color: d.ink, textAlign: "center", marginTop: 12 }}>{title}</AppText>
      <AppText variant="body" style={{ color: d.text2, textAlign: "center", marginTop: 4, marginBottom: 16 }}>{body}</AppText>
      <LargeButton label={t("profTryAgain")} variant="outline" onPress={onRetry} style={{ alignSelf: "stretch" }} />
    </View>
  );
}

/** Page spacing shared by the settings pages. */
export const settingsPage = { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 40 };

const styles = StyleSheet.create({
  section: { marginTop: 24 },
  heading: { marginHorizontal: 4, marginBottom: 10 },
  card: { padding: 0, borderRadius: 20 },
  clip: { borderRadius: 19, overflow: "hidden" },
  row: { alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 10, paddingHorizontal: 14 },
  tile: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, minWidth: 0 },
  tick: { alignItems: "center", gap: 5 },
  mirror: { transform: [{ scaleX: -1 }] },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  dot: { width: 12, height: 12, borderRadius: 6 },
  note: { gap: 12, borderWidth: 1, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14 },
  failed: { alignItems: "center", paddingVertical: 20, paddingHorizontal: 18 },
  failedTile: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
});
