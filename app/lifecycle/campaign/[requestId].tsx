// Streak Parent Campaign (boards 17, 18, 19, 26, 29; UI/UX H): the dark summary with
// the segment bar and the Campaign Deadline (H.1), the Unit tree (H.2), open Units with
// Find Another Donor (H.3), Unit history (H.4), the deadline decision (H.5), Adjust
// Units (H.6) and End Campaign. The server decides every state and which actions are
// allowed; each action is sent once with its own Idempotency-Key and the version seen.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { BottomInset } from "../../../src/components/StickyFooter";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AuthHeader } from "../../../src/components/AuthKit";
import { RequestPageSkeleton } from "../../../src/components/LifecycleSkeleton";
import AppText from "../../../src/components/AppText";
import CoachMarks from "../../../src/components/CoachMarks";
import { useCoachScroll } from "../../../src/hooks/useCoachScroll";
import LifecycleButton from "../../../src/components/LifecycleButton";
import LifecycleCampaignSheets, { type CampaignSheet } from "../../../src/components/LifecycleCampaignSheets";
import LifecycleLiveCard from "../../../src/components/LifecycleLiveCard";
import LifecycleSentBanner from "../../../src/components/LifecycleSentBanner";
import LifecycleMessage from "../../../src/components/LifecycleMessage";
import LifecycleUnitHistory, { attemptsText } from "../../../src/components/LifecycleUnitHistory";
import { useNow } from "../../../src/hooks/useNow";
import { useRequestUpdates } from "../../../src/hooks/useRequestUpdates";
import { useDesign } from "../../../src/theme/redesign";
import { useLanguage } from "../../../src/context/LanguageContext";
import { useNotificationActions } from "../../../src/context/NotificationsContext";
import { useAlert } from "../../../src/context/AlertContext";
import type { TranslationKey } from "../../../src/i18n/translations";
import { apiError } from "../../../src/api/client";
import { lifecycleRefusal, newIdempotencyKey, requestsV2Api, type LcCampaign, type LcCampaignUnit, type LcUnitAttempt } from "../../../src/api/requests";
import { errorKey, formatLeft } from "../../../src/utils/lifecycleCardModel";
import { campaignLook, campaignStatusKey, isFinalCampaign, segmentColor, segments, unitStateKey } from "../../../src/utils/lifecycleCampaignModel";
import { presentCard, type LcCardState } from "../../../src/utils/lifecyclePresentation";
import { lang, pktLabel } from "../../../src/utils/lifecycleTime";

const DARK = { ground: "#0F3B32", box: "#1D5A4C", deadline: "#174A3F", soft: "#BFE6D8", urgent: "#FFD5DC", line: "#5E8C80" };

export default function CampaignScreen() {
  // `asked` / `skipped`: this request was just sent
  const { requestId, asked, skipped } = useLocalSearchParams<{ requestId: string; asked?: string; skipped?: string }>();
  const [sent, setSent] = useState(!!asked);
  const router = useRouter();
  const { markReadByRequest } = useNotificationActions();
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const l = lang(language);
  const tr = (k: string, vars: Record<string, string | number> = {}) =>
    Object.entries(vars).reduce((s, [name, v]) => s.split(`{${name}}`).join(String(v)), t(k as TranslationKey));
  const alert = useAlert();
  const now = useNow();
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";
  const [c, setC] = useState<LcCampaign | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [sheet, setSheetState] = useState<CampaignSheet>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<{ title: string; attempts: LcUnitAttempt[] } | null>(null);
  // How many donors can be suggested now, for the open Units' line (H.3)
  const [suggested, setSuggested] = useState<number | null>(null);
  const unitCoachRef = useRef<View>(null);
  const deadlineCoachRef = useRef<View>(null);
  const coachScroll = useCoachScroll();
  const pending = useRef<{ intent: string; key: string } | null>(null);
  const hideKey = useRef<string | null>(null);

  const setSheet = (s: CampaignSheet) => {
    setError(null);
    setSheetState(s);
  };

  const load = useCallback(async () => {
    try {
      const res = await requestsV2Api.getCampaign(String(requestId));
      setC(res.data.campaign);
      markReadByRequest(String(requestId)); // its notifications have done their job
      setMissing(false);
    } catch (err: any) {
      setMissing(err?.response?.status === 404);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [requestId, markReadByRequest]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useRequestUpdates(load);

  // The decision sheet opens by itself once (H.5.3); "Decide now" opens it again
  const status = c?.status;
  useEffect(() => {
    if (status === "awaiting_decision") setSheet("decide");
  }, [status]);

  const wantsDonors = !!c && c.allowed.findAnother && c.units.some((u) => u.state === "open");
  const campaignId = c?.id;
  useEffect(() => {
    if (!wantsDonors || !campaignId) return;
    let live = true;
    requestsV2Api
      .suggestions({ requestId: campaignId, count: 1 })
      .then((r) => live && setSuggested(r.data.total))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [wantsDonors, campaignId]);

  const keyFor = (intent: string) => {
    if (!pending.current || pending.current.intent !== intent) pending.current = { intent, key: newIdempotencyKey() };
    return pending.current.key;
  };
  const refused = (err: any, inSheet: boolean) => {
    let text: string;
    if (!err?.response?.status) {
      text = apiError(err).message; // offline: keep the key for the retry
    } else {
      pending.current = null;
      const live = err?.response?.data?.campaign;
      if (live) setC(live);
      else load();
      const code = lifecycleRefusal(err).code;
      // The donor limits are rules about this user, not a change of the request
      if (code === "SEND_LIMIT_REACHED" || code === "RATE_LIMITED") text = tr(errorKey(code));
      else text = [t("lc2ErrRequestChanged"), code && code !== "REQUEST_CHANGED" ? tr(errorKey(code)) : ""].filter((x, i, a) => x && a.indexOf(x) === i).join(" ");
    }
    if (inSheet) setError(text);
    else alert(t("errorTitle"), text);
  };

  const act = async (action: string, body: Record<string, unknown> = {}) => {
    if (!c || busy) return;
    setBusy(action === "extend" && c.status === "awaiting_decision" ? `extend:${body.days}` : action);
    setError(null);
    try {
      const res = await requestsV2Api.campaignAction(c.id, action, { version: c.version, ...body }, keyFor(`${action}:${JSON.stringify(body)}`));
      pending.current = null;
      const next = res.data.campaign;
      setC(next);
      // Units were added: their donors come next
      setSheet(action === "adjust_units" && body.add && next.allowed.findAnother && next.units.some((u) => u.state === "open") ? "fill" : null);
    } catch (err) {
      refused(err, !!sheet);
    } finally {
      setBusy(null);
    }
  };

  const sendFind = async (unit: LcCampaignUnit, donorId: string) => {
    if (!c || busy) return;
    setBusy("find");
    setError(null);
    try {
      await requestsV2Api.findAnotherDonor(c.id, unit.id, donorId, keyFor(`find:${unit.id}:${donorId}`));
      pending.current = null;
      setSheet(null);
      load();
    } catch (err) {
      refused(err, true);
    } finally {
      setBusy(null);
    }
  };

  // Hide from My List (D-3): a finished campaign leaves the seeker's own list; nothing is deleted
  const hide = async () => {
    if (!c) return;
    if (!hideKey.current) hideKey.current = newIdempotencyKey();
    try {
      await requestsV2Api.hideCard(c.id, hideKey.current);
      router.back();
    } catch (err: any) {
      if (err?.response?.status) hideKey.current = null;
      alert(t("errorTitle"), apiError(err).message);
    }
  };
  const confirmHide = () =>
    alert(t("lc2HideFromList"), t("lc2HideFromListBody"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("lc2HideFromList"), onPress: hide },
    ]);

  const openCard = (cardId: string) => {
    setHistory(null);
    router.push({ pathname: "/lifecycle/card/[cardId]", params: { cardId } });
  };

  if (loading)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvas }}>
        <AuthHeader title={t("lc2CampaignTitle")} onBack={() => router.back()} />
        <RequestPageSkeleton />
      </View>
    );
  if (!c)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvas }}>
        <AuthHeader title={t("lc2CampaignTitle")} onBack={() => router.back()} />
        <LifecycleMessage
          testID="lc-campaign-failed"
          symbol="error"
          title={t(missing ? "lc2RequestGone" : "lc2CampaignFailed")}
          action={missing ? undefined : { label: t("retryLabel"), onPress: () => { setLoading(true); load(); } }}
        />
      </View>
    );

  const final = isFinalCampaign(c.status);
  // The guidance points at an open Unit when there is one (board 22)
  const coachUnit = c.units.find((u) => u.state === "open") ?? c.units[0];
  const openUnits = c.units.filter((u) => u.state === "open").length;
  const look = campaignLook(c.status);
  const bar = segments(c.units);
  const group = `\u200E${c.bloodGroup}\u200E`;
  const title = [c.location?.city, group].filter(Boolean).join(" · ");
  const ended = c.endedBy === "no_answer" ? "lc2ClosedNoAnswer" : c.endedBy === "checkin" ? "lc2ClosedCheckin" : "lc2ClosedBySeeker";
  const box = (n: number, key: string) => (
    <View style={{ flex: 1, backgroundColor: DARK.box, borderRadius: 12, padding: 8, alignItems: "center" }}>
      <AppText variant="h3" weight="bold" style={{ color: "#FFFFFF" }}>{String(n)}</AppText>
      <AppText variant="caption" style={{ color: "#FFFFFF", textAlign: "center" }}>{tr(key)}</AppText>
    </View>
  );
  const deadline = final || c.status === "closing"
    ? null
    : c.status === "awaiting_decision"
      ? c.decisionDueAt ? { label: tr("lc2DecisionTitle"), value: pktLabel(c.decisionDueAt, l), at: c.decisionDueAt } : null
      : c.unlimited
        ? { label: tr("lc2NextCheckin"), value: c.checkIn?.nextAt ? pktLabel(c.checkIn.nextAt, l) : c.checkIn?.answerBy ? pktLabel(c.checkIn.answerBy, l) : "-", at: null }
        : c.cd ? { label: tr("lc2CampaignDeadline"), value: pktLabel(c.cd, l), at: c.cd } : null;

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <AuthHeader title={title} onBack={() => router.back()} />
      <ScrollView
        {...coachScroll.props}
        contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 14 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
      >
        {sent ? (
          <LifecycleSentBanner
            method="streak"
            asked={Number(asked) || 1}
            name={c.units.find((u) => u.current)?.current?.donor.name}
            skipped={Number(skipped) || 0}
            open={c.counts.open}
            onClose={() => setSent(false)}
          />
        ) : null}
        <AppText variant="caption" weight="bold" style={{ color: d.muted, textAlign: align }}>{t("lc2ParentCampaign")}</AppText>

        {/* H.1 summary */}
        <View testID="lc-campaign-summary" style={{ backgroundColor: DARK.ground, borderRadius: 22, padding: 16, gap: 12 }}>
          <View style={{ flexDirection: row, alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
            <View style={{ backgroundColor: look.tint, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
              <AppText testID="lc-campaign-status" variant="caption" weight="bold" style={{ color: look.text }}>
                {`${tr(campaignStatusKey(c.status))}${c.unlimited && c.status === "active" ? ` · ${t("lc2ValidityUnlimited")}` : ""}`}
              </AppText>
            </View>
            <AppText variant="caption" weight="bold" style={{ color: DARK.soft }}>{tr("lc2UnitsGroup", { n: c.unitsTotal, group })}</AppText>
          </View>
          <View style={{ flexDirection: row, alignItems: "flex-end", gap: 8 }}>
            <AppText variant="h1" weight="bold" style={{ color: "#FFFFFF" }}>{String(c.counts.completed)}</AppText>
            <AppText variant="body" weight="bold" style={{ color: DARK.soft, paddingBottom: 4 }}>{tr("lc2OfUnits", { n: c.unitsTotal })}</AppText>
            <AppText variant="bodySmall" style={{ color: "#D7EEE5", paddingBottom: 4 }}>{t("lc2UnitsCompleted")}</AppText>
          </View>
          <View style={{ flexDirection: row, gap: 4 }}>
            {bar.map((s, i) => (
              <View key={i} style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: s.dashed ? "transparent" : segmentColor(s.tone, true), borderWidth: s.dashed ? 2 : 0, borderStyle: "dashed", borderColor: segmentColor("open", true) }} />
            ))}
          </View>
          <View style={{ flexDirection: row, gap: 8 }}>
            {box(c.counts.completed, "lc2TileCompleted")}
            {box(c.counts.in_progress, "lc2CountInProgress")}
            {box(c.counts.open, final ? "lc2ChipNotCompleted" : "lc2CountOpen")}
          </View>
          {deadline ? (
            <View ref={deadlineCoachRef} collapsable={false} testID="lc-campaign-deadline" style={{ flexDirection: row, alignItems: "center", gap: 10, backgroundColor: DARK.deadline, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 }}>
              <View style={{ flex: 1 }}>
                <AppText variant="caption" style={{ color: DARK.soft, textAlign: align }}>{deadline.label}</AppText>
                <AppText variant="body" weight="bold" style={{ color: "#FFFFFF", textAlign: align }}>{`${deadline.value} PKT`}</AppText>
              </View>
              {deadline.at ? <AppText variant="bodySmall" weight="bold" style={{ color: DARK.urgent }}>{tr("lc2CdLeft", { time: formatLeft(Date.parse(deadline.at) - now, l) })}</AppText> : null}
            </View>
          ) : null}
          {c.status === "awaiting_decision" ? (
            <LifecycleButton testID="lc-campaign-decide" label={t("lc2DecideNow")} onPress={() => setSheet("decide")} />
          ) : (
            <>
              {c.allowed.extend || c.allowed.adjust ? (
                <View style={{ flexDirection: row, gap: 8 }}>
                  {c.allowed.extend ? <LifecycleButton testID="lc-campaign-extend" label={t("lc2Extend")} onPress={() => setSheet("extend")} style={{ flex: 1 }} /> : null}
                  {c.allowed.adjust ? <DarkButton testID="lc-campaign-adjust" label={t("lc2AdjustUnits")} color="#FFFFFF" border={DARK.line} onPress={() => setSheet("adjust")} /> : null}
                </View>
              ) : null}
              {c.allowed.end ? <DarkButton testID="lc-campaign-end" label={t("lc2EndCampaign")} color={DARK.urgent} border="#7A4A55" onPress={() => setSheet("end")} /> : null}
            </>
          )}
        </View>

        {/* Unlimited check-in (board 29): every 72 hours; a second prompt after 24 */}
        {c.allowed.checkIn ? (
          <View testID="lc-campaign-checkin" style={{ backgroundColor: d.surface, borderColor: d.border, borderWidth: 1, borderRadius: 18, padding: 14, gap: 10 }}>
            {c.checkIn && c.checkIn.prompts >= 2 ? <AppText variant="caption" weight="bold" style={{ color: "#8A2C06", textAlign: align }}>{t("lc2SecondReminder")}</AppText> : null}
            <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: align }}>{t("lc2CampaignCheckin")}</AppText>
            {c.checkIn?.answerBy ? (
              <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{tr(c.checkIn.prompts >= 2 ? "lc2CheckinSecondBody" : "lc2CheckinAnswerBy", { when: pktLabel(c.checkIn.answerBy, l) })}</AppText>
            ) : null}
            <View style={{ flexDirection: row, gap: 8 }}>
              <LifecycleButton testID="lc-checkin-yes" kind="primary" label={t("lc2StillNeeded")} busy={busy === "checkin_still_needed"} onPress={() => act("checkin_still_needed")} style={{ flex: 1 }} />
              <LifecycleButton testID="lc-checkin-no" kind="ending" label={t("lc2NoLongerNeeded")} onPress={() => setSheet("end")} style={{ flex: 1 }} />
            </View>
          </View>
        ) : null}

        {/* Closing and final: why it ended (H.5.5) */}
        {(c.status === "closing" || final) && c.endedAt ? (
          <View testID="lc-campaign-ended" style={{ backgroundColor: d.surface, borderColor: d.border, borderWidth: 1, borderRadius: 14, padding: 12 }}>
            <AppText variant="bodySmall" style={{ color: d.ink, textAlign: align }}>{`${tr(ended)}${c.status === "closing" ? ` ${t("lc2ClosedStillRunning")}` : ""}`}</AppText>
          </View>
        ) : null}

        {c.allowed.findAnother && openUnits > 1 ? (
          <LifecycleButton testID="lc-campaign-fill" kind="primary" label={tr("fillOpenUnits", { n: openUnits })} onPress={() => setSheet("fill")} />
        ) : null}

        {/* H.2 Unit tree: a trunk with one branch per Unit */}
        <View style={{ gap: 14 }}>
          <View pointerEvents="none" style={{ position: "absolute", top: -14, bottom: 60, width: 3, borderRadius: 2, backgroundColor: "#9FC3B6", ...(isRTL ? { right: 8 } : { left: 8 }) }} />
          {c.units.map((u, i) => {
            const open = u.state === "open";
            const last = u.attempts[0];
            const lookOf = u.state === "filled"
              ? presentCard({ stage: null, final: last?.final } as LcCardState)
              : u.current ? presentCard(u.current as LcCardState) : null;
            const color = segmentColor(bar[i].tone);
            const left = u.offerUntil ? Date.parse(u.offerUntil) - now : 0;
            return (
              <View key={u.id} ref={u.id === coachUnit?.id ? unitCoachRef : undefined} collapsable={false} testID={`lc-unit-${u.number}`} style={isRTL ? { paddingRight: 30 } : { paddingLeft: 30 }}>
                <View
                  pointerEvents="none"
                  style={{
                    position: "absolute", top: 0, width: 22, height: 24, borderBottomWidth: 3, borderColor: color, borderStyle: open ? "dashed" : "solid",
                    ...(isRTL ? { right: 8, borderBottomRightRadius: 14 } : { left: 8, borderBottomLeftRadius: 14 }),
                  }}
                />
                <View style={{ borderWidth: open ? 2 : 1.5, borderStyle: open ? "dashed" : "solid", borderColor: open ? "#94A3B8" : `${color}80`, borderRadius: 16, backgroundColor: d.surface, overflow: "hidden" }}>
                  <View style={{ flexDirection: row, alignItems: "center", justifyContent: "space-between", gap: 8, backgroundColor: lookOf?.tint ?? "#F1F4F8", paddingHorizontal: 12, paddingVertical: 8 }}>
                    <AppText variant="caption" weight="bold" style={{ color: lookOf?.text ?? "#2B3A4E", flexShrink: 1 }}>
                      {`${tr("lc2UnitN", { n: u.number }).toUpperCase()} · ${tr(open && (final || c.status === "closing") ? "lc2UnitNotFilled" : unitStateKey(u.state))}`}
                    </AppText>
                    {u.attempts.length ? (
                      <Pressable testID={`lc-unit-history-${u.number}`} accessibilityRole="button" hitSlop={12} onPress={() => setHistory({ title: tr("lc2UnitOfN", { n: u.number, total: c.unitsTotal }), attempts: u.attempts })}>
                        <AppText variant="caption" weight="bold" style={{ color: "#0B5C49", textDecorationLine: "underline" }}>{attemptsText(u.attempts.length, t)}</AppText>
                      </Pressable>
                    ) : null}
                  </View>
                  {u.current || last || (open && (c.allowed.findAnother || c.status === "awaiting_decision")) ? (
                  <View style={{ padding: 12, gap: 8 }}>
                    {u.current ? (
                      <>
                        <LifecycleLiveCard card={u.current} bare linked onCard={load} onReload={load} />
                        {u.current.stage === "pending" && !c.unlimited && c.status === "active" ? <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2PendingFollowsCd")}</AppText> : null}
                      </>
                    ) : last ? (
                      <Pressable accessibilityRole="button" onPress={() => openCard(last.cardId)}>
                        <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>
                          {u.state === "filled" ? "" : `${t("lc2LastAttempt")} `}
                          <AppText variant="bodySmall" weight="bold" style={{ color: d.ink }}>{`${last.donorName || t("lc2Donor")} · ${tr(presentCard({ stage: last.stage, final: last.final } as LcCardState).nameKey)}`}</AppText>
                          {last.final?.at ? ` (${pktLabel(last.final.at, l)})` : ""}
                        </AppText>
                      </Pressable>
                    ) : null}
                    {open && c.allowed.findAnother ? (
                      <>
                        <View style={{ backgroundColor: d.amberTint, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
                          <AppText variant="bodySmall" style={{ color: d.ink, textAlign: align }}>
                            {left > 0 ? tr(suggested === 1 ? "lc2OfferReadyOne" : suggested ? "lc2OfferReadyN" : "lc2OfferReady", { n: suggested ?? "", left: formatLeft(left, l) }) : t("lc2UnitNeedsDonor")}
                          </AppText>
                        </View>
                        <LifecycleButton testID={`lc-unit-find-${u.number}`} kind="primary" label={t("lc2FindAnotherDonor")} onPress={() => setSheet({ find: u.id })} />
                        <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{tr("lc2SameUnitHint", { n: c.unitsTotal })}</AppText>
                      </>
                    ) : open && c.allowed.findAnotherReason && c.status === "awaiting_decision" ? (
                      <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{tr(errorKey(c.allowed.findAnotherReason))}</AppText>
                    ) : null}
                  </View>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>

        {c.removedUnits?.length ? (
          <View testID="lc-removed-units" style={{ gap: 6 }}>
            <AppText variant="label" weight="bold" style={{ color: d.text2, textAlign: align }}>{t("lc2RemovedUnits")}</AppText>
            {c.removedUnits.map((u) => (
              <Pressable key={u.id} accessibilityRole="button" onPress={() => setHistory({ title: t("lc2RemovedUnits"), attempts: u.attempts })} style={{ flexDirection: row, justifyContent: "space-between", gap: 8, backgroundColor: d.segment, borderWidth: 1, borderColor: d.border, borderRadius: 12, padding: 12 }}>
                <AppText variant="bodySmall" style={{ color: d.ink, flexShrink: 1 }}>{u.attempts[0].donorName || t("lc2Donor")}</AppText>
                <AppText variant="caption" weight="bold" style={{ color: d.teal }}>{attemptsText(u.attempts.length, t)}</AppText>
              </Pressable>
            ))}
            <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2RemovedUnitsKeep")}</AppText>
          </View>
        ) : null}

        {final ? <LifecycleButton testID="lc-campaign-hide" label={t("lc2HideFromList")} onPress={confirmHide} /> : null}

        <View style={{ backgroundColor: d.surface, borderWidth: 1, borderColor: d.border, borderRadius: 16, padding: 12, gap: 4 }}>
          <AppText variant="caption" weight="bold" style={{ color: d.ink, textAlign: align }}>{t("lc2TreeTitle")}</AppText>
          <AppText variant="caption" style={{ color: d.text2, textAlign: align }}>{t("lc2TreeBody")}</AppText>
        </View>
        <BottomInset />
      </ScrollView>

      <CoachMarks
        active={!final && !sheet && !history && !sent}
        screen="lc-campaign"
        scroller={coachScroll.scroller}
        steps={[
          { id: "unit", title: t("lc2CoachUnitTitle"), description: t("lc2CoachUnitBody"), target: unitCoachRef },
          { id: "deadline", title: t("lc2CoachCdTitle"), description: t("lc2CoachCdBody"), target: deadlineCoachRef },
        ]}
      />
      <LifecycleCampaignSheets sheet={sheet} c={c} now={now} busy={busy} error={error} onSheet={setSheet} onAct={act} onFind={sendFind} onFill={(unitId, donorId, key) => requestsV2Api.findAnotherDonor(c.id, unitId, donorId, key)} onReload={load} />
      <LifecycleUnitHistory title={history?.title ?? ""} attempts={history?.attempts ?? null} onClose={() => setHistory(null)} onOpenCard={openCard} />
    </View>
  );
}

/** An outlined button on the dark summary. */
function DarkButton({ label, color, border, onPress, testID }: { label: string; color: string; border: string; onPress: () => void; testID: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexGrow: 1, flexBasis: 0, minHeight: 44, borderRadius: 999, borderWidth: 1, borderColor: border, alignItems: "center", justifyContent: "center", paddingHorizontal: 12, paddingVertical: 8, opacity: pressed ? 0.8 : 1 })}>
      <AppText variant="label" weight="bold" style={{ color, textAlign: "center" }}>{label}</AppText>
    </Pressable>
  );
}
