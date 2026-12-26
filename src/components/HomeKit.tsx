// Building blocks of the Seeker and Donor Homes: one flat surface card, one section
// heading and one row, in the same look as the request screens.
import React from "react";
import { Pressable, StyleProp, View, ViewStyle } from "react-native";
import AppText from "./AppText";
import Icon from "./Icon";
import LifecycleButton from "./LifecycleButton";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";

export const HOME_GAP = 22;
type IconSpec = { name?: React.ComponentProps<typeof Icon>["name"]; symbol?: React.ComponentProps<typeof Icon>["symbol"] };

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

export function HomeDivider({ inset = 14 }: { inset?: number }) {
  const d = useDesign();
  return <View style={{ height: 1, backgroundColor: d.divider, marginHorizontal: inset }} />;
}

export function HomeIcon({ icon, bg, fg, size = 40 }: { icon: IconSpec; bg: string; fg: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: 13, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      <Icon {...(icon as { name: never })} size={21} color={fg} />
    </View>
  );
}

/** Blood group in a plain tinted square. */
export function HomeGroup({ group }: { group: string }) {
  const d = useDesign();
  return (
    <View accessible accessibilityLabel={group} style={{ minWidth: 56, height: 56, paddingHorizontal: 8, borderRadius: 16, backgroundColor: d.redTint, alignItems: "center", justifyContent: "center" }}>
      <AppText variant="h3" weight="bold" maxFontSizeMultiplier={1.2} style={{ color: d.red }}>{group}</AppText>
    </View>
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
      style={({ pressed }) => ({ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 12, minHeight: 64, paddingHorizontal: 14, paddingVertical: 11, opacity: pressed ? 0.7 : 1 })}
    >
      <HomeIcon icon={icon} bg={bg ?? d.tealTint} fg={fg ?? d.teal} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: align }}>{title}</AppText>
        {line ? <AppText variant="caption" style={{ color: d.text2, textAlign: align }}>{line}</AppText> : null}
      </View>
      {end ?? (onPress ? <Icon name={isRTL ? "chevron-back" : "chevron-forward"} size={18} color={d.muted} /> : null)}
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
        <Icon {...(icon as { name: never })} size={22} color={warn ? d.warnIcon : d.muted} />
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
