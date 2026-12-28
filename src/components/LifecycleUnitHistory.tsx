// The history of one campaign Unit (board 18, UI/UX H.4): its attempts, newest
// first. Every attempt keeps its own final status; a new one never replaces it.
import React from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { BottomInset } from "./StickyFooter";
import AppText from "./AppText";
import { AuthHeader } from "./AuthKit";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import type { LcUnitAttempt } from "../api/requests";
import { presentCard, type LcCardState } from "../utils/lifecyclePresentation";
import { lang, pktLabel } from "../utils/lifecycleTime";

export const attemptsText = (n: number, t: (k: TranslationKey) => string) => (n === 1 ? t("lc2AttemptOne") : t("lc2AttemptMany").replace("{n}", String(n)));

export default function LifecycleUnitHistory({ title, attempts, onClose, onOpenCard }: { title: string; attempts: LcUnitAttempt[] | null; onClose: () => void; onOpenCard: (cardId: string) => void }) {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const l = lang(language);
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  return (
    <Modal visible={!!attempts} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <AuthHeader title={title} onBack={onClose} />
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 8 }}>
          <AppText variant="bodySmall" weight="bold" style={{ color: d.ink, textAlign: align }}>{t("lc2UnitHistoryLead").replace("{n}", attemptsText(attempts?.length ?? 0, t))}</AppText>
          <AppText variant="caption" weight="bold" style={{ color: d.text2, textAlign: align, marginBottom: 4 }}>{t("lc2AttemptsNewest")}</AppText>
          {attempts?.map((a, i) => {
            const look = presentCard({ stage: a.stage, final: a.final } as LcCardState);
            return (
              <View key={a.cardId} style={{ gap: 8 }}>
                <View style={{ flexDirection: row, gap: 10 }}>
                  <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: a.final ? d.segment : look.tint, borderWidth: 1, borderColor: d.border, alignItems: "center", justifyContent: "center" }}>
                    <AppText variant="label" weight="bold" style={{ color: a.final ? d.text2 : look.text }}>{String(a.number)}</AppText>
                  </View>
                  <Pressable
                    testID={`lc-attempt-${a.number}`}
                    accessibilityRole="button"
                    onPress={() => onOpenCard(a.cardId)}
                    style={{ flex: 1, backgroundColor: d.surface, borderWidth: 1, borderColor: a.final ? d.border : look.text, borderRadius: 16, padding: 12, gap: 6 }}
                  >
                    <View style={{ flexDirection: row, alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <View style={{ backgroundColor: look.tint, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
                        <AppText variant="caption" weight="bold" style={{ color: look.text }}>{t(look.nameKey)}</AppText>
                      </View>
                      {a.final ? null : <AppText variant="caption" weight="bold" style={{ color: d.text2 }}>{t("lc2CurrentCard")}</AppText>}
                    </View>
                    <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: align }}>{a.donorName || t("lc2Donor")}</AppText>
                    {a.createdAt ? (
                      <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>
                        {a.final?.at
                          ? t("lc2AttemptSpan").replace("{from}", pktLabel(a.createdAt, l)).replace("{to}", pktLabel(a.final.at, l))
                          : t("lc2AttemptSent").replace("{when}", pktLabel(a.createdAt, l))}
                      </AppText>
                    ) : null}
                    {a.final?.reason ? <AppText variant="caption" style={{ color: d.text2, textAlign: align }}>{t("lc2DonorReason").replace("{reason}", a.final.reason)}</AppText> : null}
                    <AppText variant="label" weight="bold" style={{ color: d.teal, textAlign: align }}>{t(a.final ? "lc2ViewCardReadOnly" : "lc2OpenCard")}</AppText>
                  </Pressable>
                </View>
                {i < attempts.length - 1 ? <AppText variant="caption" style={{ color: d.muted, textAlign: align, marginHorizontal: 42 }}>{t("lc2ReplacementSame")}</AppText> : null}
              </View>
            );
          })}
          <BottomInset />
        </ScrollView>
      </View>
    </Modal>
  );
}
