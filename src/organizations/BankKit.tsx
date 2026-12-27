// The look of the Blood Bank service: its maroon colours, text sizes and the few pieces its
// pages are built from. Everything follows the language's direction by itself.
import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Skeleton from "../components/Skeleton";
import { useDesign } from "../theme/redesign";
import { F } from "../theme/fonts";
import { useOrgText } from "../i18n/organizationTranslations";

export function useBankLook() {
  const d = useDesign();
  const { isRTL } = useOrgText();
  const colors = d.dark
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

const LINES = {
  bell: "M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z M10 21h4",
  pin: "M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  drop: "M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3z",
  ambulance: "M3 7h11v10H3z M14 10h4l3 3v4h-7z M7 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z M17 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  hospital: "M5 21V4h14v17 M3 21h18 M12 7v6 M9 10h6 M10 21v-4h4v4",
  next: "M9 5l7 7-7 7",
  back: "M15 5l-7 7 7 7",
  plus: "M12 5v14 M5 12h14",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  list: "M6 3h12v18H6z M9 8h6 M9 12h6 M9 16h3",
  chat: "M4 5h16v11H9l-5 4z",
  person: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7",
  check: "M5 12.5l4.5 4.5L19 7.5",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M16.5 16.5L21 21",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2z",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M8.5 12l2.5 2.5 4.5-5",
  down: "M6 9l6 6 6-6",
  more: "M5 12h.01 M12 12h.01 M19 12h.01",
  form: "M6 3h8l4 4v14H6z M14 3v4h4",
  calendar: "M4 6h16v14H4z M4 10h16 M8 3v5 M16 3v5",
  close: "M6 6l12 12 M18 6L6 18",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5l3.5 2",
  warning: "M12 4l9 16H3z M12 10v4 M12 17h.01",
  stock: "M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8",
  camera: "M4 8h4l1.5-2.5h5L16 8h4v11H4z M12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z",
} as const;
export type LineIconName = keyof typeof LINES;

/** A line icon. The arrows turn around in Urdu. */
export function LineIcon({ name, size = 24, color, weight = 1.8 }: { name: LineIconName; size?: number; color: string; weight?: number }) {
  const { isRTL } = useBankLook();
  const turn = isRTL && (name === "next" || name === "back");
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={turn ? { transform: [{ scaleX: -1 }] } : undefined}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path d={LINES[name]} stroke={color} strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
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
  const ink = { primary: "#FFFFFF", plain: c.ink, outline: c.maroonInk, light: "#8A1C3B" }[kind];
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
      <BankText size="strong" color="#FFFFFF" maxFontSizeMultiplier={1}>{letters}</BankText>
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
