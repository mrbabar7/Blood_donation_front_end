// Small pieces the chat screens share.
import React from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import AppText from "../AppText";
import Icon from "../Icon";
import UserAvatar from "../UserAvatar";
import { useDesign } from "../../theme/redesign";
import { useChatText, type ChatT } from "../../i18n/chatTranslations";
import { pktKey, dayMonth, type Lang } from "../../utils/lifecycleTime";
import { ms, type Tick } from "../../chat/model";
import { chatClock, type Tone } from "../../chat/context";

export type IconName = React.ComponentProps<typeof Icon>["name"];

/** Right for Urdu words in an English app and the other way round. */
export const isUrduText = (text: string) => /^[^A-Za-z\u0600-\u06FF]*[\u0600-\u06FF]/.test(text);

/** "Today", "Yesterday", "7 Jan" (with the year when it isn't this one). */
export function dayName(key: string, now: number, t: ChatT, lang: Lang): string {
  if (key === pktKey(now)) return t("chatToday");
  if (key === pktKey(now - 24 * 3600 * 1000)) return t("chatYesterday");
  return key.slice(0, 4) === pktKey(now).slice(0, 4) ? dayMonth(key, lang) : `${dayMonth(key, lang)} ${key.slice(0, 4)}`;
}
/** The time of a row in the list: the clock today, else the day. */
export const rowTime = (iso: string, now: number, t: ChatT, lang: Lang) => (pktKey(ms(iso)) === pktKey(now) ? chatClock(ms(iso), lang) : dayName(pktKey(ms(iso)), now, t, lang));

export function PresenceAvatar({ name, photo, online, size }: { name: string; photo: string; online: boolean; size: number }) {
  const d = useDesign();
  const dot = Math.max(11, Math.round(size * 0.27));
  return (
    <View>
      <UserAvatar name={name} uri={photo} size={size} />
      {online ? <View style={{ position: "absolute", right: 0, bottom: 0, width: dot, height: dot, borderRadius: dot / 2, backgroundColor: "#22A06B", borderWidth: 2, borderColor: d.surface }} /> : null}
    </View>
  );
}

export function RoundButton({ icon, label, onPress, color, background, size = 44, disabled, flip, testID }: {
  icon: IconName; label: string; onPress: () => void; color?: string; background?: string; size?: number; disabled?: boolean; /** Mirror an arrow in Urdu. */ flip?: boolean; testID?: string;
}) {
  const d = useDesign();
  return (
    <Pressable testID={testID} onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: background ?? "transparent", opacity: disabled ? 0.45 : pressed ? 0.6 : 1, transform: flip ? [{ scaleX: -1 }] : [] })}>
      <Icon name={icon} size={Math.round(size * 0.52)} color={color ?? d.ink} />
    </Pressable>
  );
}

const TICK: Record<Tick, { icon: IconName; key: string }> = {
  sending: { icon: "time-outline", key: "chatTickSending" },
  failed: { icon: "alert-circle", key: "chatNotSent" },
  sent: { icon: "checkmark", key: "chatTickSent" },
  delivered: { icon: "checkmark-done", key: "chatTickDelivered" },
  read: { icon: "checkmark-done", key: "chatTickRead" },
};
export function Ticks({ tick, size = 15 }: { tick: Tick; size?: number }) {
  const d = useDesign();
  const { t } = useChatText();
  const color = tick === "read" ? (d.dark ? "#6FB6FF" : "#1F6FEB") : tick === "failed" ? d.red : d.muted;
  return (
    <View accessible accessibilityLabel={t(TICK[tick].key)}>
      <Icon name={TICK[tick].icon} size={size} color={color} />
    </View>
  );
}

export function useTone() {
  const d = useDesign();
  return (tone: Tone) => (tone === "ok" ? { bg: d.okBg, border: d.okBorder, fg: d.okText, icon: d.okIcon } : tone === "warn" ? { bg: d.warnBg, border: d.warnBorder, fg: d.warnText, icon: d.warnIcon } : { bg: d.segment, border: d.border, fg: d.text2, icon: d.muted });
}
export function StatusTag({ text, tone, style }: { text: string; tone: Tone; style?: StyleProp<ViewStyle> }) {
  const c = useTone()(tone);
  return (
    <View style={[{ backgroundColor: c.bg, borderColor: c.border, borderWidth: 1, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 1 }, style]}>
      <AppText variant="caption" weight="semibold" numberOfLines={1} style={{ color: c.fg }}>{text}</AppText>
    </View>
  );
}

/** One action in a bottom sheet. */
export function SheetRow({ icon, title, body, danger, onPress, selected, testID }: { icon?: IconName; title: string; body?: string; danger?: boolean; onPress?: () => void; selected?: boolean; testID?: string }) {
  const d = useDesign();
  const { isRTL } = useChatText();
  const color = danger ? d.red : d.ink;
  return (
    <Pressable testID={testID} onPress={onPress} disabled={!onPress} accessibilityRole="button" accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => ({ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 14, minHeight: 52, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 14, backgroundColor: pressed ? d.divider : d.surface })}>
      {icon ? <Icon name={icon} size={22} color={danger ? d.red : d.teal} /> : null}
      <View style={{ flex: 1 }}>
        <AppText variant="body" weight="medium" style={{ color, textAlign: isRTL ? "right" : "left" }}>{title}</AppText>
        {body ? <AppText variant="bodySmall" style={{ color: d.text2, textAlign: isRTL ? "right" : "left" }}>{body}</AppText> : null}
      </View>
      {selected ? <Icon name="checkmark" size={20} color={d.teal} /> : null}
    </Pressable>
  );
}
