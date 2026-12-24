// One compact row of a new-engine card, for the Requests list and the Home sheet
// (UI/UX F: status chip, method, party, one line of what is happening, countdown,
// one primary button). Tapping opens the full card, where the actions are sent.
import React, { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import AppText from "./AppText";
import Icon from "./Icon";
import { BloodTag } from "./DesignKit";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import { presentCard, type LcCardState } from "../utils/lifecyclePresentation";
import { actionLabelKey, appointmentUnitLine, campaignLine, countdown, formatLeft, nextLineKey, primaryAction, type LcCardView } from "../utils/lifecycleCardModel";
import { shortName } from "../utils/lifecycleListModel";
import { lang } from "../utils/lifecycleTime";

export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60 * 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export default function LifecycleCardRow({
  card,
  needsYou,
  onPress,
}: {
  card: LcCardView;
  needsYou?: boolean;
  onPress: () => void;
}) {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const l = lang(language);
  const tr = (k: string) => t(k as TranslationKey);
  const now = useNow();
  const look = presentCard(card as LcCardState);
  const cd = countdown(card, now, l);
  const next = nextLineKey(card);
  const primary = needsYou ? primaryAction(card) : null;
  const other = card.role === "seeker" ? card.donor?.name || "" : card.seeker?.name || "";
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";

  return (
    <Pressable
      testID={`lc-row-${card.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${tr(look.nameKey)}, ${other}`}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: look.isFinal ? d.canvasAlt : d.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: needsYou ? d.teal : d.border,
        padding: 12,
        gap: 6,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View style={{ flexDirection: row, alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flexDirection: row, alignItems: "center", gap: 6, backgroundColor: look.tint, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, flexShrink: 1 }}>
          <Icon symbol={look.icon} size={14} color={look.text} />
          <AppText variant="caption" weight="semibold" style={{ color: look.text }} numberOfLines={1}>
            {tr(look.nameKey)}
          </AppText>
        </View>
        {cd ? (
          <AppText variant="caption" weight="semibold" style={{ color: cd.urgent ? d.red : d.text2 }}>
            {cd.left}
          </AppText>
        ) : card.paused ? (
          <AppText variant="caption" style={{ color: d.muted }}>{tr("lc2Paused").replace("{time}", formatLeft(card.paused.remainingMs, l))}</AppText>
        ) : null}
      </View>
      <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
        <BloodTag group={card.bloodGroup} />
        <View style={{ flex: 1 }}>
          <AppText variant="body" weight="semibold" style={{ color: d.ink, textAlign: align }} numberOfLines={1}>
            {shortName(other) || tr(card.role === "seeker" ? "lc2Donor" : "lc2RequestCard")}
          </AppText>
          {appointmentUnitLine(card) ? (
            <AppText variant="caption" style={{ color: d.text2, textAlign: align }} numberOfLines={1}>
              {tr("lc2UnitOfN").replace("{n}", String(appointmentUnitLine(card)!.unit)).replace("{total}", String(appointmentUnitLine(card)!.total))}
            </AppText>
          ) : null}
          {campaignLine(card) ? (
            <AppText variant="caption" style={{ color: d.text2, textAlign: align }} numberOfLines={1}>
              {tr("lc2UnitOfNCampaign").replace("{n}", String(campaignLine(card)!.unit)).replace("{total}", String(campaignLine(card)!.total))}
            </AppText>
          ) : null}
          {next ? (
            <AppText variant="bodySmall" style={{ color: d.muted, textAlign: align }} numberOfLines={2}>
              {tr(next)}
            </AppText>
          ) : null}
        </View>
        {primary ? (
          <View style={{ backgroundColor: d.tealTint, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
            <AppText variant="caption" weight="semibold" style={{ color: d.teal }}>
              {tr(actionLabelKey(primary))}
            </AppText>
          </View>
        ) : (
          <Icon name={isRTL ? "chevron-back" : "chevron-forward"} size={18} tone="secondary" />
        )}
      </View>
    </Pressable>
  );
}
