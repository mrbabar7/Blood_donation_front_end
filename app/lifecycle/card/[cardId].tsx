// One card of the new Request Lifecycle (engine "v2"), for its seeker or donor.
// Reachable only while the server's REQUEST_LIFECYCLE_V2 switch is on: otherwise
// the server answers 404 and the screen just shows the error.
//
// Every action is sent once per tap with its own Idempotency-Key and the card
// version the user saw. A refusal shows "This request has changed." and the card
// is replaced with the live state the server returns (UI/UX K.4).
import React, { useCallback, useRef, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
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
import { actionLabelKey, addDonorOffer, errorKey, isEndingAction, needsConfirm, type LcCardView } from "../../../src/utils/lifecycleCardModel";
import { setAddTarget } from "../../../src/utils/lifecycleAddTarget";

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
  const [failed, setFailed] = useState(false);
  // One key per intent: a network retry of the same tap reuses it.
  const pending = useRef<{ action: string; key: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await requestsV2Api.getCard(String(cardId));
      setCard(res.data.card);
      setFailed(false);
    } catch {
      setFailed(true);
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

  const send = async (action: string) => {
    if (!card) return;
    if (!pending.current || pending.current.action !== action) pending.current = { action, key: newIdempotencyKey() };
    setBusy(action);
    try {
      const res = await requestsV2Api.act(card.id, action, { version: card.version }, pending.current.key);
      pending.current = null;
      setCard(res.data.card);
      // Find More Donors: the seeker picks another donor for the same Unit
      if (res.data.next?.includes("add_another_donor")) {
        setAddTarget(res.data.card.requestId, res.data.card.bloodGroup);
        router.push("/guided-search");
      }
    } catch (err: any) {
      const status = err?.response?.status;
      if (!status) {
        // No answer (offline): keep the key so a retry of this tap is not applied twice.
        alert(t("errorTitle"), apiError(err).message);
        return;
      }
      pending.current = null;
      const refusal = lifecycleRefusal(err);
      if (refusal.card) setCard(refusal.card);
      else load();
      alert(t("lc2ErrRequestChanged"), refusal.code && refusal.code !== "REQUEST_CHANGED" ? tr(errorKey(refusal.code)) : undefined);
    } finally {
      setBusy(null);
    }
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
  };
  const onAction = (action: string) => {
    if (!needsConfirm(action)) return send(action);
    alert(tr(actionLabelKey(action)), CONFIRM_BODY[action] ? tr(CONFIRM_BODY[action]) : undefined, [
      { text: t("cancel"), style: "cancel" },
      { text: tr(actionLabelKey(action)), style: isEndingAction(action) ? "destructive" : "default", onPress: () => send(action) },
    ]);
  };

  // Add Another Donor for This Unit / Find Another Donor: the seeker picks a donor in
  // the usual search; that donor's profile then adds the card to this request.
  const offer = card ? addDonorOffer(card) : null;
  const extras = card && offer
    ? [
        {
          key: offer,
          labelKey: offer === "find" ? "lc2FindAnotherDonor" : "lc2AddAnotherDonor",
          onPress: () => {
            setAddTarget(card.requestId, card.bloodGroup);
            router.push("/guided-search");
          },
        },
      ]
    : [];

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
            <LifecycleRequestCard card={card} busyAction={busy} onAction={onAction} extras={extras} />
          ) : failed ? (
            <AppText variant="body" style={{ color: d.muted, textAlign: "center", marginTop: 40 }}>
              {t("lc2ErrRequestChanged")}
            </AppText>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}
