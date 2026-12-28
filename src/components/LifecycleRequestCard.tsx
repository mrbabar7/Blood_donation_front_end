// The Request Card (boards 02 and 16, UI/UX G.5) and its compact form for Donor Home
// and the Home sheet (boards 10, 11). One component for both roles. It renders the
// server's card view only: the status, the countdown and every button come from the
// server (D-22). LifecycleLiveCard sends the actions.
import React from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import AppText from "./AppText";
import Icon from "./Icon";
import LifecycleButton, { type LcButtonKind } from "./LifecycleButton";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { useNow } from "../hooks/useNow";
import type { TranslationKey } from "../i18n/translations";
import { getInitials } from "../utils/initials";
import { presentCard, stageNameKey, type LcCardState } from "../utils/lifecyclePresentation";
import {
  apptNotes,
  buttonLabelKey,
  cardButtons,
  chatLineKey,
  compactTitle,
  countdown,
  disabledReasonKey,
  failureLabelKey,
  finalNote,
  formatLeft,
  isYourMove,
  methodTag,
  heldAfterCutoff,
  leftText,
  nextLineText,
  chooseNotOpen,
  showsExactPlace,
  splitLead,
  type LcCardView,
} from "../utils/lifecycleCardModel";
import { dayMonth, lang, pktDate, pktDateTime, pktKey, pktLabel, pktStart } from "../utils/lifecycleTime";
import { useShownName } from "../hooks/useShownName";

const LABEL_KEYS: Record<string, string> = {
  waiting_for_seeker_decision: "lc2LabelWaitingForSeekerDecision",
  committed_elsewhere: "lc2LabelCommittedElsewhere",
  frozen_campaign: "lc2LabelFrozenCampaign",
};
// Buttons the card offers besides the server's (LifecycleLiveCard handles them).
export type CardExtra = { key: string; labelKey: string; kind?: LcButtonKind; onPress: () => void };

type Props = {
  card: LcCardView;
  /** Status, party, one line and the buttons only. */
  compact?: boolean;
  /** Compact, inside a frame of its own (a campaign Unit): no outline and no method tag. */
  bare?: boolean;
  /** The action being sent, if any: its button shows the busy state. */
  busyAction?: string | null;
  onAction: (action: string) => void | Promise<unknown>;
  onChat?: () => void;
  extras?: CardExtra[];
  /** Opens the card on its own screen (from a list). */
  onOpen?: () => void;
  /** Footer links (UI/UX G.5): Help on every card, Report a Problem from Accepted onward. */
  onHelp?: () => void;
  /** Opens the card of another donor of the same Unit. */
  onOpenCard?: (cardId: string) => void;
  /** Work that opens inside the card, under its buttons (Add Another Donor). */
  children?: React.ReactNode;
  onReportProblem?: () => void;
};

export default function LifecycleRequestCard({ card, compact = false, bare = false, busyAction = null, onAction, onChat, extras = [], onOpen, onHelp, onOpenCard, onReportProblem, children }: Props) {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const l = lang(language);
  const tr = (k: string) => t(k as TranslationKey);
  const now = useNow();
  const look = presentCard(card as LcCardState);
  const cd = countdown(card, now, l);
  const next = nextLineText(card, tr, l);
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const seekerSees = card.role === "seeker";
  const other = seekerSees ? card.donor : card.seeker;
  const name = useShownName()(other.name) || tr(seekerSees ? "lc2Donor" : "lc2Seeker");
  // A finished card says when it ended instead of where (UI/UX History)
  const area = card.final?.at ? pktDateTime(card.final.at, l) : seekerSees ? card.donor.area || "" : [card.location.city, card.location.province].filter(Boolean).join(", ");
  const far = card.distance?.km ?? card.distance?.band?.replace(/ km$/, "");
  const distance = far != null ? t("distanceAwayTemplate").replace("{d}", `\u200E${far}\u200E`) : "";
  const finalCard = look.isFinal;
  const attention = look.family === "needs_attention";
  const yourMove = isYourMove(card);
  const status = `${look.held ? `${tr("lc2TileOnHold")} · ` : ""}${tr(look.nameKey)}`;
  // Held when choosing closed: its end is the appointment's date, not a paused countdown (I.3)
  const closed = heldAfterCutoff(card, now) ? card.appointment : null;
  const label = closed && !card.label && !card.holdReasons.includes("donor_busy") ? tr("lc2HeldUnitArranged") : card.label === "failure_reported" ? tr(failureLabelKey(card)) : card.label && LABEL_KEYS[card.label] ? tr(LABEL_KEYS[card.label]) : null;
  const note = finalNote(card, now);
  const tag = methodTag(card, tr, l);
  // Under 360 px the buttons stack (UI/UX M)
  const stacked = useWindowDimensions().width < 360;
  // Read as one sentence by a screen reader (UI/UX M)
  const spoken = [status, tag, name, cd ? `${tr(cd.whatKey)} ${cd.when}, ${leftText(cd, tr)}` : card.paused && !closed ? t("lc2TimerPaused") : "", next].filter(Boolean).join(", ");
  const reasons = [...new Set(card.allowedActions.map(disabledReasonKey).filter((x): x is string => !!x))];
  const notes = apptNotes(card, now);
  const buttons = cardButtons(card, !!onChat);

  const chip = (
    <View style={{ flexDirection: row, alignItems: "center", gap: 6, flexShrink: 1 }}>
      <Icon symbol={look.icon} size={16} color={look.text} />
      <AppText variant="label" weight="bold" style={{ color: look.text, flexShrink: 1 }} accessibilityRole="text">{status}</AppText>
    </View>
  );
  const labelChip = label ? (
    <View style={{ alignSelf: isRTL ? "flex-end" : "flex-start", backgroundColor: card.label === "committed_elsewhere" ? d.segment : d.amberTint, borderWidth: 1, borderColor: card.label === "committed_elsewhere" ? d.border : d.warnBorder, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 }}>
      <AppText variant="caption" weight="semibold" style={{ color: card.label === "committed_elsewhere" ? d.text2 : d.warnText }} testID="lc-label">{label}</AppText>
    </View>
  ) : null;

  const actions = buttons.length || extras.length ? (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
        {buttons.map((b) => {
          const chat = b.action === "chat";
          const wide = b.kind === "primary" && !compact;
          return (
            <LifecycleButton
              key={b.action}
              testID={`lc-action-${b.action}`}
              label={chat ? t("lc2Chat") : b.action === "choose" && card.appointment && chooseNotOpen(card) ? tr("lc2ChooseOpensOn").replace("{date}", dayMonth(pktKey(Date.parse(card.appointment.chooseOpensAt)), l)) : tr(buttonLabelKey(card, b.action))}
              kind={b.kind}
              disabled={!b.enabled || (!!busyAction && busyAction !== b.action)}
              busy={busyAction === b.action}
              onPress={() => (chat ? onChat?.() : onAction(b.action))}
              style={{ flexGrow: 1, flexShrink: 1, flexBasis: wide || stacked ? "100%" : "40%" }}
            />
          );
        })}
        {extras.map((x) => (
          <LifecycleButton key={x.key} testID={`lc-extra-${x.key}`} label={tr(x.labelKey)} kind={x.kind} onPress={x.onPress} style={{ flexGrow: 1, flexShrink: 1, flexBasis: x.kind === "primary" || stacked ? "100%" : "40%" }} />
        ))}
      </View>
      {card.allowedActions.some((a) => a.action === "extend_start_time" && a.enabled) && card.t3ExtensionsLeft != null ? (
        <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2ExtensionsLeft").replace("{n}", String(card.t3ExtensionsLeft))}</AppText>
      ) : null}
      {reasons.map((why) => (
        <AppText key={why} variant="caption" style={{ color: d.muted, textAlign: align }}>{tr(why)}</AppText>
      ))}
      {card.heldRequests ? (
        <AppText testID="lc-held-behind" variant="caption" style={{ color: d.text2, textAlign: align }}>{card.heldRequests === 1 ? t("lc2HeldBehindOne") : t("lc2HeldBehind").replace("{n}", String(card.heldRequests))}</AppText>
      ) : null}
      {notes.map((k) => (
        <AppText key={k} testID={`lc-appt-note-${k}`} variant="caption" style={{ color: d.muted, textAlign: align }}>{tr(k)}</AppText>
      ))}
    </View>
  ) : null;

  const outline = {
    backgroundColor: finalCard ? d.canvasAlt : d.surface,
    borderRadius: 20,
    borderWidth: look.held || attention ? 1.5 : 1,
    borderStyle: look.held ? ("dashed" as const) : ("solid" as const),
    borderColor: attention ? look.text : look.held ? d.muted : yourMove ? d.red + "66" : d.border,
  };

  if (compact) {
    return (
      <View testID={`lc-card-${card.id}`} style={bare ? { gap: 8 } : { ...outline, padding: 12, gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={spoken} onPress={onOpen} disabled={!onOpen} style={{ gap: 6 }}>
          <View style={{ flexDirection: row, alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <View style={{ backgroundColor: look.tint, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>{chip}</View>
            {bare ? null : (
              <View style={{ backgroundColor: d.segment, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
                <AppText variant="caption" weight="semibold" style={{ color: d.text2 }}>{tag}</AppText>
              </View>
            )}
            <AppText variant="caption" weight="bold" style={{ color: cd?.urgent ? d.red : d.text2, flexGrow: 1, textAlign: isRTL ? "left" : "right" }}>
              {bare && card.stage === "pending" ? "" : cd ? `${cd.opens ? `${tr(cd.whatKey)} ` : ""}${leftText(cd, tr)}` : card.paused && !closed ? t("lc2TimerPaused") : ""}
            </AppText>
          </View>
          {labelChip}
          <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: align }}>{compactTitle(card, name, tr)}</AppText>
          {next ? <AppText variant="caption" style={{ color: d.text2, textAlign: align }}>{next}</AppText> : null}
        </Pressable>
        {actions}
      </View>
    );
  }

  const dated = note ? tr(note.key).replace("{name}", name).replace("{date}", pktDate(note.at, l)).replace("{time}", pktLabel(note.at, l)) : "";
  const said = [note?.alone ? "" : next, dated].filter(Boolean).join(" ");
  const sentence = said ? (finalCard ? { lead: "", text: said } : splitLead(said)) : null;

  return (
    <View testID={`lc-card-${card.id}`} style={{ ...outline, overflow: "hidden" }}>
      {/* Status band: icon and exact name, method tag */}
      <Pressable accessibilityRole={onOpen ? "button" : undefined} accessibilityLabel={onOpen ? `${t("lc2OpenRequest")}, ${spoken}` : undefined} disabled={!onOpen} onPress={onOpen}>
        <View style={{ flexDirection: row, alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", backgroundColor: look.tint, paddingHorizontal: 14, paddingVertical: 9 }}>
          {chip}
          <View style={{ backgroundColor: "rgba(255,255,255,0.75)", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
            <AppText variant="caption" weight="semibold" style={{ color: "#2A4038" }} testID="lc-method-tag">{tag}</AppText>
          </View>
        </View>
        <View style={{ paddingHorizontal: 14, paddingTop: 12, gap: 10 }}>
          {labelChip}
          {/* Party row: initials, name, role, blood group, area */}
          <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
            <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: finalCard ? d.track : d.tealTint, alignItems: "center", justifyContent: "center" }}>
              {other.deleted ? <Icon name="person-outline" size={20} color={d.muted} /> : <AppText variant="label" weight="bold" style={{ color: d.ink }}>{getInitials(other.name)}</AppText>}
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: align }} numberOfLines={1}>{name}</AppText>
              <AppText variant="caption" style={{ color: d.muted, textAlign: align }} numberOfLines={2} testID="lc-party-sub">
                {[tr(seekerSees ? "lc2Donor" : "lc2Seeker"), `\u200E${card.bloodGroup}\u200E`, area, distance].filter(Boolean).join(isRTL ? "\u200F · \u200F" : " · ")}
              </AppText>
            </View>
          </View>
        </View>
      </Pressable>

      <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 14, gap: 10 }}>
        {/* The exact place: from Arrangement Confirmed only (Q-DISC-2) */}
        {showsExactPlace(card) ? (
          <View style={{ flexDirection: row, alignItems: "center", gap: 8, backgroundColor: d.tealTint, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 }} testID="lc-place">
            <Icon name="location-outline" size={15} color={d.teal} />
            <AppText variant="label" style={{ color: d.ink, flex: 1, textAlign: align }}>{[card.location.addressLine, card.location.city].filter(Boolean).join(", ")}</AppText>
          </View>
        ) : null}

        {/* Stage bar */}
        {look.stageIndex ? (
          <View style={{ gap: 4 }}>
            <View style={{ flexDirection: row, gap: 4 }}>
              {[1, 2, 3, 4, 5].map((i) => (
                <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i < look.stageIndex! ? d.teal : i === look.stageIndex ? (look.held ? "#94A3B8" : look.text) : d.track }} />
              ))}
            </View>
            <View style={{ flexDirection: row, justifyContent: "space-between", gap: 8 }}>
              <AppText variant="caption" style={{ color: d.muted, flexShrink: 1 }}>
                {t("lc2StageOf").replace("{n}", String(look.stageIndex)).replace("{stage}", tr(stageNameKey(card.stage ?? "")))}
              </AppText>
              <AppText variant="caption" style={{ color: d.muted }}>{t("lc2ChipCompleted")}</AppText>
            </View>
          </View>
        ) : null}

        {/* The one countdown: "[What] by [PKT] · [time left]" */}
        {cd ? (
          <View style={{ flexDirection: row, alignItems: "center", gap: 8 }}>
            <Icon symbol="schedule" size={16} color={cd.urgent ? d.red : d.ink} />
            <AppText variant="label" weight="bold" style={{ color: cd.urgent ? d.red : d.ink, flex: 1, textAlign: align }}>
              {`${tr(cd.whatKey)} ${cd.when} · ${leftText(cd, tr)}`}
            </AppText>
          </View>
        ) : closed ? (
          <AppText testID="lc-appt-closed" variant="label" weight="bold" style={{ color: d.text2, textAlign: align }}>
            {t("lc2ApptClosedAt").replace("{cutoff}", pktStart(closed.cutoff, l)).replace("{end}", pktLabel(closed.dateEnd, l))}
          </AppText>
        ) : card.paused ? (
          <View style={{ flexDirection: row, alignItems: "center", gap: 8 }}>
            <Icon name="pause-outline" size={16} color={d.text2} />
            <AppText variant="label" weight="bold" style={{ color: d.text2, flex: 1, textAlign: align }}>{t("lc2Paused").replace("{time}", formatLeft(card.paused.remainingMs, l))}</AppText>
          </View>
        ) : !finalCard && !look.held && card.validity?.unlimited && card.stage === "pending" ? (
          <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2CdNoExpiry")}</AppText>
        ) : null}

        {/* "Your move:" / "Waiting:" / "Next:" */}
        {sentence ? (
          <View style={{ backgroundColor: yourMove ? d.amberTint : d.segment, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 }} testID="lc-next">
            <AppText variant="label" weight="regular" style={{ color: d.ink, textAlign: align }}>
              {sentence.lead ? <AppText variant="label" weight="bold" style={{ color: d.ink }}>{`${sentence.lead} `}</AppText> : null}
              {sentence.text}
            </AppText>
          </View>
        ) : null}

        {card.final?.reason ? (
          <View testID="lc-decline-reason" style={{ borderWidth: 1, borderStyle: "dashed", borderColor: d.dot, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 }}>
            <AppText variant="caption" style={{ color: d.text2, textAlign: align }}>{t(seekerSees ? "lc2DonorReason" : "lc2YourReason").replace("{reason}", card.final.reason)}</AppText>
          </View>
        ) : null}

        {card.notes ? (
          <View style={{ borderWidth: 1, borderStyle: "dashed", borderColor: d.dot, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 }}>
            <AppText variant="caption" style={{ color: d.text2, textAlign: align }}>{card.notes}</AppText>
          </View>
        ) : null}

        {card.rating?.stars ? (
          <View style={{ flexDirection: row, alignItems: "center", gap: 6 }} testID="lc-rated">
            <Icon name="star" size={15} color={d.amber} />
            <AppText variant="caption" weight="semibold" style={{ color: d.text2 }}>{t("lc2YouRated").replace("{n}", String(card.rating.stars))}</AppText>
          </View>
        ) : null}

        {card.role === "donor" && !finalCard && ["accepted", "seeker_selected"].includes(card.stage ?? "") ? (
          <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2AddressAfterConfirm")}</AppText>
        ) : null}

        {/* Every donor asked for this Unit, with their own status */}
        {(card.unitDonors?.length ?? 0) > 1 ? (
          <View testID="lc-unit-donors" style={{ borderWidth: 1, borderColor: d.border, borderRadius: 14, overflow: "hidden" }}>
            <AppText variant="caption" weight="bold" style={{ color: d.text2, textAlign: align, backgroundColor: d.segment, paddingHorizontal: 12, paddingVertical: 8 }}>
              {t("unitDonorsTitle").replace("{n}", String(card.unitDonors!.length))}
            </AppText>
            {card.unitDonors!.map((x) => {
              const here = x.cardId === card.id;
              const state = presentCard(x as unknown as LcCardState);
              return (
                <Pressable
                  key={x.cardId}
                  testID={`lc-unit-donor-${x.cardId}`}
                  accessibilityRole={here ? "text" : "button"}
                  disabled={here || !onOpenCard}
                  onPress={() => onOpenCard?.(x.cardId)}
                  style={{ flexDirection: row, alignItems: "center", gap: 8, minHeight: 44, borderTopWidth: 1, borderTopColor: d.divider, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: here ? d.tealTint : d.surface }}
                >
                  <View style={{ flex: 1, gap: 4, alignItems: isRTL ? "flex-end" : "flex-start" }}>
                    <AppText variant="label" weight={here ? "bold" : "semibold"} style={{ color: d.ink, textAlign: align }}>
                      {`${x.donorName || t("lc2Donor")}${here ? ` · ${t("unitDonorHere")}` : ""}`}
                    </AppText>
                    <View style={{ backgroundColor: state.tint, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
                      <AppText variant="caption" weight="semibold" style={{ color: state.text }}>{`${state.held ? `${tr("lc2TileOnHold")} · ` : ""}${tr(state.nameKey)}`}</AppText>
                    </View>
                  </View>
                  {here ? null : <Icon name={isRTL ? "chevron-back" : "chevron-forward"} size={16} color={d.muted} />}
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {actions}
        {children}
      </View>

      {/* Footer: Help, Report a Problem (from Accepted onward), Chat state */}
      <View style={{ flexDirection: row, alignItems: "center", gap: 14, borderTopWidth: 1, borderTopColor: d.divider, paddingHorizontal: 14, minHeight: 44, flexWrap: "wrap" }}>
        {onHelp ? (
          <Pressable testID="lc-help" accessibilityRole="button" onPress={onHelp} hitSlop={10}>
            <AppText variant="caption" weight="bold" style={{ color: d.teal }}>{t("lc2Help")}</AppText>
          </Pressable>
        ) : null}
        {onReportProblem && card.canReportProblem ? (
          <Pressable testID="lc-report" accessibilityRole="button" onPress={onReportProblem} hitSlop={10}>
            <AppText variant="caption" weight="bold" style={{ color: d.teal }}>{t("lc2ReportProblem")}</AppText>
          </Pressable>
        ) : null}
        <Pressable testID="lc-chat-line" accessibilityRole={card.chatState === "none" ? "text" : "button"} disabled={card.chatState === "none" || !onChat} onPress={onChat} hitSlop={10} style={{ flexGrow: 1 }}>
          <AppText variant="caption" weight="semibold" style={{ color: card.chatState === "none" || !onChat ? d.muted : d.teal, textAlign: isRTL ? "left" : "right" }}>{tr(chatLineKey(card))}</AppText>
        </Pressable>
      </View>
    </View>
  );
}
