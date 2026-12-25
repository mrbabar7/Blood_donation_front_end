// How many donors the seeker contacted in the last hour, how many they can still
// contact, and when places free up. Shown above every Send. The numbers are the server's.
import React from "react";
import { View } from "react-native";
import AppText from "./AppText";
import Icon from "./Icon";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import { pktClock } from "../utils/lifecycleTime";
import { fillLine, sendLimitLook, type LcSendLimit } from "../utils/sendLimitModel";

export default function LifecycleSendLimit({ limit, needed }: { limit: LcSendLimit | null; needed: number }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  if (!limit) return null;
  const tr = (k: string) => t(k as TranslationKey);
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";
  const look = sendLimitLook(limit, needed, pktClock);
  const count = (n: number, key: string, color: string) => (
    <View style={{ flex: 1 }}>
      <AppText variant="h3" weight="bold" style={{ color, textAlign: align }}>{String(n)}</AppText>
      <AppText variant="caption" style={{ color: d.text2, textAlign: align }}>{tr(key)}</AppText>
    </View>
  );
  return (
    <View
      testID="lc-send-limit"
      accessibilityRole={look.blocked ? "alert" : undefined}
      accessibilityLiveRegion={look.blocked ? "polite" : "none"}
      style={{ backgroundColor: look.blocked ? d.warnBg : d.surface, borderWidth: 1, borderColor: look.blocked ? d.warnBorder : d.border, borderRadius: 16, padding: 14, gap: 10 }}
    >
      <View style={{ flexDirection: row, alignItems: "center", gap: 8 }}>
        <Icon symbol="schedule" size={18} color={look.blocked ? d.warnText : d.teal} />
        <AppText variant="label" weight="bold" style={{ color: d.ink, textAlign: align, flex: 1 }}>{fillLine({ key: "lc2LimitTitle", vars: { limit: limit.limit } }, tr)}</AppText>
      </View>
      <View style={{ flexDirection: row, gap: 12 }}>
        {count(limit.used, "lc2LimitUsed", d.ink)}
        {count(limit.remaining, "lc2LimitLeft", look.blocked ? d.warnText : d.teal)}
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={tr("lc2LimitUsed")}
        accessibilityValue={{ min: 0, max: limit.limit, now: limit.used }}
        style={{ height: 6, borderRadius: 3, backgroundColor: d.track, overflow: "hidden", flexDirection: row }}
      >
        <View style={{ width: `${look.percent}%`, backgroundColor: look.blocked ? d.warnText : d.teal }} />
      </View>
      {look.lines.map((l, i) => (
        <AppText key={l.key} testID={`lc-limit-${l.key}`} variant={look.blocked && i < 2 ? "bodySmall" : "caption"} weight={look.blocked && i === 0 ? "bold" : undefined} style={{ color: look.blocked ? d.warnText : d.muted, textAlign: align }}>
          {fillLine(l, tr)}
        </AppText>
      ))}
    </View>
  );
}
