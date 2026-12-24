// Streak Parent Campaign (boards 17, 18, 19, 26; UI/UX H): summary with the segment
// bar and the Campaign Deadline (H.1), the Unit tree (H.2), open Units with Find
// Another Donor (H.3, H.4), the deadline decision (H.5), Adjust Units (H.6) and
// End Campaign. The server decides every state and which actions are allowed; each
// action is sent once with its own Idempotency-Key and the version the seeker saw.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Modal, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AuthHeader } from "../../../src/components/AuthKit";
import ScreenLoader from "../../../src/components/ScreenLoader";
import AppText from "../../../src/components/AppText";
import AppButton from "../../../src/components/AppButton";
import Icon from "../../../src/components/Icon";
import { BloodTag } from "../../../src/components/DesignKit";
import LifecycleCardRow from "../../../src/components/LifecycleCardRow";
import LifecycleDonorPicker from "../../../src/components/LifecycleDonorPicker";
import { useDesign } from "../../../src/theme/redesign";
import { useLanguage } from "../../../src/context/LanguageContext";
import { useAlert } from "../../../src/context/AlertContext";
import type { TranslationKey } from "../../../src/i18n/translations";
import { apiError } from "../../../src/api/client";
import { lifecycleRefusal, newIdempotencyKey, requestsV2Api, type LcCampaign, type LcCampaignUnit } from "../../../src/api/requests";
import { errorKey, formatLeft } from "../../../src/utils/lifecycleCardModel";
import { adjustBounds, campaignStatusKey, extendPreview, isFinalCampaign, segments, unitStateKey } from "../../../src/utils/lifecycleCampaignModel";
import { lang, pktLabel } from "../../../src/utils/lifecycleTime";

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60 * 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export default function CampaignScreen() {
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
  const [c, setC] = useState<LcCampaign | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [sheet, setSheet] = useState<null | "extend" | "adjust">(null);
  const [historyOf, setHistoryOf] = useState<LcCampaignUnit | null>(null);
  const [findFor, setFindFor] = useState<LcCampaignUnit | null>(null);
  const pending = useRef<{ intent: string; key: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await requestsV2Api.getCampaign(String(requestId));
      setC(res.data.campaign);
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
    const status = err?.response?.status;
    if (!status) {
      alert(t("errorTitle"), apiError(err).message); // offline: keep the key for the retry
      return;
    }
    pending.current = null;
    const camp = err?.response?.data?.campaign;
    if (camp) setC(camp);
    else load();
    const code = lifecycleRefusal(err).code;
    alert(t("lc2ErrRequestChanged"), code && code !== "REQUEST_CHANGED" ? tr(errorKey(code)) : undefined);
  };

  const act = async (action: string, body: Record<string, unknown> = {}) => {
    if (!c) return false;
    const intent = `${action}:${JSON.stringify(body)}`;
    setBusy(action);
    try {
      const res = await requestsV2Api.campaignAction(c.id, action, { version: c.version, ...body }, keyFor(intent));
      pending.current = null;
      setC(res.data.campaign);
      return true;
    } catch (err) {
      refused(err);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const confirmEnd = () =>
    alert(t("lc2EndCampaign"), t("lc2EndCampaignConfirm"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("lc2EndCampaign"), style: "destructive", onPress: () => act("end_campaign") },
    ]);

  const sendFind = async (unit: LcCampaignUnit, donorId: string) => {
    if (!c) return;
    setBusy("find");
    try {
      const res = await requestsV2Api.findAnotherDonor(c.id, unit.id, donorId, keyFor(`find:${unit.id}:${donorId}`));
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

  const final = c ? isFinalCampaign(c.status) : false;
  const done = c ? c.counts.completed : 0;
  const segTone = (tone: string) =>
    ({ completed: d.green, open: d.border, on_hold: d.amber, pending: d.indigo })[tone] ?? d.teal;

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <AuthHeader title={t("lc2CampaignTitle")} onBack={() => router.back()} />
      {!c ? (
        <AppText variant="body" style={{ color: d.muted, textAlign: "center", marginTop: 40 }}>{failed ? t("lc2ErrRequestChanged") : ""}</AppText>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 14 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        >
          {/* H.1 summary */}
          <View testID="lc-campaign-summary" style={{ backgroundColor: d.surface, borderRadius: 16, borderWidth: 1, borderColor: d.border, padding: 14, gap: 10 }}>
            <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
              <BloodTag group={c.bloodGroup} />
              <View style={{ flex: 1 }}>
                <AppText testID="lc-campaign-status" variant="label" weight="semibold" style={{ color: final ? d.muted : d.teal, textAlign: align }}>{tr(campaignStatusKey(c.status))}</AppText>
                <AppText variant="h3" weight="semibold" style={{ color: d.ink, textAlign: align }}>
                  {t("lc2CampaignProgress").replace("{k}", String(done)).replace("{n}", String(c.unitsTotal))}
                </AppText>
              </View>
            </View>
            <View style={{ flexDirection: row, gap: 4 }}>
              {segments(c.units).map((s, i) => (
                <View key={i} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: s.dashed ? "transparent" : segTone(s.tone), borderWidth: s.dashed ? 1 : 0, borderStyle: "dashed", borderColor: d.muted }} />
              ))}
            </View>
            <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>
              {t("lc2CampaignCounts").replace("{c}", String(c.counts.completed)).replace("{p}", String(c.counts.in_progress)).replace("{o}", String(c.counts.open))}
            </AppText>
            {!final && c.status !== "awaiting_decision" ? (
              <AppText testID="lc-campaign-deadline" variant="bodySmall" style={{ color: d.ink, textAlign: align }}>
                {c.unlimited
                  ? t("lc2CampaignUnlimitedLine").replace("{when}", c.checkIn?.nextAt ? pktLabel(c.checkIn.nextAt, l) : "-")
                  : c.cd
                    ? t("lc2CampaignDeadlineLine").replace("{when}", pktLabel(c.cd, l)).replace("{left}", formatLeft(Date.parse(c.cd) - now, l))
                    : ""}
              </AppText>
            ) : null}
            {!final && c.status !== "awaiting_decision" ? (
              <View style={{ flexDirection: row, gap: 8, flexWrap: "wrap" }}>
                {c.allowed.extend || c.allowed.makeUnlimited ? (
                  <AppButton testID="lc-campaign-extend" label={t("lc2Extend")} variant="outline" height={40} onPress={() => setSheet("extend")} />
                ) : null}
                {c.allowed.adjust ? <AppButton testID="lc-campaign-adjust" label={t("lc2AdjustUnits")} variant="outline" height={40} onPress={() => setSheet("adjust")} /> : null}
                {c.allowed.end ? <AppButton testID="lc-campaign-end" label={t("lc2EndCampaign")} variant="outline" height={40} isLoading={busy === "end_campaign"} onPress={confirmEnd} /> : null}
              </View>
            ) : null}
          </View>

          {/* H.5.3 deadline reached: the seeker decides within 12 hours */}
          {c.status === "awaiting_decision" ? (
            <View testID="lc-campaign-decision" style={{ backgroundColor: d.warnBg, borderColor: d.warnBorder, borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 }}>
              <AppText variant="body" weight="semibold" style={{ color: d.warnText, textAlign: align }}>{t("lc2DecisionTitle")}</AppText>
              <AppText variant="bodySmall" style={{ color: d.warnText, textAlign: align }}>
                {t("lc2DecisionBody").replace("{left}", c.decisionDueAt ? formatLeft(Date.parse(c.decisionDueAt) - now, l) : "-")}
              </AppText>
              <View style={{ flexDirection: row, gap: 8, flexWrap: "wrap" }}>
                {[1, 2, 3].map((n) => (
                  <AppButton key={n} testID={`lc-decision-extend-${n}`} label={t("lc2ExtendDays").replace("{n}", String(n))} height={40} isLoading={busy === "extend"} onPress={() => act("extend", { days: n })} />
                ))}
                <AppButton testID="lc-decision-unlimited" label={t("lc2MakeUnlimited")} variant="outline" height={40} onPress={() => act("make_unlimited")} />
                <AppButton testID="lc-decision-adjust" label={t("lc2AdjustUnits")} variant="outline" height={40} onPress={() => setSheet("adjust")} />
                <AppButton testID="lc-decision-end" label={t("lc2EndCampaign")} variant="outline" height={40} onPress={confirmEnd} />
              </View>
            </View>
          ) : null}

          {/* Unlimited check-in (every 72 hours; a second prompt after 24) */}
          {c.allowed.checkIn ? (
            <View testID="lc-campaign-checkin" style={{ backgroundColor: d.infoBg, borderColor: d.infoBorder, borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 }}>
              <AppText variant="body" weight="semibold" style={{ color: d.infoText, textAlign: align }}>{t(c.checkIn && c.checkIn.prompts >= 2 ? "lc2CampaignCheckinSecond" : "lc2CampaignCheckin")}</AppText>
              <View style={{ flexDirection: row, gap: 8 }}>
                <AppButton testID="lc-checkin-yes" label={t("lc2StillNeeded")} height={40} isLoading={busy === "checkin_still_needed"} onPress={() => act("checkin_still_needed")} />
                <AppButton testID="lc-checkin-no" label={t("lc2NoLongerNeeded")} variant="outline" height={40} onPress={() => act("checkin_no_longer_needed")} />
              </View>
            </View>
          ) : null}

          {/* H.2 Unit tree */}
          {c.units.map((u) => (
            <View key={u.id} testID={`lc-unit-${u.number}`} style={{ gap: 6 }}>
              <View style={{ flexDirection: row, alignItems: "center", justifyContent: "space-between" }}>
                <AppText variant="label" weight="semibold" style={{ color: u.state === "filled" ? d.green : u.state === "open" ? d.amber : d.text2 }}>
                  {`${t("lc2UnitN").replace("{n}", String(u.number))} · ${tr(unitStateKey(u.state))}`}
                </AppText>
                {u.attempts.length ? (
                  <Pressable testID={`lc-unit-history-${u.number}`} onPress={() => setHistoryOf(u)} hitSlop={8} style={{ minHeight: 32, justifyContent: "center" }}>
                    <AppText variant="caption" weight="semibold" style={{ color: d.teal }}>{t("lc2UnitHistory").replace("{n}", String(u.attempts.length))}</AppText>
                  </Pressable>
                ) : null}
              </View>
              {u.current ? (
                <LifecycleCardRow card={u.current} onPress={() => router.push({ pathname: "/lifecycle/card/[cardId]", params: { cardId: u.current!.id } })} />
              ) : u.state === "open" && !final ? (
                <View style={{ borderWidth: 1, borderStyle: "dashed", borderColor: d.border, borderRadius: 14, padding: 12, gap: 8, backgroundColor: d.surface }}>
                  <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>
                    {u.offerUntil && Date.parse(u.offerUntil) > now
                      ? t("lc2UnitOfferLine").replace("{left}", formatLeft(Date.parse(u.offerUntil) - now, l))
                      : t("lc2UnitNeedsDonor")}
                  </AppText>
                  {c.allowed.findAnother ? (
                    <AppButton testID={`lc-unit-find-${u.number}`} label={t("lc2FindAnotherDonor")} height={40} onPress={() => setFindFor(u)} />
                  ) : c.allowed.findAnotherReason ? (
                    <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{tr(errorKey(c.allowed.findAnotherReason))}</AppText>
                  ) : null}
                </View>
              ) : null}
            </View>
          ))}
        </ScrollView>
      )}

      {c ? <ExtendSheet visible={sheet === "extend"} c={c} now={now} busy={busy} onClose={() => setSheet(null)} onExtend={async (n) => (await act("extend", { days: n })) && setSheet(null)} onUnlimited={async () => (await act("make_unlimited")) && setSheet(null)} /> : null}
      {c ? (
        <AdjustSheet
          visible={sheet === "adjust"}
          c={c}
          busy={busy === "adjust_units"}
          onClose={() => setSheet(null)}
          onSend={async (body) => (await act("adjust_units", body)) && setSheet(null)}
        />
      ) : null}

      {/* H.4 unit history */}
      <Modal visible={!!historyOf} transparent animationType="slide" onRequestClose={() => setHistoryOf(null)}>
        <Pressable style={{ flex: 1, backgroundColor: d.scrim }} onPress={() => setHistoryOf(null)} />
        <View style={{ backgroundColor: d.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 10, maxHeight: "70%" }}>
          <AppText variant="h3" weight="semibold" style={{ color: d.ink, textAlign: align }}>{historyOf ? t("lc2UnitN").replace("{n}", String(historyOf.number)) : ""}</AppText>
          <ScrollView contentContainerStyle={{ gap: 8 }}>
            {historyOf?.attempts.map((a) => (
              <Pressable
                key={a.cardId}
                testID={`lc-attempt-${a.number}`}
                onPress={() => {
                  setHistoryOf(null);
                  router.push({ pathname: "/lifecycle/card/[cardId]", params: { cardId: a.cardId } });
                }}
                style={{ flexDirection: row, alignItems: "center", gap: 8, borderWidth: 1, borderColor: d.border, borderRadius: 12, padding: 10, minHeight: 44 }}
              >
                <AppText variant="bodySmall" weight="semibold" style={{ color: d.ink }}>{t("lc2Attempt").replace("{n}", String(a.number))}</AppText>
                <AppText variant="bodySmall" style={{ color: d.muted, flex: 1, textAlign: align }}>
                  {a.final ? tr(`lc2Final${a.final.status.split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join("")}`) : tr(`lc2Stage${(a.stage ?? "pending").split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join("")}`)}
                </AppText>
                <Icon name={isRTL ? "chevron-back" : "chevron-forward"} size={16} color={d.muted} />
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>

      {/* H.4 Find Another Donor for an open Unit: one suggested donor */}
      <FindSheet unit={findFor} c={c} busy={busy === "find"} onClose={() => setFindFor(null)} onSend={sendFind} />
    </View>
  );
}

function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: d.scrim }} onPress={onClose} />
      <View style={{ backgroundColor: d.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 12, maxHeight: "80%" }}>
        <AppText variant="h3" weight="semibold" style={{ color: d.ink, textAlign: isRTL ? "right" : "left" }}>{title}</AppText>
        {children}
      </View>
    </Modal>
  );
}

// H.5.1 early extension: +1/+2/+3 days from the later of the deadline and now, or Unlimited
function ExtendSheet({ visible, c, now, busy, onClose, onExtend, onUnlimited }: { visible: boolean; c: LcCampaign; now: number; busy: string | null; onClose: () => void; onExtend: (n: number) => void; onUnlimited: () => void }) {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const [days, setDays] = useState(1);
  const p = extendPreview(c.cd, now, days);
  return (
    <Sheet visible={visible} onClose={onClose} title={t("lc2Extend")}>
      {c.allowed.extend ? (
        <>
          <View style={{ flexDirection: isRTL ? "row-reverse" : "row", gap: 8 }}>
            {[1, 2, 3].map((n) => (
              <Pressable
                key={n}
                testID={`lc-extend-${n}`}
                accessibilityRole="radio"
                accessibilityState={{ selected: n === days }}
                onPress={() => setDays(n)}
                style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: n === days ? d.teal : d.border, backgroundColor: n === days ? d.tealTint : d.surface }}
              >
                <AppText variant="label" weight="semibold" style={{ color: n === days ? d.teal : d.ink }}>{t("lc2ExtendDays").replace("{n}", String(n))}</AppText>
              </Pressable>
            ))}
          </View>
          <AppText testID="lc-extend-preview" variant="bodySmall" style={{ color: d.text2, textAlign: isRTL ? "right" : "left" }}>
            {t("lc2ExtendPreview").replace("{when}", pktLabel(new Date(p.atMs).toISOString(), lang(language)))}
          </AppText>
          <AppButton testID="lc-extend-send" label={t("lc2Extend")} isLoading={busy === "extend"} onPress={() => onExtend(days)} />
        </>
      ) : null}
      {c.allowed.makeUnlimited ? (
        <>
          <AppText variant="caption" style={{ color: d.muted, textAlign: isRTL ? "right" : "left" }}>{t("lc2MakeUnlimitedHint")}</AppText>
          <AppButton testID="lc-extend-unlimited" label={t("lc2MakeUnlimited")} variant="outline" isLoading={busy === "make_unlimited"} onPress={onUnlimited} />
        </>
      ) : null}
    </Sheet>
  );
}

// H.6 Adjust Units: add open Units, or remove open / Pending / Accepted Units
function AdjustSheet({ visible, c, busy, onClose, onSend }: { visible: boolean; c: LcCampaign; busy: boolean; onClose: () => void; onSend: (body: Record<string, unknown>) => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const [add, setAdd] = useState(0);
  const [remove, setRemove] = useState<string[]>([]);
  useEffect(() => {
    if (visible) {
      setAdd(0);
      setRemove([]);
    }
  }, [visible]);
  const total = c.unitsTotal + add - remove.length;
  const b = adjustBounds(total, c.allowed);
  return (
    <Sheet visible={visible} onClose={onClose} title={t("lc2AdjustUnits")}>
      <AppText testID="lc-adjust-total" variant="body" weight="semibold" style={{ color: d.ink, textAlign: align }}>
        {t("lc2AdjustTotal").replace("{n}", String(total))}
      </AppText>
      <View style={{ flexDirection: row, gap: 8, alignItems: "center" }}>
        <AppButton testID="lc-adjust-add" label={t("lc2AddUnit")} variant="outline" height={40} disabled={!!remove.length || !b.canAdd} onPress={() => setAdd((n) => n + 1)} />
        {add ? <AppButton label={t("cancel")} variant="outline" height={40} onPress={() => setAdd(0)} /> : null}
      </View>
      {!c.allowed.increase && c.allowed.increaseReason ? (
        <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{tr(errorKey(c.allowed.increaseReason))}</AppText>
      ) : null}
      {c.allowed.decrease ? (
        <ScrollView contentContainerStyle={{ gap: 6 }} style={{ maxHeight: 260 }}>
          <AppText variant="label" style={{ color: d.text2, textAlign: align }}>{t("lc2RemoveUnits")}</AppText>
          {c.units.filter((u) => u.removable).map((u) => {
            const on = remove.includes(u.id);
            const blocked = !on && (!!add || !adjustBounds(total, c.allowed).canRemove);
            return (
              <Pressable
                key={u.id}
                testID={`lc-adjust-remove-${u.number}`}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on, disabled: blocked }}
                disabled={blocked}
                onPress={() => setRemove((xs) => (on ? xs.filter((x) => x !== u.id) : [...xs, u.id]))}
                style={{ flexDirection: row, alignItems: "center", gap: 8, minHeight: 44, borderWidth: 1, borderColor: on ? d.teal : d.border, borderRadius: 12, paddingHorizontal: 10, opacity: blocked ? 0.5 : 1 }}
              >
                <Icon name={on ? "checkbox" : "square-outline"} size={20} color={on ? d.teal : d.muted} />
                <AppText variant="bodySmall" style={{ color: d.ink }}>{`${t("lc2UnitN").replace("{n}", String(u.number))} · ${tr(unitStateKey(u.state))}`}</AppText>
              </Pressable>
            );
          })}
          {remove.length ? <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2RemoveUnitsHint")}</AppText> : null}
        </ScrollView>
      ) : null}
      <AppButton
        testID="lc-adjust-send"
        label={t("lc2AdjustSave")}
        disabled={!add && !remove.length}
        isLoading={busy}
        onPress={() => onSend(add ? { add } : { remove })}
      />
    </Sheet>
  );
}

function FindSheet({ unit, c, busy, onClose, onSend }: { unit: LcCampaignUnit | null; c: LcCampaign | null; busy: boolean; onClose: () => void; onSend: (u: LcCampaignUnit, donorId: string) => void }) {
  const { t } = useLanguage();
  const [picked, setPicked] = useState<string[]>([]);
  return (
    <Sheet visible={!!unit} onClose={onClose} title={unit ? `${t("lc2FindAnotherDonor")} · ${t("lc2UnitN").replace("{n}", String(unit.number))}` : ""}>
      {unit && c ? (
        <>
          <ScrollView style={{ maxHeight: 360 }}>
            <LifecycleDonorPicker mode="single" count={5} requestId={c.id} onChange={setPicked} />
          </ScrollView>
          <AppButton testID="lc-find-send" label={t("lc2Send")} disabled={!picked.length} isLoading={busy} onPress={() => { if (picked[0]) onSend(unit, picked[0]); }} />
        </>
      ) : null}
    </Sheet>
  );
}
