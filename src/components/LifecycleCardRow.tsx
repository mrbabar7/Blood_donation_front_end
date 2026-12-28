// One short row of a request card, for the seeker's Home sheet and the campaign and
// appointment screens (board 05): status, method, countdown, party, one line of what is
// happening, and the action it asks for. Tapping opens the card, where actions are sent.
import React from "react";
import { Pressable, View } from "react-native";
import AppText from "./AppText";
import Icon from "./Icon";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { useNow } from "../hooks/useNow";
import type { TranslationKey } from "../i18n/translations";
import { presentCard, type LcCardState } from "../utils/lifecyclePresentation";
import { actionLabelKey, compactTitle, countdown, leftText, methodTag, nextLineText, primaryAction, type LcCardView } from "../utils/lifecycleCardModel";
import { lang } from "../utils/lifecycleTime";
import { useShownName } from "../hooks/useShownName";

export default function LifecycleCardRow({ card, needsYou, onPress }: { card: LcCardView; needsYou?: boolean; onPress: () => void }) {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const l = lang(language);
  const tr = (k: string) => t(k as TranslationKey);
  const now = useNow();
  const look = presentCard(card as LcCardState);
  const cd = countdown(card, now, l);
  const next = nextLineText(card, tr, l);
  const primary = needsYou ? primaryAction(card) : null;
  const name = useShownName()(card.role === "seeker" ? card.donor.name : card.seeker.name) || tr(card.role === "seeker" ? "lc2Donor" : "lc2Seeker");
  const status = `${look.held ? `${tr("lc2TileOnHold")} · ` : ""}${tr(look.nameKey)}`;
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";

  return (
    <Pressable
      testID={`lc-row-${card.id}`}
      accessibilityRole="button"
      accessibilityLabel={[status, methodTag(card, tr, l), name, cd ? leftText(cd, tr) : "", next].filter(Boolean).join(", ")}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: look.isFinal ? d.canvasAlt : d.surface,
        borderRadius: 18,
        borderWidth: look.held ? 1.5 : 1,
        borderStyle: look.held ? "dashed" : "solid",
        borderColor: look.family === "needs_attention" ? look.text : look.held ? d.muted : needsYou ? d.red + "66" : d.border,
        padding: 12,
        gap: 8,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View style={{ flexDirection: row, alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        <View style={{ flexDirection: row, alignItems: "center", gap: 5, backgroundColor: look.tint, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
          <Icon symbol={look.icon} size={14} color={look.text} />
          <AppText variant="caption" weight="bold" style={{ color: look.text }}>{status}</AppText>
        </View>
        <View style={{ backgroundColor: d.segment, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
          <AppText variant="caption" weight="semibold" style={{ color: d.text2 }}>{methodTag(card, tr, l)}</AppText>
        </View>
        <AppText variant="caption" weight="bold" style={{ color: cd?.urgent ? d.red : d.text2, flexGrow: 1, textAlign: isRTL ? "left" : "right" }}>
          {cd ? `${cd.opens ? `${tr(cd.whatKey)} ` : ""}${leftText(cd, tr)}` : card.paused ? tr("lc2TimerPaused") : ""}
        </AppText>
      </View>
      <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: align }} numberOfLines={1}>{compactTitle(card, name, tr)}</AppText>
          {next ? <AppText variant="caption" style={{ color: d.muted, textAlign: align }} numberOfLines={2}>{next}</AppText> : null}
        </View>
        {primary ? (
          <View style={{ backgroundColor: d.teal, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10, maxWidth: "45%" }}>
            <AppText variant="caption" weight="bold" style={{ color: d.onTeal, textAlign: "center" }}>{tr(actionLabelKey(primary))}</AppText>
          </View>
        ) : (
          <Icon name={isRTL ? "chevron-back" : "chevron-forward"} size={18} tone="secondary" />
        )}
      </View>
      {needsYou && look.stageIndex ? (
        <View style={{ flexDirection: row, gap: 3 }}>
          {[1, 2, 3, 4, 5].map((i) => (
            <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i < look.stageIndex! ? d.teal : i === look.stageIndex ? look.text : d.track }} />
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}
