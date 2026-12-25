// One request card, for its seeker or donor.
//
// Every action is sent once per tap with its own Idempotency-Key and the card
// version the user saw. A refusal shows "This request has changed." and the card
// is replaced with the live state the server returns (UI/UX K.4).
import React, { useCallback, useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Modal, Pressable, RefreshControl, ScrollView, TextInput, View } from "react-native";
import AppButton from "../../../src/components/AppButton";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AuthHeader } from "../../../src/components/AuthKit";
import ScreenLoader from "../../../src/components/ScreenLoader";
import AppText from "../../../src/components/AppText";
import LifecycleRequestCard from "../../../src/components/LifecycleRequestCard";
import { useDesign } from "../../../src/theme/redesign";
import { useLanguage } from "../../../src/context/LanguageContext";
import { useAlert } from "../../../src/context/AlertContext";
import type { TranslationKey } from "../../../src/i18n/translations";
import { apiError } from "../../../src/api/client";
import { lifecycleRefusal, newIdempotencyKey, requestsV2Api } from "../../../src/api/requests";
import { addDonorOffer, buttonLabelKey, canEditRequest, errorKey, isEndingAction, isStatementAction, needsConfirm, type LcCardView } from "../../../src/utils/lifecycleCardModel";
import { AppealSheet, CasePanel, StatementSheet, type PickedFile } from "../../../src/components/LifecycleCasePanels";
import { setAddTarget } from "../../../src/utils/lifecycleAddTarget";
import { guideScreenFor, guideSeenKey } from "../../../src/utils/lifecycleGuide";
import { useAuth } from "../../../src/context/AuthContext";
import { useRequestUpdates } from "../../../src/hooks/useRequestUpdates";

export default function LifecycleCardScreen() {
  const { cardId } = useLocalSearchParams<{ cardId: string }>();
  const router = useRouter();
  const d = useDesign();
  const { t } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const alert = useAlert();
  const [card, setCard] = useState<LcCardView | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  /** Why the card could not be opened: it is gone or not this user's, or loading failed. */
  const [failed, setFailed] = useState<"gone" | "error" | null>(null);
  // One key per intent: a network retry of the same tap reuses it.
  const pending = useRef<{ action: string; key: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await requestsV2Api.getCard(String(cardId));
      setCard(res.data.card);
      setFailed(null);
    } catch (err: any) {
      const status = err?.response?.status;
      setFailed(status === 403 || status === 404 ? "gone" : "error");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [cardId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useRequestUpdates(() => {
    if (!busy) load();
  });

  // The "How requests work" guide opens once, from the first request sent or
  // received (J.2), on the side the user is on.
  const { user } = useAuth();
  const guideChecked = useRef(false);
  const cardRole = card && !card.earlier ? card.role : undefined;
  useEffect(() => {
    if (!cardRole || guideChecked.current) return;
    guideChecked.current = true;
    const key = guideSeenKey(user?.userId);
    AsyncStorage.getItem(key)
      .then((seen) => {
        if (seen === "1") return;
        void AsyncStorage.setItem(key, "1");
        router.push({ pathname: "/lifecycle/guide", params: { side: cardRole } } as any);
      })
      .catch(() => {});
  }, [cardRole, user?.userId, router]);

  const send = async (action: string, details?: string) => {
    if (!card) return false;
    if (!pending.current || pending.current.action !== action) pending.current = { action, key: newIdempotencyKey() };
    setBusy(action);
    let sent = false;
    try {
      const res = await requestsV2Api.act(card.id, action, { version: card.version, ...(details ? { details } : {}) }, pending.current.key);
      pending.current = null;
      setCard(res.data.card);
      sent = true;
      // Find More Donors: the seeker picks another donor for the same Unit
      if (res.data.next?.includes("add_another_donor")) {
        setAddTarget(res.data.card.requestId!, res.data.card.bloodGroup);
        router.push("/guided-search");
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
      if (refusal.card) setCard(refusal.card);
      else load();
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
    if (action === "cant_proceed" && card?.stage === "donation_started") return card.failure ? undefined : tr("lc2ConfirmDonationDidntHappen");
    if (action === "mark_complete" && card?.failure) return tr("lc2ConfirmIHaveDonated");
    return CONFIRM_BODY[action] ? tr(CONFIRM_BODY[action]) : undefined;
  };
  const onAction = (action: string) => {
    if (card && isStatementAction(card, action)) return setStatementFor(action);
    if (!needsConfirm(action)) return send(action);
    const label = card ? tr(buttonLabelKey(card, action)) : action;
    alert(label, confirmBody(action), [
      { text: t("cancel"), style: "cancel" },
      { text: label, style: isEndingAction(action) ? "destructive" : "default", onPress: () => send(action) },
    ]);
  };

  // Needs Attention statement (board 27): the statement, then the optional photo.
  const [statementFor, setStatementFor] = useState<string | null>(null);
  const uploadEvidence = async (file: PickedFile) => {
    if (!card) return false;
    try {
      await requestsV2Api.addEvidence(card.id, file, newIdempotencyKey());
      return true;
    } catch {
      return false;
    }
  };
  const sendStatement = async (action: string, details: string, file: PickedFile | null) => {
    const ok = await send(action, details);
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
    if (!card || !appealing) return;
    if (!appealKey.current) appealKey.current = newIdempotencyKey();
    setAppealBusy(true);
    try {
      if (appealing === "outcome") await requestsV2Api.appeal(card.id, reason, appealKey.current);
      else if (card.case?.restriction) await requestsV2Api.appealRestriction(card.case.restriction.id, reason, appealKey.current);
      appealKey.current = null;
      if (file && appealing === "outcome") await uploadEvidence(file);
      setAppealing(null);
      alert(t("lc2AppealSent"), t("lc2AppealSentBody"));
      load();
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
    if (!card || !reportText.trim()) return;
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

  // Add Another Donor for This Unit / Find Another Donor: the seeker picks a donor in
  // the usual search; that donor's profile then adds the card to this request.
  const offer = card ? addDonorOffer(card) : null;
  const extras: { key: string; labelKey: string; onPress: () => void }[] = card?.requestId && offer
    ? [
        {
          key: offer,
          labelKey: offer === "find" ? "lc2FindAnotherDonor" : "lc2AddAnotherDonor",
          onPress: () => {
            setAddTarget(card.requestId!, card.bloodGroup);
            router.push("/guided-search");
          },
        },
      ]
    : [];
  // RL-77: the seeker can change the notes and the location while the card is live
  if (card && canEditRequest(card)) {
    extras.push({ key: "edit", labelKey: "lc2EditRequest", onPress: () => router.push({ pathname: "/lifecycle/edit/[cardId]", params: { cardId: card.id } } as any) });
  }
  // Appointment: the seeker's card links to the appointment (timeline, date change, Units)
  if (card?.appointment?.requestId && card.role === "seeker") {
    const requestId = card.appointment.requestId;
    extras.push({ key: "appointment", labelKey: "lc2OpenAppointment", onPress: () => router.push({ pathname: "/lifecycle/appointment/[requestId]", params: { requestId } } as any) });
  }
  // Streak: the seeker's card links back to its campaign (H.2)
  if (card?.campaign && card.role === "seeker") {
    const requestId = card.campaign.requestId;
    extras.push({ key: "campaign", labelKey: "lc2OpenCampaign", onPress: () => router.push({ pathname: "/lifecycle/campaign/[requestId]", params: { requestId } } as any) });
  }

  // Hide from My List (D-3): a finished request leaves this user's own list; nothing is deleted.
  const hideKey = useRef<string | null>(null);
  const hide = async () => {
    if (!card) return;
    if (!hideKey.current) hideKey.current = newIdempotencyKey();
    try {
      await requestsV2Api.hideCard(card.id, hideKey.current);
      router.back();
    } catch (err: any) {
      if (err?.response?.status) hideKey.current = null;
      alert(t("errorTitle"), apiError(err).message);
    }
  };
  // A Streak card is listed as part of its campaign, so it is never hidden on its own.
  if (card?.final && !card.campaign) {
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
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <AuthHeader title={t("lc2RequestCard")} onBack={() => router.back()} />
      {loading ? (
        <ScreenLoader />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        >
          {card ? (
            <LifecycleRequestCard
              card={card}
              busyAction={busy}
              onAction={onAction}
              extras={extras}
              onHelp={() => router.push({ pathname: "/lifecycle/guide", params: { screen: String(guideScreenFor(card.role, card.stage, !!card.final)) } } as any)}
              onReportProblem={() => setReportOpen(true)}
            />
          ) : null}
          {card ? (
            <CasePanel card={card} nowMs={Date.now()} onAppeal={() => setAppealing("outcome")} onAppealRestriction={() => setAppealing("restriction")} />
          ) : failed ? (
            <View testID="lc-card-failed" style={{ alignItems: "center", gap: 14, marginTop: 40 }}>
              <AppText variant="body" style={{ color: d.muted, textAlign: "center" }}>
                {t(failed === "gone" ? "requestUnavailableBody" : "requestOpenFailedBody")}
              </AppText>
              {failed === "error" ? <AppButton label={t("retryLabel")} variant="outline" height={46} onPress={() => { setLoading(true); load(); }} /> : null}
            </View>
          ) : null}
        </ScrollView>
      )}
      {card ? (
        <StatementSheet
          card={card}
          action={statementFor}
          visible={!!statementFor}
          busy={!!busy}
          onClose={() => setStatementFor(null)}
          onSend={sendStatement}
        />
      ) : null}
      <AppealSheet
        visible={!!appealing}
        busy={appealBusy}
        title={appealing === "restriction" ? t("lc2RestrictionAppeal") : t("lc2AppealTitle")}
        withPhoto={appealing === "outcome"}
        onClose={() => setAppealing(null)}
        onSend={sendAppeal}
      />
      <Modal visible={reportOpen} transparent animationType="slide" onRequestClose={() => setReportOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: d.scrim }} onPress={() => setReportOpen(false)} />
        <View style={{ backgroundColor: d.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 12 }}>
          <AppText variant="h3" weight="semibold" style={{ color: d.ink }}>{t("lc2ReportProblem")}</AppText>
          <AppText variant="bodySmall" style={{ color: d.muted }}>{t("lc2ReportHint")}</AppText>
          <TextInput
            testID="lc-report-text"
            value={reportText}
            onChangeText={setReportText}
            multiline
            maxLength={2000}
            placeholder={t("lc2ReportPlaceholder")}
            placeholderTextColor={d.muted}
            style={{ minHeight: 110, borderWidth: 1, borderColor: d.border, borderRadius: 12, padding: 12, color: d.ink, textAlignVertical: "top" }}
          />
          <AppButton label={t("lc2ReportSend")} onPress={sendReport} isLoading={reporting} disabled={!reportText.trim()} testID="lc-report-send" />
        </View>
      </Modal>
    </View>
  );
}
