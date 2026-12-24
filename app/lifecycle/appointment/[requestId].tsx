// Appointment Request (boards 20, 21; UI/UX I): the date and its timeline (I.2), the
// Units with their cards, Find Another Donor for an open Unit of a multi-unit
// request (not within 6h of the cutoff), and changing the date before any Accept
// (Q-APT-8). There is no campaign-level status. The server decides every state and
// which actions are allowed; each action is sent once with its own Idempotency-Key.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Modal, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AuthHeader } from "../../../src/components/AuthKit";
import ScreenLoader from "../../../src/components/ScreenLoader";
import AppText from "../../../src/components/AppText";
import AppButton from "../../../src/components/AppButton";
import { BloodTag } from "../../../src/components/DesignKit";
import LifecycleCardRow from "../../../src/components/LifecycleCardRow";
import LifecycleDonorPicker from "../../../src/components/LifecycleDonorPicker";
import { useDesign } from "../../../src/theme/redesign";
import { useLanguage } from "../../../src/context/LanguageContext";
import { useAlert } from "../../../src/context/AlertContext";
import type { TranslationKey } from "../../../src/i18n/translations";
import { apiError } from "../../../src/api/client";
import { lifecycleRefusal, newIdempotencyKey, requestsV2Api, type LcAppointment, type LcAppointmentUnit } from "../../../src/api/requests";
import { errorKey } from "../../../src/utils/lifecycleCardModel";
import { unitStateKey } from "../../../src/utils/lifecycleCampaignModel";
import { lang, pktLabel, pktStart, shortDay } from "../../../src/utils/lifecycleTime";
import LifecycleAppointmentCalendar from "../../../src/components/LifecycleAppointmentCalendar";
import { timeline } from "../../../src/utils/lifecycleAppointmentModel";

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60 * 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export default function AppointmentScreen() {
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  const router = useRouter();
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const l = lang(language);
  const tr = (k: string) => t(k as TranslationKey);
  const alert = useAlert();
  const now = useNow();
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";
  const [a, setA] = useState<LcAppointment | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  const [newDate, setNewDate] = useState<string | null>(null);
  const [findFor, setFindFor] = useState<LcAppointmentUnit | null>(null);
  const [historyOf, setHistoryOf] = useState<LcAppointmentUnit | null>(null);
  const pending = useRef<{ intent: string; key: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await requestsV2Api.getAppointment(String(requestId));
      setA(res.data.appointment);
      setFailed(false);
    } catch {
      setFailed(true);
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

  const keyFor = (intent: string) => {
    if (!pending.current || pending.current.intent !== intent) pending.current = { intent, key: newIdempotencyKey() };
    return pending.current.key;
  };
  const refused = (err: any) => {
    if (!err?.response?.status) {
      alert(t("errorTitle"), apiError(err).message); // offline: keep the key for the retry
      return;
    }
    pending.current = null;
    const fresh = err?.response?.data?.appointment;
    if (fresh) setA(fresh);
    else load();
    const code = lifecycleRefusal(err).code;
    alert(t("lc2ErrRequestChanged"), code && code !== "REQUEST_CHANGED" ? tr(errorKey(code)) : undefined);
  };

  const changeDate = async (date: string) => {
    if (!a) return;
    setBusy("date");
    try {
      const res = await requestsV2Api.changeAppointmentDate(a.id, date, a.version, keyFor(`date:${date}`));
      pending.current = null;
      setA(res.data.appointment);
      setDateOpen(false);
    } catch (err) {
      refused(err);
    } finally {
      setBusy(null);
    }
  };

  const sendFind = async (unit: LcAppointmentUnit, donorId: string) => {
    if (!a) return;
    setBusy("find");
    try {
      const res = await requestsV2Api.findAppointmentDonor(a.id, unit.id, donorId, keyFor(`find:${unit.id}:${donorId}`));
      pending.current = null;
      setFindFor(null);
      router.push({ pathname: "/lifecycle/card/[cardId]", params: { cardId: res.data.card.id } });
    } catch (err) {
      refused(err);
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <ScreenLoader />;
  const tl = a ? timeline({ chooseOpensAt: Date.parse(a.chooseOpensAt), cutoff: Date.parse(a.cutoff), dateEnd: Date.parse(a.dateEnd) }, Date.parse(a.createdAt ?? a.chooseOpensAt), now) : null;

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <AuthHeader title={t("lc2ApptTitle")} onBack={() => router.back()} />
      {!a || !tl ? (
        <AppText variant="body" style={{ color: d.muted, textAlign: "center", marginTop: 40 }}>{failed ? t("lc2ErrRequestChanged") : ""}</AppText>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 14 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        >
          {/* Summary and the I.2 timeline */}
          <View testID="lc-appt-summary" style={{ backgroundColor: d.surface, borderRadius: 16, borderWidth: 1, borderColor: d.border, padding: 14, gap: 10 }}>
            <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
              <BloodTag group={a.bloodGroup} />
              <View style={{ flex: 1 }}>
                <AppText variant="h3" weight="semibold" style={{ color: d.ink, textAlign: align }}>{shortDay(a.date, l)}</AppText>
                <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>
                  {t("lc2ApptProgress").replace("{k}", String(a.counts.completed)).replace("{n}", String(a.unitsTotal))}
                </AppText>
              </View>
            </View>
            <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2ApptCutoffNeverMoves")}</AppText>
            <View testID="lc-appt-timeline" style={{ flexDirection: row, height: 10, borderRadius: 5, overflow: "hidden" }}>
              <View style={{ flex: tl.waiting, backgroundColor: d.indigo, opacity: 0.35 }} />
              <View style={{ flex: tl.choose, backgroundColor: d.teal }} />
              <View style={{ flex: tl.date, backgroundColor: d.amber }} />
            </View>
            <View style={{ gap: 2 }}>
              <AppText variant="caption" style={{ color: d.text2, textAlign: align }}>{t("lc2ApptChooseOpens").replace("{when}", pktStart(a.chooseOpensAt, l))}</AppText>
              <AppText variant="caption" style={{ color: d.text2, textAlign: align }}>{t("lc2ApptCutoff").replace("{when}", pktStart(a.cutoff, l))}</AppText>
              <AppText variant="caption" style={{ color: d.text2, textAlign: align }}>{t("lc2ApptDateEnds").replace("{when}", pktLabel(a.dateEnd, l))}</AppText>
            </View>
            {a.allowed.changeDate ? (
              <AppButton testID="lc-appt-change-date" label={t("lc2ApptChangeDate")} variant="outline" height={40} onPress={() => { setNewDate(null); setDateOpen(true); }} />
            ) : a.allowed.changeDateReason === "APPOINTMENT_ACCEPTED" ? (
              <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2ErrAppointmentAccepted")}</AppText>
            ) : null}
          </View>

          {/* Units (I.3): one card per Unit on a multi-unit request */}
          {a.units.map((u) => (
            <View key={u.id} testID={`lc-appt-unit-${u.number}`} style={{ gap: 6 }}>
              {a.multiUnit ? (
                <View style={{ flexDirection: row, alignItems: "center", justifyContent: "space-between" }}>
                  <AppText variant="label" weight="semibold" style={{ color: u.state === "filled" ? d.green : u.state === "open" ? d.amber : d.text2 }}>
                    {`${t("lc2UnitN").replace("{n}", String(u.number))} · ${tr(unitStateKey(u.state))}`}
                  </AppText>
                  {u.attempts.length ? (
                    <Pressable testID={`lc-appt-history-${u.number}`} onPress={() => setHistoryOf(u)} hitSlop={8} style={{ minHeight: 32, justifyContent: "center" }}>
                      <AppText variant="caption" weight="semibold" style={{ color: d.teal }}>{t("lc2UnitHistory").replace("{n}", String(u.attempts.length))}</AppText>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
              {u.cards.map((c) => (
                <LifecycleCardRow key={c.id} card={c} onPress={() => router.push({ pathname: "/lifecycle/card/[cardId]", params: { cardId: c.id } })} />
              ))}
              {!u.cards.length && u.state === "open" ? (
                <View style={{ borderWidth: 1, borderStyle: "dashed", borderColor: d.border, borderRadius: 14, padding: 12, gap: 8, backgroundColor: d.surface }}>
                  <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{t("lc2UnitNeedsDonor")}</AppText>
                  {a.allowed.findAnother ? (
                    <AppButton testID={`lc-appt-find-${u.number}`} label={t("lc2FindAnotherDonor")} height={40} onPress={() => setFindFor(u)} />
                  ) : a.allowed.findAnotherReason ? (
                    <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{tr(errorKey(a.allowed.findAnotherReason))}</AppText>
                  ) : null}
                </View>
              ) : null}
            </View>
          ))}
        </ScrollView>
      )}

      {/* Change the date (Q-APT-8) */}
      <Modal visible={dateOpen} transparent animationType="slide" onRequestClose={() => setDateOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: d.scrim }} onPress={() => setDateOpen(false)} />
        <View style={{ backgroundColor: d.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: "90%" }}>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }}>
            <AppText variant="h3" weight="semibold" style={{ color: d.ink, textAlign: align }}>{t("lc2ApptChangeDate")}</AppText>
            {dateOpen ? <LifecycleAppointmentCalendar value={newDate ?? a?.date ?? null} onChange={setNewDate} /> : null}
            <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2ApptChangeDateHint")}</AppText>
            <AppButton
              testID="lc-appt-newdate-send"
              label={newDate && newDate !== a?.date ? t("lc2ApptChangeTo").replace("{date}", shortDay(newDate, l)) : t("lc2ApptPickNewDate")}
              disabled={!newDate || newDate === a?.date}
              isLoading={busy === "date"}
              onPress={() => {
                if (newDate) changeDate(newDate);
              }}
            />
          </ScrollView>
        </View>
      </Modal>

      {/* Unit history */}
      <Modal visible={!!historyOf} transparent animationType="slide" onRequestClose={() => setHistoryOf(null)}>
        <Pressable style={{ flex: 1, backgroundColor: d.scrim }} onPress={() => setHistoryOf(null)} />
        <View style={{ backgroundColor: d.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 8, maxHeight: "70%" }}>
          <AppText variant="h3" weight="semibold" style={{ color: d.ink, textAlign: align }}>{historyOf ? t("lc2UnitN").replace("{n}", String(historyOf.number)) : ""}</AppText>
          <ScrollView contentContainerStyle={{ gap: 8 }}>
            {historyOf?.attempts.map((x) => (
              <Pressable
                key={x.cardId}
                onPress={() => {
                  setHistoryOf(null);
                  router.push({ pathname: "/lifecycle/card/[cardId]", params: { cardId: x.cardId } });
                }}
                style={{ borderWidth: 1, borderColor: d.border, borderRadius: 12, padding: 10, minHeight: 44, justifyContent: "center" }}
              >
                <AppText variant="bodySmall" style={{ color: d.ink, textAlign: align }}>
                  {`${t("lc2Attempt").replace("{n}", String(x.number))} · ${
                    x.final
                      ? tr(`lc2Final${x.final.status.split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join("")}`)
                      : tr(`lc2Stage${(x.stage ?? "pending").split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join("")}`)
                  }`}
                </AppText>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>

      <FindSheet unit={findFor} requestId={a?.id ?? null} busy={busy === "find"} onClose={() => setFindFor(null)} onSend={sendFind} />
    </View>
  );
}

function FindSheet({ unit, requestId, busy, onClose, onSend }: { unit: LcAppointmentUnit | null; requestId: string | null; busy: boolean; onClose: () => void; onSend: (u: LcAppointmentUnit, donorId: string) => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const [picked, setPicked] = useState<string[]>([]);
  return (
    <Modal visible={!!unit} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: d.scrim }} onPress={onClose} />
      <View style={{ backgroundColor: d.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 12, maxHeight: "80%" }}>
        <AppText variant="h3" weight="semibold" style={{ color: d.ink, textAlign: isRTL ? "right" : "left" }}>
          {unit ? `${t("lc2FindAnotherDonor")} · ${t("lc2UnitN").replace("{n}", String(unit.number))}` : ""}
        </AppText>
        {unit && requestId ? (
          <>
            <ScrollView style={{ maxHeight: 360 }}>
              <LifecycleDonorPicker mode="single" count={5} requestId={requestId} onChange={setPicked} />
            </ScrollView>
            <AppButton testID="lc-appt-find-send" label={t("lc2Send")} disabled={!picked.length} isLoading={busy} onPress={() => { if (picked[0]) onSend(unit, picked[0]); }} />
          </>
        ) : null}
      </View>
    </Modal>
  );
}
