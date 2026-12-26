// A request card that can be acted on, wherever it is shown: its own screen, the
// Requests list, Donor Home and the Home sheet. It sends the actions, opens the
// statement, appeal, report and rating sheets, and hands every answer of the server
// back to the screen that shows it.
//
// Every action is sent once per tap with its own Idempotency-Key and the card
// version the user saw. A refusal shows "This request has changed." and the card
// is replaced with the live state the server returns (UI/UX K.4).
import React, { useRef, useState } from "react";
import { Modal, Pressable, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import AppButton from "./AppButton";
import AppText from "./AppText";
import RatingModal from "./RatingModal";
import LifecycleAddDonor from "./LifecycleAddDonor";
import LifecycleRequestCard, { type CardExtra } from "./LifecycleRequestCard";
import { AppealSheet, CasePanel, DeclineSheet, StatementSheet, type PickedFile } from "./LifecycleCasePanels";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { useAlert } from "../context/AlertContext";
import type { TranslationKey } from "../i18n/translations";
import { apiError } from "../api/client";
import { lifecycleRefusal, newIdempotencyKey, requestsV2Api } from "../api/requests";
import { addDonorOffer, buttonLabelKey, canEditRequest, errorKey, isEndingAction, isStatementAction, needsConfirm, type LcCardView } from "../utils/lifecycleCardModel";
import { guideScreenFor } from "../utils/lifecycleGuide";
import { useReleaseAll } from "../hooks/useReleaseAll";
import { useAuth } from "../context/AuthContext";
import { useFeatureFlag } from "../context/FeatureFlagContext";
import { useSocket } from "../context/SocketContext";
import { startVoiceCall } from "../utils/callActions";

type Props = {
  card: LcCardView;
  compact?: boolean;
  bare?: boolean;
  /** The server's new state of this card. */
  onCard: (card: LcCardView) => void;
  /** Reads the card or the list again. */
  onReload: () => void;
  /** The card left this user's list (Hide from My List). */
  onHidden?: () => void;
  /** Shown in a list: tapping the card opens its own screen. */
  linked?: boolean;
  /** Called before another screen opens, e.g. to close the Home sheet. */
  onLeave?: () => void;
  /** Opens with the donor list for this Unit already open. */
  add?: boolean;
};

export default function LifecycleLiveCard({ card, compact = false, bare = false, onCard, onReload, onHidden = () => {}, linked = false, onLeave, add = false }: Props) {
  const router = useRouter();
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  const tr = (k: string) => t(k as TranslationKey);
  const alert = useAlert();
  const go = (to: any) => {
    onLeave?.();
    router.push(to);
  };
  const [busy, setBusy] = useState<string | null>(null);
  const releaseHeld = useReleaseAll(onReload);
  // One key per intent: a network retry of the same tap reuses it.
  const pending = useRef<{ action: string; key: string } | null>(null);

  // Buttons the card offers besides the server's
  const extras: CardExtra[] = [];
  const { user } = useAuth();
  const socket = useSocket();
  const callsOn = useFeatureFlag("voice_calling");
  // The donor list open inside the card, by the title it was opened with. A compact card
  // has no room for it: its own screen opens instead, with the list open.
  const [adding, setAdding] = useState<string | null>(add ? "lc2AddAnotherDonor" : null);
  const openAdd = (titleKey: string) => {
    if (compact || bare) go({ pathname: "/lifecycle/card/[cardId]", params: { cardId: card.id, add: "1" } } as any);
    else setAdding(titleKey);
  };

  const send = async (action: string, words: { details?: string; reason?: string } = {}) => {
    if (!pending.current || pending.current.action !== action) pending.current = { action, key: newIdempotencyKey() };
    setBusy(action);
    let sent = false;
    try {
      const res = await requestsV2Api.act(card.id, action, { version: card.version, ...words }, pending.current.key);
      pending.current = null;
      onCard(res.data.card);
      sent = true;
      // Rating is optional and offered once, right after the donation is marked complete.
      if (action === "mark_complete" && res.data.card.rating && !res.data.card.rating.stars) setRatingOpen(true);
      // Find More Donors: the seeker picks another donor for the same Unit
      if (res.data.next?.includes("add_another_donor")) {
        openAdd("lc2FindAnotherDonor");
      }
    } catch (err: any) {
      const status = err?.response?.status;
      if (!status) {
        // No answer (offline): keep the key so a retry of this tap is not applied twice.
        alert(t("errorTitle"), apiError(err).message);
        return false;
      }
      pending.current = null;
      const refusal = lifecycleRefusal(err);
      if (refusal.card) onCard(refusal.card);
      else onReload();
      alert(t("lc2ErrRequestChanged"), refusal.code && refusal.code !== "REQUEST_CHANGED" ? tr(errorKey(refusal.code)) : undefined);
    } finally {
      setBusy(null);
    }
    return sent;
  };

  const CONFIRM_BODY: Record<string, string> = {
    choose: "lc2ConfirmChoose",
    release: "lc2ConfirmRelease",
    cancel_selection: "lc2ConfirmCancelSelection",
    confirm_arrangement: "lc2ConfirmConfirmArrangement",
    donation_started: "lc2ConfirmDonationStarted",
    mark_complete: "lc2ConfirmMarkComplete",
    cant_proceed: "lc2ConfirmCantProceed",
    cancel_arrangement: "lc2ConfirmCancelArrangement",
    donation_didnt_happen: "lc2ConfirmDonationDidntHappen",
    i_have_donated: "lc2ConfirmIHaveDonated",
  };
  const confirmBody = (action: string) => {
    // After Donation Started, Can't Proceed is a failure report (FD 12), not the arrangement ending
    if (action === "cant_proceed" && card.stage === "donation_started") return card.failure ? undefined : tr("lc2ConfirmDonationDidntHappen");
    if (action === "mark_complete" && card.failure) return tr("lc2ConfirmIHaveDonated");
    return CONFIRM_BODY[action] ? tr(CONFIRM_BODY[action]) : undefined;
  };
  const onAction = (action: string) => {
    if (isStatementAction(card, action)) return setStatementFor(action);
    if (action === "cant_help_now") return setDeclining(true);
    if (!needsConfirm(action)) return send(action);
    const label = tr(buttonLabelKey(card, action));
    alert(label, confirmBody(action), [
      { text: t("cancel"), style: "cancel" },
      { text: label, style: isEndingAction(action) ? "destructive" : "default", onPress: () => send(action) },
    ]);
  };

  // Can't Help Now takes an optional reason (D-21 (4)); the seeker reads it on the card
  const [declining, setDeclining] = useState(false);
  const decline = async (reason: string) => {
    if (await send("cant_help_now", reason ? { reason } : {})) setDeclining(false);
  };

  // Needs Attention statement (board 27): the statement, then the optional photo or document.
  const [statementFor, setStatementFor] = useState<string | null>(null);
  const uploadEvidence = async (file: PickedFile) => {
    try {
      await requestsV2Api.addEvidence(card.id, file, newIdempotencyKey());
      return true;
    } catch {
      return false;
    }
  };
  const sendStatement = async (action: string, details: string, file: PickedFile | null) => {
    const ok = await send(action, details ? { details } : {});
    if (!ok) return;
    setStatementFor(null);
    if (file && !(await uploadEvidence(file))) alert(t("errorTitle"), t("lc2StmtEvidenceFailed"));
    else alert(t("lc2StmtSent"), t("lc2NeedsAttentionSent"));
  };

  // Appeal of the Admin outcome or of a restriction (board 28)
  const [appealing, setAppealing] = useState<null | "outcome" | "restriction">(null);
  const [appealBusy, setAppealBusy] = useState(false);
  const appealKey = useRef<string | null>(null);
  const sendAppeal = async (reason: string, file: PickedFile | null) => {
    if (!appealing) return;
    if (!appealKey.current) appealKey.current = newIdempotencyKey();
    setAppealBusy(true);
    try {
      if (appealing === "outcome") await requestsV2Api.appeal(card.id, reason, appealKey.current);
      else if (card.case?.restriction) await requestsV2Api.appealRestriction(card.case.restriction.id, reason, appealKey.current);
      appealKey.current = null;
      const uploaded = !file || appealing !== "outcome" || (await uploadEvidence(file));
      setAppealing(null);
      alert(t("lc2AppealSent"), t(uploaded ? "lc2AppealSentBody" : "lc2AppealFileFailed"));
      onReload();
    } catch (err: any) {
      if (err?.response?.status) appealKey.current = null;
      const refusal = lifecycleRefusal(err);
      alert(t("errorTitle"), refusal.code ? tr(errorKey(refusal.code)) : apiError(err).message);
    } finally {
      setAppealBusy(false);
    }
  };

  // Report a Problem (RL-95): a Support Inbox ticket linked to this card. It never
  // changes the request. One key per report, reused if the network drops.
  const [reportOpen, setReportOpen] = useState(false);
  const [reportText, setReportText] = useState("");
  const [reporting, setReporting] = useState(false);
  const reportKey = useRef<string | null>(null);
  const sendReport = async () => {
    if (!reportText.trim()) return;
    if (!reportKey.current) reportKey.current = newIdempotencyKey();
    setReporting(true);
    try {
      await requestsV2Api.reportProblem(card.id, reportText.trim(), reportKey.current);
      reportKey.current = null;
      setReportOpen(false);
      setReportText("");
      alert(t("lc2ReportSentTitle"), t("lc2ReportSentBody"));
    } catch (err: any) {
      if (err?.response?.status) reportKey.current = null;
      alert(t("errorTitle"), apiError(err).message);
    } finally {
      setReporting(false);
    }
  };

  // In-app call with the other side, while the chat is open (TB-2)
  if (card.callUserId && callsOn && socket) {
    const toUserId = card.callUserId;
    extras.push({
      key: "call",
      labelKey: "lc2Call",
      onPress: () => {
        onLeave?.();
        startVoiceCall(socket, router, { requestId: card.id, toUserId, toUserName: (card.role === "seeker" ? card.donor.name : card.seeker.name) || undefined, fromName: user?.name });
      },
    });
  }
  // Add Another Donor for This Unit / Find Another Donor open inside this card, with the
  // request's own blood group and location (LifecycleAddDonor).
  const offer = addDonorOffer(card);
  if (card.requestId && offer && !adding) {
    const labelKey = offer === "find" ? "lc2FindAnotherDonor" : "lc2AddAnotherDonor";
    extras.push({ key: offer, kind: card.final ? "primary" : "outline", labelKey, onPress: () => openAdd(labelKey) });
  }
  // Streak frozen at its deadline: the seeker's move is the campaign's decision (K.1)
  const frozen = card.label === "frozen_campaign" && card.role === "seeker";
  // RL-77: the seeker can change the notes and the location while the card is live
  if (canEditRequest(card)) {
    extras.push({ key: "edit", labelKey: "lc2EditRequest", onPress: () => go({ pathname: "/lifecycle/edit/[cardId]", params: { cardId: card.id } } as any) });
  }
  // Appointment: the seeker's card links to the appointment (timeline, date change, Units)
  if (card.appointment?.requestId && card.role === "seeker") {
    const requestId = card.appointment.requestId;
    extras.push({ key: "appointment", labelKey: "lc2OpenAppointment", onPress: () => go({ pathname: "/lifecycle/appointment/[requestId]", params: { requestId } } as any) });
  }
  // Streak: the seeker's card links back to its campaign (H.2)
  if (card.campaign && card.role === "seeker") {
    const requestId = card.campaign.requestId;
    extras.push({ key: "campaign", kind: frozen ? "primary" : "outline", labelKey: frozen ? "lc2OpenCampaignDecision" : "lc2OpenCampaign", onPress: () => go({ pathname: "/lifecycle/campaign/[requestId]", params: { requestId } } as any) });
  }

  // Needs Attention: the donor is asked to free the requests held behind it (K.1, board 27)
  if (card.heldRequests) extras.push({ key: "release-held", labelKey: "lc2ReleaseHeld", onPress: () => releaseHeld.ask() });

  // Star rating after a completed donation: optional, once.
  const [ratingOpen, setRatingOpen] = useState(false);
  const [ratingBusy, setRatingBusy] = useState(false);
  const rateKey = useRef<string | null>(null);
  const rate = async (stars: number) => {
    if (!rateKey.current) rateKey.current = newIdempotencyKey();
    setRatingBusy(true);
    try {
      const res = await requestsV2Api.rateDonor(card.id, stars, rateKey.current);
      rateKey.current = null;
      setRatingOpen(false);
      onCard(res.data.card);
    } catch (err: any) {
      if (err?.response?.status) rateKey.current = null;
      setRatingOpen(false);
      alert(t("errorTitle"), apiError(err).message);
    } finally {
      setRatingBusy(false);
    }
  };
  if (card.rating && !card.rating.stars) extras.push({ key: "rate", labelKey: "lc2RateDonor", onPress: () => setRatingOpen(true) });

  const openChat = () =>
    go({ pathname: "/chat/[requestId]", params: { requestId: card.id, peerName: (card.role === "seeker" ? card.donor.name : card.seeker.name) || "" } } as any);

  // Hide from My List (D-3): a finished request leaves this user's own list; nothing is deleted.
  const hideKey = useRef<string | null>(null);
  const hide = async () => {
    if (!hideKey.current) hideKey.current = newIdempotencyKey();
    try {
      await requestsV2Api.hideCard(card.id, hideKey.current);
      onHidden();
    } catch (err: any) {
      if (err?.response?.status) hideKey.current = null;
      alert(t("errorTitle"), apiError(err).message);
    }
  };
  // A Streak card is listed as part of its campaign, so it is never hidden on its own.
  if (card.final && !card.campaign) {
    extras.push({
      key: "hide",
      labelKey: "lc2HideFromList",
      onPress: () =>
        alert(t("lc2HideFromList"), t("lc2HideFromListBody"), [
          { text: t("cancel"), style: "cancel" },
          { text: t("lc2HideFromList"), onPress: hide },
        ]),
    });
  }

  return (
    <View>
      <LifecycleRequestCard
        card={card}
        compact={compact || bare}
        bare={bare}
        busyAction={busy}
        onAction={onAction}
        onChat={card.chatState === "none" ? undefined : openChat}
        extras={bare && linked ? [{ key: "open", labelKey: "lc2OpenCard", onPress: () => go({ pathname: "/lifecycle/card/[cardId]", params: { cardId: card.id } } as any) }] : compact || bare ? [] : extras}
        onOpen={linked ? () => go({ pathname: "/lifecycle/card/[cardId]", params: { cardId: card.id } } as any) : undefined}
        onHelp={() => go({ pathname: "/lifecycle/guide", params: { screen: String(guideScreenFor(card.role, card.stage, !!card.final)) } } as any)}
        onReportProblem={() => setReportOpen(true)}
        onOpenCard={(cardId) => go({ pathname: "/lifecycle/card/[cardId]", params: { cardId } } as any)}
      >
        {adding && card.requestId ? (
          <LifecycleAddDonor
            card={card}
            title={tr(adding)}
            onClose={() => setAdding(null)}
            onEdit={canEditRequest(card) ? () => go({ pathname: "/lifecycle/edit/[cardId]", params: { cardId: card.id } } as any) : undefined}
            onSent={onReload}
          />
        ) : null}
      </LifecycleRequestCard>
      {compact || bare ? null : <CasePanel card={card} nowMs={Date.now()} onAppeal={() => setAppealing("outcome")} onAppealRestriction={() => setAppealing("restriction")} />}
      <RatingModal
        visible={ratingOpen}
        onClose={() => setRatingOpen(false)}
        onSubmit={rate}
        submitting={ratingBusy}
        title={t("lc2RateDonor")}
        message={t("lc2RateBody").replace("{name}", card.donor.name || t("lc2Donor"))}
      />
      {declining ? <DeclineSheet name={card.seeker.name || t("lc2Seeker")} blocks={card.stage === "pending"} busy={busy === "cant_help_now"} onClose={() => setDeclining(false)} onSend={decline} /> : null}
      {statementFor ? (
        <StatementSheet
          card={card}
          action={statementFor}
          visible
          busy={!!busy}
          onClose={() => setStatementFor(null)}
          onSend={sendStatement}
        />
      ) : null}
      {appealing ? (
      <AppealSheet
        visible
        busy={appealBusy}
        title={appealing === "restriction" ? t("lc2RestrictionAppeal") : t("lc2AppealTitle")}
        withFile={appealing === "outcome"}
        onClose={() => setAppealing(null)}
        onSend={sendAppeal}
      />
      ) : null}
      {reportOpen ? (
      <Modal visible transparent animationType="slide" onRequestClose={() => setReportOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: d.scrim }} onPress={() => setReportOpen(false)} />
        <View style={{ backgroundColor: d.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 12 }}>
          <AppText variant="h3" weight="semibold" style={{ color: d.ink, textAlign: align }}>{t("lc2ReportProblem")}</AppText>
          <AppText variant="bodySmall" style={{ color: d.muted, textAlign: align }}>{t("lc2ReportHint")}</AppText>
          <TextInput
            testID="lc-report-text"
            value={reportText}
            onChangeText={setReportText}
            multiline
            maxLength={2000}
            placeholder={t("lc2ReportPlaceholder")}
            placeholderTextColor={d.muted}
            style={{ minHeight: 110, borderWidth: 1, borderColor: d.border, borderRadius: 12, padding: 12, color: d.ink, textAlign: align, textAlignVertical: "top" }}
          />
          <AppButton label={t("lc2ReportSend")} onPress={sendReport} isLoading={reporting} disabled={!reportText.trim()} testID="lc-report-send" />
        </View>
      </Modal>
      ) : null}
    </View>
  );
}
