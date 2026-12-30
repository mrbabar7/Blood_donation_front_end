// Appointment Request (boards 20, 21; UI/UX I): the date and its timeline (I.2), the
// Units with their cards, Add or Find Another Donor (not within 6h of the cutoff), and
// changing the date before any Accept (Q-APT-8). There is no campaign-level status. The
// server decides every state and which actions are allowed; each action is sent once
// with its own Idempotency-Key.
import React, { useCallback, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AuthHeader } from "../../../src/components/AuthKit";
import { RequestPageSkeleton } from "../../../src/components/LifecycleSkeleton";
import AppText from "../../../src/components/AppText";
import LifecycleAppointmentCalendar from "../../../src/components/LifecycleAppointmentCalendar";
import { AppointmentTimeline } from "../../../src/components/LifecycleAppointmentTimes";
import LifecycleButton from "../../../src/components/LifecycleButton";
import LifecycleFillUnits from "../../../src/components/LifecycleFillUnits";
import LifecycleFindDonor from "../../../src/components/LifecycleFindDonor";
import LifecycleLiveCard from "../../../src/components/LifecycleLiveCard";
import LifecycleSentBanner from "../../../src/components/LifecycleSentBanner";
import LifecycleMessage from "../../../src/components/LifecycleMessage";
import BottomSheet, { SheetTitle } from "../../../src/components/BottomSheet";
import LifecycleUnitHistory, { attemptsText } from "../../../src/components/LifecycleUnitHistory";
import { useNow } from "../../../src/hooks/useNow";
import { useRequestUpdates } from "../../../src/hooks/useRequestUpdates";
import StickyFooter, { BottomInset } from "../../../src/components/StickyFooter";
import { useDesign } from "../../../src/theme/redesign";
import { useLanguage } from "../../../src/context/LanguageContext";
import type { TranslationKey } from "../../../src/i18n/translations";
import { apiError } from "../../../src/api/client";
import { lifecycleRefusal, newIdempotencyKey, requestsV2Api, type LcAppointment, type LcAppointmentUnit, type LcUnitAttempt } from "../../../src/api/requests";
import { errorKey } from "../../../src/utils/lifecycleCardModel";
import { apptUnitOffer } from "../../../src/utils/lifecycleAppointmentModel";
import { unitStateKey } from "../../../src/utils/lifecycleCampaignModel";
import { presentCard, type LcCardState } from "../../../src/utils/lifecyclePresentation";
import { lang, pktLabel, shortDay } from "../../../src/utils/lifecycleTime";

export default function AppointmentScreen() {
  // `asked` / `skipped`: this request was just sent
  const { requestId, asked, skipped } = useLocalSearchParams<{ requestId: string; asked?: string; skipped?: string }>();
  const [sent, setSent] = useState(!!asked);
  const router = useRouter();
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const l = lang(language);
  const tr = (k: string, vars: Record<string, string | number> = {}) =>
    Object.entries(vars).reduce((s, [name, v]) => s.split(`{${name}}`).join(String(v)), t(k as TranslationKey));
  const now = useNow();
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";
  const [a, setA] = useState<LcAppointment | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState<"date" | "find" | null>(null);
  const [sheet, setSheetState] = useState<null | "date" | "fill" | { find: string }>(null);
  const [error, setError] = useState<string | null>(null);
  const [newDate, setNewDate] = useState<string | null>(null);
  const [history, setHistory] = useState<{ title: string; attempts: LcUnitAttempt[] } | null>(null);
  const pending = useRef<{ intent: string; key: string } | null>(null);

  const setSheet = (s: typeof sheet) => {
    setError(null);
    setSheetState(s);
  };

  const load = useCallback(async () => {
    try {
      const res = await requestsV2Api.getAppointment(String(requestId));
      setA(res.data.appointment);
      setMissing(false);
    } catch (err: any) {
      setMissing(err?.response?.status === 404);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [requestId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useRequestUpdates(load);

  const keyFor = (intent: string) => {
    if (!pending.current || pending.current.intent !== intent) pending.current = { intent, key: newIdempotencyKey() };
    return pending.current.key;
  };
  const refused = (err: any) => {
    if (!err?.response?.status) return setError(apiError(err).message); // offline: keep the key for the retry
    pending.current = null;
    const fresh = err?.response?.data?.appointment;
    if (fresh) setA(fresh);
    else load();
    const code = lifecycleRefusal(err).code;
    // The donor limits are rules about this user, not a change of the request
    if (code === "SEND_LIMIT_REACHED" || code === "RATE_LIMITED") return setError(tr(errorKey(code)));
    setError([t("lc2ErrRequestChanged"), code && code !== "REQUEST_CHANGED" ? tr(errorKey(code)) : ""].filter((x, i, all) => x && all.indexOf(x) === i).join(" "));
  };

  const changeDate = async (date: string) => {
    if (!a || busy) return;
    setBusy("date");
    setError(null);
    try {
      const res = await requestsV2Api.changeAppointmentDate(a.id, date, a.version, keyFor(`date:${date}`));
      pending.current = null;
      setA(res.data.appointment);
      setSheet(null);
    } catch (err) {
      refused(err);
    } finally {
      setBusy(null);
    }
  };

  const sendFind = async (unit: LcAppointmentUnit, donorId: string) => {
    if (!a || busy) return;
    setBusy("find");
    setError(null);
    try {
      await requestsV2Api.findAppointmentDonor(a.id, unit.id, donorId, keyFor(`find:${unit.id}:${donorId}`));
      pending.current = null;
      setSheet(null);
      load();
    } catch (err) {
      refused(err);
    } finally {
      setBusy(null);
    }
  };

  const openCard = (cardId: string) => {
    setHistory(null);
    router.push({ pathname: "/lifecycle/card/[cardId]", params: { cardId } });
  };

  if (loading)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvas }}>
        <AuthHeader title={t("lc2ApptTitle")} onBack={() => router.back()} />
        <RequestPageSkeleton />
      </View>
    );
  if (!a)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvas }}>
        <AuthHeader title={t("lc2ApptTitle")} onBack={() => router.back()} />
        <LifecycleMessage
          testID="lc-appt-failed"
          symbol="error"
          title={t(missing ? "lc2RequestGone" : "lc2ApptFailed")}
          action={missing ? undefined : { label: t("retryLabel"), onPress: () => { setLoading(true); load(); } }}
        />
      </View>
    );

  const group = `\u200E${a.bloodGroup}\u200E`;
  const finding = sheet && typeof sheet === "object" ? a.units.find((u) => u.id === sheet.find) : null;
  /** Open Units without a donor that can still get one. */
  const fillable = a.units.filter((u) => u.state === "open" && !u.cards.length && apptUnitOffer(a, u, now) === "find").map((u) => u.id);
  const small = (text: string) => <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{text}</AppText>;

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <AuthHeader title={[a.location?.city, group].filter(Boolean).join(" · ")} onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 14 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
      >
        {sent ? (
          <LifecycleSentBanner
            method="appointment"
            asked={Number(asked) || 1}
            name={a.units.find((u) => u.cards.length)?.cards[0].donor.name}
            skipped={Number(skipped) || 0}
            open={a.multiUnit ? a.units.filter((u) => u.state === "open" && !u.cards.length).length : 0}
            onClose={() => setSent(false)}
          />
        ) : null}
        {/* The date and the I.2 timeline */}
        <View testID="lc-appt-summary" style={{ backgroundColor: d.surface, borderRadius: 18, borderWidth: 1, borderColor: d.border, padding: 14, gap: 12 }}>
          <View style={{ gap: 2 }}>
            <AppText variant="caption" weight="bold" style={{ color: d.muted, textAlign: align }}>{t("lc2ApptTitle")}</AppText>
            <AppText testID="lc-appt-date" variant="h2" weight="bold" style={{ color: d.ink, textAlign: align }}>{shortDay(a.date, l)}</AppText>
            <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>
              {a.multiUnit ? tr("lc2ApptProgress", { k: a.counts.completed, n: a.unitsTotal }) : t("lc2OneUnit")}
            </AppText>
          </View>
          <AppointmentTimeline a={a} now={now} />
          {small(`${t("lc2ApptCutoffNeverMoves")} ${t("lc2TimesInPkt")}.`)}
          {a.allowed.changeDate ? (
            <>
              <LifecycleButton testID="lc-appt-change-date" label={t("lc2ApptChangeDate")} onPress={() => { setNewDate(null); setSheet("date"); }} />
              {small(t("lc2ApptChangeDateHint"))}
            </>
          ) : a.allowed.changeDateReason === "APPOINTMENT_ACCEPTED" && now < Date.parse(a.cutoff) ? (
            small(t("lc2ErrAppointmentAccepted"))
          ) : null}
        </View>

        {a.multiUnit && fillable.length > 1 ? <LifecycleButton testID="lc-appt-fill" kind="primary" label={tr("fillOpenUnits", { n: fillable.length })} onPress={() => setSheet("fill")} /> : null}

        {/* Units (I.3): one card per Unit at a time on a multi-unit request */}
        {a.units.map((u) => {
          const last = u.attempts[0];
          const offer = apptUnitOffer(a, u, now);
          return (
            <View key={u.id} testID={`lc-appt-unit-${u.number}`} style={{ borderWidth: 1.5, borderStyle: u.state === "open" && !u.cards.length ? "dashed" : "solid", borderColor: u.state === "open" && !u.cards.length ? "#94A3B8" : d.border, borderRadius: 16, backgroundColor: d.surface, overflow: "hidden" }}>
              <View style={{ flexDirection: row, alignItems: "center", justifyContent: "space-between", gap: 8, backgroundColor: d.segment, paddingHorizontal: 12, paddingVertical: 8 }}>
                <AppText variant="caption" weight="bold" style={{ color: d.text2, flexShrink: 1 }}>
                  {a.multiUnit ? `${tr("lc2UnitN", { n: u.number }).toUpperCase()}${u.cards.length ? "" : ` · ${tr(offer === "over" && u.state === "open" ? "lc2UnitNotFilled" : unitStateKey(u.state))}`}` : t("lc2DonorsForUnit")}
                </AppText>
                {u.attempts.length ? (
                  <Pressable
                    testID={`lc-appt-history-${u.number}`}
                    accessibilityRole="button"
                    hitSlop={12}
                    onPress={() => setHistory({ title: a.multiUnit ? tr("lc2UnitOfN", { n: u.number, total: a.unitsTotal }) : t("lc2ApptTitle"), attempts: u.attempts })}
                  >
                    <AppText variant="caption" weight="bold" style={{ color: d.teal, textDecorationLine: "underline" }}>{attemptsText(u.attempts.length, t)}</AppText>
                  </Pressable>
                ) : null}
              </View>
              <View style={{ padding: 12, gap: 12 }}>
                {u.cards.map((c, i) => (
                  <View key={c.id} style={i ? { borderTopWidth: 1, borderTopColor: d.divider, paddingTop: 12 } : undefined}>
                    <LifecycleLiveCard card={c} bare linked onCard={load} onReload={load} onHidden={load} />
                  </View>
                ))}
                {!u.cards.length && last ? (
                  <Pressable accessibilityRole="button" onPress={() => openCard(last.cardId)}>
                    <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>
                      {u.state === "filled" ? "" : `${t("lc2LastAttempt")} `}
                      <AppText variant="bodySmall" weight="bold" style={{ color: d.ink }}>{`${last.donorName || t("lc2Donor")} · ${tr(presentCard({ stage: last.stage, final: last.final } as LcCardState).nameKey)}`}</AppText>
                      {last.final?.at ? ` (${pktLabel(last.final.at, l)})` : ""}
                    </AppText>
                  </Pressable>
                ) : null}
                {offer === "find" || offer === "add" ? (
                  <LifecycleButton testID={`lc-appt-find-${u.number}`} kind={offer === "find" ? "primary" : "outline"} label={t(offer === "find" ? "lc2FindAnotherDonor" : "lc2AddAnotherDonor")} onPress={() => setSheet({ find: u.id })} />
                ) : offer === "too_late" ? (
                  small(t("lc2ApptFindTooLate"))
                ) : null}
              </View>
            </View>
          );
        })}
        {a.multiUnit ? small(t("lc2ApptUnitsRule")) : null}
        <BottomInset />
      </ScrollView>

      <BottomSheet visible={!!sheet} onClose={() => setSheet(null)} error={error} testID="lc-appt-sheet">
        {sheet === "date" ? (
          <>
            <SheetTitle>{t("lc2ApptChangeDate")}</SheetTitle>
            <LifecycleAppointmentCalendar value={newDate ?? a.date} onChange={setNewDate} />
            {small(t("lc2ApptChangeDateHint"))}
            <StickyFooter>
              <LifecycleButton
                testID="lc-appt-newdate-send"
                kind="primary"
                label={newDate && newDate !== a.date ? tr("lc2ApptChangeTo", { date: shortDay(newDate, l) }) : t("lc2ApptPickNewDate")}
                disabled={!newDate || newDate === a.date}
                busy={busy === "date"}
                onPress={() => { if (newDate) changeDate(newDate); }}
              />
            </StickyFooter>
          </>
        ) : null}
        {sheet === "fill" ? (
          <LifecycleFillUnits
            requestId={a.id}
            unitIds={fillable}
            send={(unitId, donorId, key) => requestsV2Api.findAppointmentDonor(a.id, unitId, donorId, key)}
            onSent={load}
            onClose={() => setSheet(null)}
          />
        ) : null}
        {finding ? (
          <LifecycleFindDonor
            title={a.multiUnit ? tr("lc2UnitNeedsTitle", { n: finding.number }) : t("lc2FindAnotherDonor")}
            requestId={a.id}
            unitsTotal={a.unitsTotal}
            busy={busy === "find"}
            onSend={(donorId) => sendFind(finding, donorId)}
          />
        ) : null}
      </BottomSheet>

      <LifecycleUnitHistory title={history?.title ?? ""} attempts={history?.attempts ?? null} onClose={() => setHistory(null)} onOpenCard={openCard} />
    </View>
  );
}
