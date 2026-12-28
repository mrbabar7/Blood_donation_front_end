// The look of the Blood Bank service: its maroon colours, text sizes and the few pieces its
// pages are built from. Everything follows the language's direction by itself.
import React, { createContext, useContext } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import LineIcon, { type LineIconName } from "../components/LineIcon";
import Skeleton from "../components/Skeleton";
import { useDesign } from "../theme/redesign";
import { F } from "../theme/fonts";
import { useOrgText } from "../i18n/organizationTranslations";

export { LineIcon, type LineIconName };

/** Around the pages all services share: the same pieces in the green of the rest of the app.
 *  Maroon belongs to the Blood Bank's own pages. */
export const AppGreen = createContext(false);

export function useBankLook() {
  const d = useDesign();
  const green = useContext(AppGreen);
  const { isRTL } = useOrgText();
  const look = d.dark
    ? {
        page: d.canvas, surface: d.surface, ink: d.ink, text: d.text2, muted: d.muted, line: d.border,
        maroon: d.garnet, maroonInk: d.garnetInk, maroonTint: d.garnetTint, maroonLine: "#8A1C3B",
        amberTint: d.warnBg, amberInk: d.warnText, greenTint: d.okBg, greenInk: d.okText, plainTint: d.canvasAlt, slate: "#3E5450", openInk: d.okText, goodTint: d.okBg, infoTint: d.infoBg, infoInk: d.infoText, field: d.border,
      }
    : {
        page: "#F6F8F7", surface: "#FFFFFF", ink: "#122C28", text: "#4C625E", muted: "#5E7571", line: "#D3DEDA",
        maroon: "#8A1C3B", maroonInk: "#8A1C3B", maroonTint: "#FBEDF1", maroonLine: "#EBC9D3",
        amberTint: "#FDF3DC", amberInk: "#8A5605", greenTint: "#E3F5F0", greenInk: "#0A7A66", plainTint: "#EEF2F0", slate: "#3E5450", openInk: "#0F5B3C", goodTint: "#E2F4EA", infoTint: "#ECEEFB", infoInk: "#2F3FA8", field: "#9FB1AC",
      };
  // `onMaroon` is the text on a filled button or tab
  const colors = green ? { ...look, page: d.canvas, maroon: d.btn, onMaroon: d.btnInk, maroonInk: d.teal, maroonTint: d.tealTint, maroonLine: d.border } : { ...look, onMaroon: "#FFFFFF" };
  return {
    c: colors,
    isRTL,
    align: (isRTL ? "right" : "left") as "left" | "right",
    row: (isRTL ? "row-reverse" : "row") as "row" | "row-reverse",
    start: (isRTL ? "flex-end" : "flex-start") as "flex-start" | "flex-end",
  };
}

/** The space after the last thing on a page, above the bar, the footer or the edge of the phone. */
export const PAGE_END = 32;

// Urdu letters are taller, so they get more room between lines.
const SIZES = {
  page: { fontFamily: F.display, fontSize: 23, lineHeight: 30 },
  header: { fontFamily: F.display, fontSize: 18, lineHeight: 24 },
  section: { fontFamily: F.display, fontSize: 17, lineHeight: 23 },
  card: { fontFamily: F.display, fontSize: 16, lineHeight: 21 },
  strong: { fontFamily: F.sansBold, fontSize: 15, lineHeight: 21 },
  place: { fontFamily: F.sansSemi, fontSize: 15, lineHeight: 21 },
  body: { fontFamily: F.sansMed, fontSize: 14, lineHeight: 20 },
  link: { fontFamily: F.sansBold, fontSize: 14, lineHeight: 20 },
  small: { fontFamily: F.sansMed, fontSize: 13, lineHeight: 18 },
  pill: { fontFamily: F.sansBold, fontSize: 13, lineHeight: 18 },
} as const;
export type BankTextSize = keyof typeof SIZES;

export function BankText({ size = "body", color, style, children, ...rest }: React.ComponentProps<typeof Text> & { size?: BankTextSize; color?: string; style?: StyleProp<TextStyle> }) {
  const { c, align, isRTL } = useBankLook();
  const s = SIZES[size];
  const heading = size === "page" || size === "header" || size === "section";
  return (
    <Text
      accessibilityRole={heading ? "header" : undefined}
      maxFontSizeMultiplier={1.3}
      {...rest}
      style={[s, isRTL && { lineHeight: Math.round(s.lineHeight * 1.3) }, { color: color ?? (size === "body" || size === "small" ? c.text : c.ink), textAlign: align }, style]}
    >
      {children}
    </Text>
  );
}

export function BankHeader({ title, subtitle, onBack, right }: { title: string; subtitle?: string; onBack: () => void; right?: React.ReactNode }) {
  const { c, row } = useBankLook();
  const { t } = useOrgText();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { flexDirection: row, paddingTop: insets.top + 14, backgroundColor: c.surface, borderBottomColor: c.line }]}>
      <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t("backLabel")} style={({ pressed }) => [styles.iconButton, { opacity: pressed ? 0.6 : 1 }]}>
        <LineIcon name="back" color={c.ink} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <BankText size="header" numberOfLines={2}>{title}</BankText>
        {!!subtitle && <BankText size="small" color={c.muted}>{subtitle}</BankText>}
      </View>
      {right}
    </View>
  );
}

/** A page whose content isn't here yet: its own header, and the shape of what comes. */
export function BankLoading({ title, subtitle, onBack, children }: { title: string; subtitle?: string; onBack: () => void; children?: React.ReactNode }) {
  const { c } = useBankLook();
  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader title={title} subtitle={subtitle} onBack={onBack} />
      <LoadingCards style={styles.loadingPage} />
      {children}
    </View>
  );
}

/** Cards in the shape of what is being fetched. */
export function LoadingCards({ count = 3, style }: { count?: number; style?: StyleProp<ViewStyle> }) {
  const { t } = useOrgText();
  return (
    <View testID="loading-cards" accessible accessibilityLabel={t("loading")} accessibilityState={{ busy: true }} style={[styles.loading, style]}>
      {Array.from({ length: count }, (_, i) => (
        <BankCard key={i}>
          <Skeleton width={i % 2 ? "45%" : "60%"} height={18} />
          <Skeleton width="90%" height={13} />
          <Skeleton width="70%" height={13} />
        </BankCard>
      ))}
    </View>
  );
}

/** A button in the header, next to the title. */
export function HeaderButton({ icon, label, onPress, maroon = false }: { icon: LineIconName; label: string; onPress: () => void; maroon?: boolean }) {
  const { c } = useBankLook();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.iconButton, { opacity: pressed ? 0.6 : 1 }]}>
      <LineIcon name={icon} color={maroon ? c.maroonInk : c.ink} weight={icon === "more" ? 3 : 1.8} />
    </Pressable>
  );
}

export function BankCard({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useBankLook();
  return <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }, style]}>{children}</View>;
}

/** Keeps a blood group, a number or a name whole inside an Urdu sentence. */
export const whole = (text: string) => `\u2066${text}\u2069`;

/** `primary` is the main step, `outline` a maroon second one, `plain` anything else. */
export function BankButton({ label, onPress, kind = "outline", icon, loading = false, disabled = false, style, accessibilityLabel }: {
  label: string;
  onPress: () => void;
  /** `light` stands on maroon. */
  kind?: "primary" | "outline" | "plain" | "light";
  icon?: LineIconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const { c, row } = useBankLook();
  const off = disabled || loading;
  const ink = { primary: c.onMaroon, plain: c.ink, outline: c.maroonInk, light: "#8A1C3B" }[kind];
  const bg = { primary: c.maroon, plain: c.surface, outline: c.surface, light: "#FFFFFF" }[kind];
  const edge = { primary: c.maroon, plain: c.line, outline: c.maroonLine, light: "#FFFFFF" }[kind];
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: off, busy: loading }}
      style={({ pressed }) => [styles.button, { flexDirection: row, backgroundColor: bg, borderColor: edge, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }, style]}
    >
      {loading ? <ActivityIndicator size="small" color={ink} /> : icon ? <LineIcon name={icon} size={19} color={ink} /> : null}
      <BankText size="strong" color={ink} style={{ textAlign: "center", flexShrink: 1 }}>{label}</BankText>
    </Pressable>
  );
}

/** A text that works as a link, with room for a finger. */
export function BankLink({ label, onPress, icon, loading = false }: { label: string; onPress: () => void; icon?: LineIconName; loading?: boolean }) {
  const { c, row, start } = useBankLook();
  return (
    <Pressable onPress={onPress} disabled={loading} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.link, { flexDirection: row, alignSelf: start, opacity: pressed ? 0.6 : 1 }]}>
      {loading ? <ActivityIndicator size="small" color={c.maroonInk} /> : icon ? <LineIcon name={icon} size={19} color={c.maroonInk} /> : null}
      <BankText size="strong" color={c.maroonInk}>{label}</BankText>
    </Pressable>
  );
}

export type BankTone = "amber" | "good" | "green" | "plain" | "maroon" | "info";
const useTone = () => {
  const { c } = useBankLook();
  return { amber: [c.amberTint, c.amberInk], good: [c.goodTint, c.openInk], green: [c.greenTint, c.greenInk], maroon: [c.maroonTint, c.maroonInk], info: [c.infoTint, c.infoInk], plain: [c.plainTint, c.text] };
};
export function BankPill({ label, tone = "plain", icon }: { label: string; tone?: BankTone; icon?: LineIconName }) {
  const { row } = useBankLook();
  const look = useTone()[tone];
  return (
    <View style={[styles.pill, { flexDirection: row, backgroundColor: look[0] }]}>
      {!!icon && <LineIcon name={icon} size={14} color={look[1]} weight={2.2} />}
      <BankText size="pill" color={look[1]}>{label}</BankText>
    </View>
  );
}

/** One line of a list: an icon on its colour, what it is and what to know. With `onPress` it opens. */
export function BankRow({ icon, tone = "plain", title, text, onPress, loading = false }: { icon: LineIconName; tone?: BankTone; title: string; text?: string; onPress?: () => void; loading?: boolean }) {
  const { c, row } = useBankLook();
  const look = useTone()[tone];
  return (
    <Pressable onPress={onPress} disabled={!onPress || loading} accessibilityRole={onPress ? "button" : undefined} accessibilityLabel={onPress ? [title, text].filter(Boolean).join(", ") : undefined} style={({ pressed }) => [styles.listRow, { flexDirection: row, opacity: pressed ? 0.7 : 1 }]}>
      <View style={[styles.tile, { backgroundColor: look[0] }]}><LineIcon name={icon} size={22} color={look[1]} /></View>
      <View style={{ flex: 1, gap: 1 }}>
        <BankText size="strong">{title}</BankText>
        {!!text && <BankText>{text}</BankText>}
      </View>
      {loading ? <ActivityIndicator size="small" color={c.maroonInk} /> : !!onPress && <LineIcon name="next" size={20} color={c.muted} />}
    </Pressable>
  );
}

/** The first letters of an organization's name. */
export function OrgInitials({ name, slate = false }: { name: string; slate?: boolean }) {
  const { c } = useBankLook();
  const letters = name.trim().split(/\s+/).slice(0, 2).map((w) => Array.from(w)[0] ?? "").join("").toUpperCase();
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.initials, { backgroundColor: slate ? c.slate : c.maroon }]}>
      <BankText size="strong" color={slate ? "#FFFFFF" : c.onMaroon} maxFontSizeMultiplier={1}>{letters}</BankText>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: "center", gap: 4, paddingHorizontal: 8, paddingBottom: 12, borderBottomWidth: 1 },
  loading: { gap: 16 },
  loadingPage: { flex: 1, paddingHorizontal: 16, paddingTop: 18 },
  iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  card: { gap: 12, borderWidth: 1, borderRadius: 16, padding: 16 },
  button: { minHeight: 50, borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 8, alignItems: "center", justifyContent: "center", gap: 8 },
  link: { minHeight: 44, alignItems: "center", gap: 8 },
  pill: { alignItems: "center", gap: 5, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  listRow: { minHeight: 44, alignItems: "center", gap: 12 },
  tile: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  initials: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
});
