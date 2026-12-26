// One way to request blood: its icon, name and one line. In Guided Search the chosen one
// opens to say when it fits and how it works; elsewhere a tap goes straight on.
import React from "react";
import { Pressable, View } from "react-native";
import AppText from "./AppText";
import FadeUp from "./FadeUp";
import Icon from "./Icon";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import { METHOD_LOOK, type StartMethod } from "../utils/lifecycleStartMethod";

export default function LifecycleMethodCard({ method, selected, onPress, testID }: {
  method: StartMethod;
  /** Set where one of the types stays chosen; left out where a tap goes on. */
  selected?: boolean;
  onPress: () => void;
  testID: string;
}) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const look = METHOD_LOOK[method];
  const choice = selected !== undefined;
  return (
    <Pressable
      testID={testID}
      accessibilityRole={choice ? "radio" : "button"}
      accessibilityState={choice ? { selected, checked: selected } : undefined}
      onPress={onPress}
      style={({ pressed }) => ({ borderWidth: selected ? 2 : 1, borderColor: selected ? d.teal : d.border, backgroundColor: d.surface, borderRadius: 18, padding: selected ? 11 : 12, gap: 10, opacity: pressed ? 0.88 : 1 })}
    >
      <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: selected ? d.teal : d.tealTint, alignItems: "center", justifyContent: "center" }}>
          <Icon name={look.icon as any} size={22} color={selected ? d.onTeal : d.teal} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: align }}>{tr(look.title)}</AppText>
          <AppText variant="caption" style={{ color: d.text2, textAlign: align }}>{tr(look.short)}</AppText>
        </View>
        {choice ? (
          <Icon name={selected ? "radio-button-on" : "radio-button-off"} size={22} color={selected ? d.teal : d.dot} />
        ) : (
          <Icon name={isRTL ? "chevron-back" : "chevron-forward"} size={18} color={d.muted} />
        )}
      </View>
      {selected ? (
        <FadeUp style={{ gap: 6 }}>
          <AppText variant="bodySmall" weight="semibold" style={{ color: d.ink, textAlign: align }}>{tr(look.when)}</AppText>
          {look.points.map((k) => (
            <View key={k} style={{ flexDirection: row, gap: 8 }}>
              <Icon symbol="check" size={16} color={d.teal} style={{ marginTop: 2 }} />
              <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align, flex: 1 }}>{tr(k)}</AppText>
            </View>
          ))}
        </FadeUp>
      ) : null}
    </Pressable>
  );
}
