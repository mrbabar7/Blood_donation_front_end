// One Streak campaign as one row, for the Home sheet and the Requests list (UI/UX F,
// G, H.1): campaign status, "k of n Units filled", the segment bar, what it asks of
// the seeker now and the countdown. Tapping opens the campaign with all its Units.
import React from "react";
import { Pressable, View } from "react-native";
import AppText from "./AppText";
import Icon from "./Icon";
import { BloodTag } from "./DesignKit";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import type { LcCampaignItem } from "../api/requests";
import { campaignStatusKey, segments } from "../utils/lifecycleCampaignModel";
import { attentionText, itemCountdown, shortName } from "../utils/lifecycleListModel";
import { lang } from "../utils/lifecycleTime";

export default function LifecycleCampaignRow({ item, now, onPress }: { item: LcCampaignItem; now: number; onPress: () => void }) {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const c = item.campaign;
  const cd = itemCountdown(item, now, lang(language));
  const status = tr(campaignStatusKey(c.status));
  const progress = t("lc2CampaignProgress").replace("{k}", String(c.counts.completed)).replace("{n}", String(c.unitsTotal));
  const ask = item.attention
    ? [attentionText(item.attention, tr), shortName(item.attention.donorName || "")].filter(Boolean).join(" · ")
    : null;
  const more = item.attention && item.attention.count > 1 ? t("lc2CampaignMoreWaiting").replace("{n}", String(item.attention.count - 1)) : null;
  const tone = (x: string) => ({ completed: d.green, open: d.border, on_hold: d.amber, pending: d.indigo })[x] ?? d.teal;
  const bar = segments(c.units.map((u) => ({ state: u.state, current: { stage: u.stage, holdReasons: u.held ? ["held"] : [] } })));

  return (
    <Pressable
      testID={`lc-campaign-row-${item.id}`}
      accessibilityRole="button"
      accessibilityLabel={[status, progress, ask, more].filter(Boolean).join(", ")}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: item.final ? d.canvasAlt : d.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: item.needsYou ? d.teal : d.border,
        padding: 12,
        gap: 8,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View style={{ flexDirection: row, alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View style={{ backgroundColor: item.final ? d.segment : d.tealTint, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, flexShrink: 1 }}>
          <AppText variant="caption" weight="semibold" style={{ color: item.final ? d.text2 : d.teal }} numberOfLines={1}>{status}</AppText>
        </View>
        {cd ? (
          <AppText variant="caption" weight="semibold" style={{ color: cd.urgent ? d.red : d.text2 }}>{cd.left}</AppText>
        ) : c.unlimited && !item.final ? (
          <AppText variant="caption" style={{ color: d.muted }}>{t("lc2ValidityUnlimited")}</AppText>
        ) : null}
      </View>
      <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
        <BloodTag group={item.bloodGroup} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body" weight="semibold" style={{ color: d.ink, textAlign: align }} numberOfLines={1}>{progress}</AppText>
          {ask ? (
            <AppText testID={`lc-campaign-ask-${item.id}`} variant="bodySmall" weight="semibold" style={{ color: d.teal, textAlign: align }} numberOfLines={2}>{ask}</AppText>
          ) : (
            <AppText variant="bodySmall" style={{ color: d.muted, textAlign: align }} numberOfLines={1}>
              {t("lc2CampaignCounts").replace("{c}", String(c.counts.completed)).replace("{p}", String(c.counts.in_progress)).replace("{o}", String(c.counts.open))}
            </AppText>
          )}
          {more ? <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{more}</AppText> : null}
        </View>
        <Icon name={isRTL ? "chevron-back" : "chevron-forward"} size={18} tone="secondary" />
      </View>
      <View style={{ flexDirection: row, gap: 4 }}>
        {bar.map((s, i) => (
          <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: s.dashed ? "transparent" : tone(s.tone), borderWidth: s.dashed ? 1 : 0, borderStyle: "dashed", borderColor: d.muted }} />
        ))}
      </View>
    </Pressable>
  );
}
