import React from "react";
import { Pressable, View } from "react-native";
import AppText from "../AppText";
import Icon from "../Icon";
import { useDesign } from "../../theme/redesign";
import { useChatText } from "../../i18n/chatTranslations";
import type { ContextView } from "../../chat/context";
import { StatusTag } from "./parts";

// What this chat is about, always in view under the header: one compact line with the
// type, status and the time that counts now, and every detail when it is opened.
export default function ContextCard({ view, open, onToggle, onOpenRequest }: { view: ContextView; open: boolean; onToggle: () => void; onOpenRequest: (() => void) | null }) {
  const d = useDesign();
  const { t, isRTL } = useChatText();
  const row = isRTL ? ("row-reverse" as const) : ("row" as const);
  const align = isRTL ? ("right" as const) : ("left" as const);
  return (
    <View testID="chat-context" style={{ backgroundColor: d.surface, borderBottomWidth: 1, borderColor: d.border }}>
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${view.title}, ${view.status.text}. ${t(open ? "chatHideDetails" : "chatShowDetails")}`}
        style={{ flexDirection: row, alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 8 }}>
        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: row, flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 3 }}>
            <AppText variant="bodySmall" weight="semibold" numberOfLines={1} style={{ color: d.ink, flexShrink: 1 }}>{view.title}</AppText>
            <StatusTag text={view.status.text} tone={view.status.tone} style={{ flexShrink: 1 }} />
          </View>
          {view.timer ? (
            <View style={{ flexDirection: row, alignItems: "center", gap: 5 }}>
              <Icon name="time-outline" size={14} color={view.timer.urgent ? d.red : d.text2} />
              <AppText testID="chat-timer" variant="caption" weight={view.timer.urgent ? "semibold" : undefined} style={{ color: view.timer.urgent ? d.red : d.text2, flexShrink: 1, textAlign: align }}>{view.timer.text}</AppText>
            </View>
          ) : null}
        </View>
        <Icon name={open ? "chevron-up" : "chevron-down"} size={20} color={d.muted} />
      </Pressable>
      {open ? (
        <View style={{ paddingHorizontal: 14, paddingBottom: 12, gap: 10 }}>
          <AppText testID="chat-intro" variant="bodySmall" style={{ color: d.ink, textAlign: align }}>{view.intro}</AppText>
          {view.next ? <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{view.next}</AppText> : null}
          <View style={{ flexDirection: row, flexWrap: "wrap", rowGap: 8 }}>
            {view.facts.map((f) => (
              <View key={f.label} style={{ width: "50%", paddingHorizontal: 2 }}>
                <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{f.label}</AppText>
                <AppText variant="bodySmall" weight="medium" style={{ color: d.ink, textAlign: align }}>{f.value}</AppText>
              </View>
            ))}
          </View>
          {onOpenRequest ? (
            <Pressable onPress={onOpenRequest} accessibilityRole="button" style={{ alignSelf: isRTL ? "flex-end" : "flex-start", minHeight: 44, justifyContent: "center", paddingHorizontal: 2 }}>
              <AppText variant="bodySmall" weight="semibold" style={{ color: d.teal }}>{t("chatOpenRequest")}</AppText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
