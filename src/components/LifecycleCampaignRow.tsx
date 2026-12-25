// One Streak campaign as one row, for the Home sheet and the Requests list (UI/UX F,
// G, H.1): campaign status, "k of n Units filled", the segment bar, what it asks of
// the seeker now and the countdown. Tapping opens the campaign with all its Units.
import React from "react";
import { Pressable, View } from "react-native";
import AppText from "./AppText";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import type { LcCampaignItem } from "../api/requests";
import { campaignLook, campaignStatusKey, segmentColor, segments } from "../utils/lifecycleCampaignModel";
import { attentionText, itemCountdown, shortName } from "../utils/lifecycleListModel";
import { lang, pktLabel } from "../utils/lifecycleTime";

export default function LifecycleCampaignRow({ item, now, onPress }: { item: LcCampaignItem; now: number; onPress: () => void }) {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const c = item.campaign;
  const l = lang(language);
  const cd = itemCountdown(item, now, l);
  const status = tr(campaignStatusKey(c.status));
  const progress = t("lc2CampaignProgress").replace("{k}", String(c.counts.completed)).replace("{n}", String(c.unitsTotal));
  const ask = item.attention
    ? [attentionText(item.attention, tr), shortName(item.attention.donorName || "")].filter(Boolean).join(" · ")
    : null;
  const more = item.attention && item.attention.count > 1 ? t("lc2CampaignMoreWaiting").replace("{n}", String(item.attention.count - 1)) : null;
  const look = campaignLook(c.status);
  const bar = segments(c.units.map((u) => ({ state: u.state, current: { stage: u.stage, holdReasons: u.held ? ["held"] : [] } })));

  return (
    <Pressable
      testID={`lc-campaign-row-${item.id}`}
      accessibilityRole="button"
      accessibilityLabel={[status, progress, ask, more].filter(Boolean).join(", ")}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: item.final ? d.canvasAlt : d.surface,
        borderRadius: 20,
        borderWidth: item.needsYou ? 1.5 : 1,
        borderColor: item.needsYou ? d.red + "66" : d.border,
        overflow: "hidden",
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View style={{ flexDirection: row, alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", backgroundColor: look.tint, paddingHorizontal: 14, paddingVertical: 9 }}>
        <AppText variant="label" weight="bold" style={{ color: look.text, flexShrink: 1 }}>{status}</AppText>
        <View style={{ backgroundColor: "rgba(255,255,255,0.75)", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
          <AppText variant="caption" weight="bold" style={{ color: "#2A4038" }}>{t("lc2StreakUnits").replace("{n}", String(c.unitsTotal))}</AppText>
        </View>
      </View>
      <View style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 8 }}>
        <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: align }}>{[item.location?.city, `\u200E${item.bloodGroup}\u200E`].filter(Boolean).join(" · ")}</AppText>
        {bar.length ? (
          <View style={{ flexDirection: row, gap: 4 }}>
            {bar.map((s, i) => (
              <View key={i} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: s.dashed ? "transparent" : segmentColor(s.tone), borderWidth: s.dashed ? 1.5 : 0, borderStyle: "dashed", borderColor: segmentColor("open") }} />
            ))}
          </View>
        ) : null}
        <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>
          {[
            item.final ? progress : t("lc2CampaignCounts").replace("{c}", String(c.counts.completed)).replace("{p}", String(c.counts.in_progress)).replace("{o}", String(c.counts.open)),
            item.final || c.status === "closing" ? "" : c.unlimited ? t("lc2ValidityUnlimited") : c.cd ? `${t("lc2CampaignDeadline")} ${pktLabel(c.cd, l)} PKT` : "",
          ].filter(Boolean).join(" · ")}
        </AppText>
        {ask ? (
          <View style={{ backgroundColor: d.amberTint, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8, gap: 2 }}>
            <AppText testID={`lc-campaign-ask-${item.id}`} variant="bodySmall" weight="semibold" style={{ color: d.ink, textAlign: align }}>{ask}</AppText>
            {cd ? <AppText variant="caption" weight="bold" style={{ color: cd.urgent ? d.red : d.text2, textAlign: align }}>{t("lc2CdLeft").replace("{time}", cd.left)}</AppText> : null}
            {more ? <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{more}</AppText> : null}
          </View>
        ) : null}
        <AppText variant="label" weight="bold" style={{ color: d.teal, textAlign: align }}>{t("lc2OpenCampaign")}</AppText>
      </View>
    </Pressable>
  );
}
