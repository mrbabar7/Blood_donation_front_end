// The Request Card (boards 02 and 16, UI/UX G.5).
// One component for both roles. It renders the server's card view only: the status,
// the countdown and every button come from the server (D-22). Tapping a button calls
// `onAction`; the screen sends it and refreshes the card with the server's answer.
import React, { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import AppText from "./AppText";
import AppButton from "./AppButton";
import Icon from "./Icon";
import { BloodTag } from "./DesignKit";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import { presentCard, stageNameKey, type LcCardState } from "../utils/lifecyclePresentation";
import {
  buttonLabelKey,
  campaignLine,
  appointmentUnitLine,
  apptConfirmedNotes,
  chatLineKey,
  failureLabelKey,
  countdown,
  disabledReasonKey,
  formatLeft,
  isEndingAction,
  nextLineKey,
  primaryAction,
  type LcCardView,
} from "../utils/lifecycleCardModel";
import { lang, pktLabel, shortDay } from "../utils/lifecycleTime";

type Props = {
  card: LcCardView;
  /** The action being sent, if any: its button shows the busy state. */
  busyAction?: string | null;
  onAction: (action: string) => void | Promise<unknown>;
  /** Navigation buttons under the actions, e.g. Find Another Donor. */
  extras?: CardExtra[];
  /** Footer links (UI/UX G.5): Help on every card, Report a Problem from Accepted onward. */
  onHelp?: () => void;
  onReportProblem?: () => void;
};

const LABEL_KEYS: Record<string, string> = {
  waiting_for_seeker_decision: "lc2LabelWaitingForSeekerDecision",
  committed_elsewhere: "lc2LabelCommittedElsewhere",
  frozen_campaign: "lc2LabelFrozenCampaign",
};
// Footer actions the card offers besides the server's (the screen handles them).
export type CardExtra = { key: string; labelKey: string; onPress: () => void };

// The countdown text updates once a minute.
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60 * 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export default function LifecycleRequestCard({ card, busyAction = null, onAction, extras = [], onHelp, onReportProblem }: Props) {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const l = lang(language);
  const tr = (k: string) => t(k as TranslationKey);
  const now = useNow();
  const look = presentCard(card as LcCardState);
  const cd = countdown(card, now, l);
  const primary = primaryAction(card);
  const next = nextLineKey(card);
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const other = card.role === "seeker" ? card.donor : card.seeker;
  const otherPhone = card.role === "seeker" ? card.donor.phone : card.seeker.phone;
  const area = [card.location.city, card.location.province].filter(Boolean).join(", ");
  const dashed = look.cardStyle === "dashed_outline";
  const finalCard = look.isFinal;

  return (
    <View
      testID={`lc-card-${card.id}`}
      style={{
        backgroundColor: finalCard ? d.canvasAlt : d.surface,
        borderRadius: 18,
        borderWidth: dashed || look.family === "needs_attention" ? 1.5 : 1,
        borderStyle: dashed ? "dashed" : "solid",
        borderColor: look.family === "needs_attention" ? look.text : d.border,
        padding: 14,
        gap: 10,
      }}
    >
      {/* Status band: icon + exact name, method tag */}
      <View style={{ flexDirection: row, alignItems: "center", justifyContent: "space-between" }}>
        <View
          accessibilityRole="text"
          style={{ flexDirection: row, alignItems: "center", gap: 6, backgroundColor: look.tint, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}
        >
          <Icon symbol={look.icon} size={16} color={look.text} />
          <AppText variant="label" weight="semibold" style={{ color: look.text }}>
            {tr(look.nameKey)}
          </AppText>
          {look.held ? (
            <AppText variant="label" style={{ color: look.text }}>
              {" · "}
              {card.holdReasons.map((h) => tr(`lc2Hold${h === "donor_busy" ? "DonorBusy" : "UnitBeingArranged"}`)).join(" + ")}
            </AppText>
          ) : null}
        </View>
        <AppText variant="caption" style={{ color: d.muted }} testID="lc-method-tag">
          {tr(card.earlier ? "lc2EarlierRequest" : `lc2Method${card.method === "simple" ? "Simple" : card.method === "streak" ? "Streak" : "Appointment"}`)}
          {campaignLine(card)
            ? ` · ${tr("lc2UnitOfN").replace("{n}", String(campaignLine(card)!.unit)).replace("{total}", String(campaignLine(card)!.total))}`
            : ""}
          {appointmentUnitLine(card)
            ? ` · ${tr("lc2UnitOfN").replace("{n}", String(appointmentUnitLine(card)!.unit)).replace("{total}", String(appointmentUnitLine(card)!.total))}`
            : ""}
          {/* Appointment cards add the date (G.5) */}
          {card.appointment ? ` · ${shortDay(card.appointment.date, l)}` : ""}
        </AppText>
      </View>

      {card.label && (LABEL_KEYS[card.label] || card.label === "failure_reported") ? (
        <View style={{ alignSelf: isRTL ? "flex-end" : "flex-start", backgroundColor: card.label === "failure_reported" ? d.amberTint : d.segment, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
          <AppText variant="caption" style={{ color: d.text2 }} testID="lc-label">
            {tr(card.label === "failure_reported" ? failureLabelKey(card) : LABEL_KEYS[card.label])}
          </AppText>
        </View>
      ) : null}

      {/* Party row */}
      <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
        <BloodTag group={card.bloodGroup} />
        <View style={{ flex: 1 }}>
          <AppText variant="body" weight="semibold" style={{ color: d.ink, textAlign: align }} numberOfLines={1}>
            {other.name || tr(card.role === "seeker" ? "lc2Donor" : "lc2RequestCard")}
          </AppText>
          {area ? (
            <AppText variant="bodySmall" style={{ color: d.muted, textAlign: align }} numberOfLines={1}>
              {card.location.addressLine ? `${card.location.addressLine}, ${area}` : area}
            </AppText>
          ) : null}
        </View>
      </View>

      {/* Phone row: Arrangement Confirmed onward only (Q-DISC-2) */}
      {card.contactShared && otherPhone ? (
        <View style={{ flexDirection: row, alignItems: "center", gap: 6 }}>
          <Icon name="call-outline" size={16} tone="secondary" />
          <AppText variant="body" style={{ color: d.ink }}>{otherPhone}</AppText>
        </View>
      ) : null}

      {/* Stage bar */}
      {look.stageIndex ? (
        <View style={{ gap: 4 }}>
          <View style={{ flexDirection: row, gap: 4 }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= (look.stageIndex ?? 0) ? look.text : d.track }} />
            ))}
          </View>
          <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>
            {t("lc2StageOf").replace("{n}", String(look.stageIndex)).replace("{stage}", tr(stageNameKey(card.stage ?? "")))}
          </AppText>
        </View>
      ) : null}

      {/* The one countdown: "[What] by [PKT] · [time left]" */}
      {cd ? (
        <View style={{ flexDirection: row, alignItems: "center", gap: 6 }}>
          <Icon symbol="timer" size={16} color={cd.urgent ? d.red : d.text2} />
          <AppText variant="label" weight="semibold" style={{ color: cd.urgent ? d.red : d.ink }}>
            {`${tr(cd.whatKey)} ${cd.when} · ${t("lc2CdLeft").replace("{time}", cd.left)}`}
          </AppText>
        </View>
      ) : card.paused ? (
        <View style={{ flexDirection: row, alignItems: "center", gap: 6 }}>
          <Icon name="pause-circle-outline" size={16} tone="secondary" />
          <AppText variant="label" style={{ color: d.text2 }}>
            {t("lc2Paused").replace("{time}", formatLeft(card.paused.remainingMs, l))}
          </AppText>
        </View>
      ) : !finalCard && !look.held && card.validity?.unlimited && card.stage === "pending" ? (
        <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>
          {t("lc2CdNoExpiry")}
        </AppText>
      ) : null}

      {next ? (
        <AppText variant="body" style={{ color: d.text2, textAlign: align }}>
          {tr(next)}
        </AppText>
      ) : null}

      {apptConfirmedNotes(card).map((n) => (
        <AppText key={n.key} testID={`lc-appt-note-${n.key}`} variant="bodySmall" style={{ color: d.text2, textAlign: align }}>
          {n.time ? tr(n.key).replace("{time}", pktLabel(n.time, l)) : tr(n.key)}
        </AppText>
      ))}

      {card.notes ? (
        <View style={{ borderWidth: 1, borderStyle: "dashed", borderColor: d.border, borderRadius: 10, padding: 8 }}>
          <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2Notes")}</AppText>
          <AppText variant="bodySmall" style={{ color: d.ink, textAlign: align }}>{card.notes}</AppText>
        </View>
      ) : null}

      {!card.contactShared && !finalCard && card.stage !== "pending" ? (
        <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2PhoneAfterConfirm")}</AppText>
      ) : null}

      {/* Actions, exactly as the server allows them */}
      {card.allowedActions.length ? (
        <View style={{ gap: 8 }}>
          {card.allowedActions.map((a) => {
            const why = disabledReasonKey(a);
            const variant = a.action === primary ? "primary" : isEndingAction(a.action) ? "redOutline" : "outline";
            return (
              <View key={a.action} style={{ gap: 4 }}>
                <AppButton
                  testID={`lc-action-${a.action}`}
                  label={tr(buttonLabelKey(card, a.action))}
                  variant={variant}
                  height={46}
                  disabled={!a.enabled || (!!busyAction && busyAction !== a.action)}
                  isLoading={busyAction === a.action}
                  onPress={() => onAction(a.action)}
                />
                {a.action === "extend_start_time" && a.enabled && card.t3ExtensionsLeft != null ? (
                  <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>
                    {t("lc2ExtensionsLeft").replace("{n}", String(card.t3ExtensionsLeft))}
                  </AppText>
                ) : null}
                {why ? (
                  <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{tr(why)}</AppText>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {extras.map((x) => (
        <AppButton key={x.key} testID={`lc-extra-${x.key}`} label={tr(x.labelKey)} variant="outline" height={46} onPress={x.onPress} />
      ))}

      {/* Footer: Help, Report a Problem (from Accepted onward), chat state */}
      <View style={{ flexDirection: row, alignItems: "center", gap: 6, borderTopWidth: 1, borderTopColor: d.divider, paddingTop: 8, flexWrap: "wrap" }}>
        <Icon name="chatbubble-ellipses-outline" size={14} tone="secondary" />
        <AppText variant="caption" style={{ color: d.muted, flex: 1 }}>{tr(chatLineKey(card))}</AppText>
        {onHelp ? (
          <Pressable testID="lc-help" accessibilityRole="link" onPress={onHelp} hitSlop={8}>
            <AppText variant="caption" weight="semibold" style={{ color: d.teal }}>{tr("lc2Help")}</AppText>
          </Pressable>
        ) : null}
        {onReportProblem && card.canReportProblem ? (
          <Pressable testID="lc-report" accessibilityRole="link" onPress={onReportProblem} hitSlop={8}>
            <AppText variant="caption" weight="semibold" style={{ color: d.teal }}>{tr("lc2ReportProblem")}</AppText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
