// Building blocks of the Seeker and Donor Homes: one flat surface card, one section
// heading and one row, in the same look as the request screens.
import React from "react";
import { Pressable, StyleProp, View, ViewStyle } from "react-native";
import AppText from "./AppText";
import Icon from "./Icon";
import LifecycleButton from "./LifecycleButton";
import LineIcon, { type LineIconName } from "./LineIcon";
import Skeleton from "./Skeleton";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";

export const HOME_GAP = 28;
/** The space at the sides of a Home and after its last section. */
export const HOME_PAGE = { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 32 } as const;
type IconSpec = { line?: LineIconName; name?: React.ComponentProps<typeof Icon>["name"]; symbol?: React.ComponentProps<typeof Icon>["symbol"] };

const Glyph = ({ icon, size, color }: { icon: IconSpec; size: number; color: string }) =>
  icon.line ? <LineIcon name={icon.line} size={size} color={color} /> : <Icon name={icon.name} symbol={icon.symbol} size={size} color={color} />;

export function HomePanel({ children, style, testID }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  const d = useDesign();
  return (
    <View testID={testID} style={[{ backgroundColor: d.surface, borderWidth: 1, borderColor: d.border, borderRadius: 18 }, style]}>
      {children}
    </View>
  );
}

export function HomeTitle({ title, hint }: { title: string; hint?: string }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  return (
    <View style={{ marginBottom: 10 }}>
      <AppText variant="h3" weight="bold" accessibilityRole="header" style={{ color: d.ink, textAlign: align }}>{title}</AppText>
      {hint ? <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{hint}</AppText> : null}
    </View>
  );
}

export function HomeDivider({ inset = 16 }: { inset?: number }) {
  const d = useDesign();
  return <View style={{ height: 1, backgroundColor: d.divider, marginHorizontal: inset }} />;
}

export function HomeIcon({ icon, bg, fg, size = 44 }: { icon: IconSpec; bg: string; fg: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: 14, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      <Glyph icon={icon} size={22} color={fg} />
    </View>
  );
}

export type HomeCount = { id: string; n: number | undefined; label: string; hot?: boolean; onPress: () => void };

/** Numbers side by side that open the list they count. A number not known yet is a skeleton, never a zero. */
export function HomeCounts({ items }: { items: HomeCount[] }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  return (
    <HomePanel style={{ flexDirection: isRTL ? "row-reverse" : "row", paddingVertical: 12, paddingHorizontal: 4 }}>
      {items.map((it, i) => (
        <Pressable
          key={it.id}
          testID={it.id}
          accessibilityRole="button"
          accessibilityLabel={`${it.label}: ${it.n ?? "…"}`}
          onPress={it.onPress}
          style={({ pressed }) => ({ flex: 1, minHeight: 48, alignItems: "center", gap: 2, paddingHorizontal: 2, paddingVertical: 4, opacity: pressed ? 0.6 : 1, [isRTL ? "borderRightWidth" : "borderLeftWidth"]: i ? 1 : 0, borderColor: d.divider })}
        >
          {it.n === undefined ? (
            <Skeleton width={28} height={22} style={{ marginVertical: 3 }} />
          ) : (
            <AppText variant="h3" weight="bold" style={{ color: it.hot && it.n > 0 ? d.red : d.ink }}>{it.n}</AppText>
          )}
          <AppText variant="caption" numberOfLines={3} maxFontSizeMultiplier={items.length > 3 ? 1.05 : 1.15} style={{ color: d.text2, textAlign: "center" }}>{it.label}</AppText>
        </Pressable>
      ))}
    </HomePanel>
  );
}

/** Icon, title, one line, and a chevron when it opens something. */
export function HomeRow({ icon, bg, fg, title, line, onPress, testID, end }: {
  icon: IconSpec;
  bg?: string;
  fg?: string;
  title: string;
  line?: string;
  onPress?: () => void;
  testID?: string;
  end?: React.ReactNode;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  return (
    <Pressable
      testID={testID}
      accessibilityRole={onPress ? "button" : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 12, minHeight: 68, paddingHorizontal: 16, paddingVertical: 12, opacity: pressed ? 0.7 : 1 })}
    >
      <HomeIcon icon={icon} bg={bg ?? d.tealTint} fg={fg ?? d.teal} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: align }}>{title}</AppText>
        {line ? <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{line}</AppText> : null}
      </View>
      {end ?? (onPress ? <LineIcon name="next" size={20} color={d.muted} /> : null)}
    </Pressable>
  );
}

/** Something the user should know or fix before going on, with what to do about it. */
export function HomeNotice({ icon, tone = "plain", title, body, actions = [], testID }: {
  icon: IconSpec;
  tone?: "plain" | "warn";
  title: string;
  body?: string;
  actions?: { label: string; onPress: () => void }[];
  testID?: string;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  const warn = tone === "warn";
  return (
    <View testID={testID} style={{ backgroundColor: warn ? d.warnBg : d.surface, borderWidth: 1, borderColor: warn ? d.warnBorder : d.border, borderRadius: 18, padding: 14, gap: 12 }}>
      <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 12 }}>
        <Glyph icon={icon} size={22} color={warn ? d.warnIcon : d.muted} />
        <View style={{ flex: 1 }}>
          <AppText variant="body" weight="bold" style={{ color: warn ? d.warnText : d.ink, textAlign: align }}>{title}</AppText>
          {body ? <AppText variant="bodySmall" style={{ color: warn ? d.warnText : d.text2, textAlign: align }}>{body}</AppText> : null}
        </View>
      </View>
      {actions.length ? (
        <View style={{ flexDirection: isRTL ? "row-reverse" : "row", flexWrap: "wrap", gap: 8 }}>
          {actions.map((a, i) => (
            <LifecycleButton key={a.label} label={a.label} kind={i === 0 ? "primary" : "outline"} onPress={a.onPress} style={{ flexGrow: 1 }} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
