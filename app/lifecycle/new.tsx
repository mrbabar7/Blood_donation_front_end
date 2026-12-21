// New request: method and details (board 07). Opened from a donor's profile only
// while the server says the new engine is on (fetchRequestEngine). Simple asks one
// donor; Streak opens a campaign of 2-20 Units with the profile donor first and
// suggested donors for the rest (C2 p.20). Appointment sets a date with one or more
// Units (board 20, UI/UX I.1).
import React, { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AuthHeader } from "../../src/components/AuthKit";
import AppText from "../../src/components/AppText";
import AppButton from "../../src/components/AppButton";
import { BloodTag } from "../../src/components/DesignKit";
import { useDesign } from "../../src/theme/redesign";
import { useLanguage } from "../../src/context/LanguageContext";
import { useAlert } from "../../src/context/AlertContext";
import type { TranslationKey } from "../../src/i18n/translations";
import { addressApi, type Address } from "../../src/api/address";
import { apiError } from "../../src/api/client";
import { lifecycleRefusal, newIdempotencyKey, requestsV2Api } from "../../src/api/requests";
import { errorKey, VALIDITY_CHOICES } from "../../src/utils/lifecycleCardModel";
import { clearAddTarget } from "../../src/utils/lifecycleAddTarget";
import { clearStartMethod } from "../../src/utils/lifecycleStartMethod";
import { campaignDateChoices, MAX_UNITS, MIN_UNITS, shortDay } from "../../src/utils/lifecycleCampaignModel";
import LifecycleDonorPicker from "../../src/components/LifecycleDonorPicker";
import { appointmentDays, firstOpenDay, keyTimes } from "../../src/utils/lifecycleAppointmentModel";
import { pktLabel } from "../../src/utils/lifecycleCampaignModel";

export default function NewLifecycleRequest() {
  const params = useLocalSearchParams<{ donorId: string; donorName?: string; bloodGroup: string; requestId?: string; method?: string }>();
  const router = useRouter();
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const alert = useAlert();
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";

  const [method, setMethod] = useState<"simple" | "streak" | "appointment">(
    params.method === "streak" ? "streak" : params.method === "appointment" ? "appointment" : "simple",
  );
  // Appointment: the date (PKT) and the Units (1 or more)
  const [apptDays] = useState(() => appointmentDays(Date.now(), 28));
  const [apptDate, setApptDate] = useState<string | null>(() => firstOpenDay(Date.now()));
  const [tooSoonDay, setTooSoonDay] = useState<string | null>(null);
  const [apptUnits, setApptUnits] = useState(1);
  const [validity, setValidity] = useState(VALIDITY_CHOICES[0]);
  // Streak: number of Units, Campaign Deadline date (null = 24 hours) and the other donors
  const [units, setUnits] = useState(MIN_UNITS);
  const [date, setDate] = useState<string | null>(null);
  const [dates] = useState(() => campaignDateChoices(Date.now(), 14));
  const [others, setOthers] = useState<string[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressId, setAddressId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [sending, setSending] = useState(false);
  const key = useRef<string | null>(null);
  // Add / Find Another Donor: the card joins the seeker's existing request (same Unit).
  const [addTo, setAddTo] = useState<string | null>(params.requestId ? String(params.requestId) : null);

  useEffect(() => {
    addressApi
      .list()
      .then((res) => {
        const list = res.data.data ?? [];
        setAddresses(list);
        // Each request has its own location, defaulting to the primary address (Q-DISC-3)
        setAddressId((list.find((a) => a.isPrimary) ?? list[0])?._id ?? null);
      })
      .catch(() => setAddresses([]));
  }, []);

  const validityLabel = (c: (typeof VALIDITY_CHOICES)[number]) =>
    c.unlimited ? t("lc2ValidityUnlimited") : c.hours === 24 ? t("lc2Validity24h") : t("lc2ValidityDays").replace("{n}", String((c.hours ?? 0) / 24));

  const submitAdd = async (requestId: string) => {
    if (!key.current) key.current = newIdempotencyKey();
    setSending(true);
    try {
      const res = await requestsV2Api.addDonor(requestId, String(params.donorId), key.current);
      key.current = null;
      clearAddTarget();
      router.replace({ pathname: "/lifecycle/card/[cardId]", params: { cardId: res.data.card.id } });
    } catch (err: any) {
      if (!err?.response?.status) {
        alert(t("errorTitle"), apiError(err).message);
        return;
      }
      key.current = null;
      alert(t("errorTitle"), tr(errorKey(lifecycleRefusal(err).code)));
    } finally {
      setSending(false);
    }
  };

  const submitStreak = async () => {
    if (!key.current) key.current = newIdempotencyKey();
    setSending(true);
    try {
      const res = await requestsV2Api.createStreak(
        {
          method: "streak",
          bloodGroup: String(params.bloodGroup),
          units,
          date,
          donorIds: [String(params.donorId), ...others].slice(0, units),
          notes: notes.trim(),
          addressId: addressId ?? undefined,
        },
        key.current,
      );
      key.current = null;
      clearStartMethod();
      const requestId = res.data.request.id;
      router.replace({ pathname: "/lifecycle/campaign/[requestId]", params: { requestId } });
      // Some chosen donors could not be asked (e.g. they just took another request)
      if (res.data.skipped?.length) alert(t("lc2StreakSkippedTitle"), t("lc2StreakSkippedBody").replace("{n}", String(res.data.skipped.length)));
    } catch (err: any) {
      if (!err?.response?.status) {
        alert(t("errorTitle"), apiError(err).message);
        return;
      }
      key.current = null;
      alert(t("errorTitle"), tr(errorKey(lifecycleRefusal(err).code)));
    } finally {
      setSending(false);
    }
  };

  const submitAppointment = async () => {
    if (!apptDate) return;
    if (!key.current) key.current = newIdempotencyKey();
    setSending(true);
    try {
      const res = await requestsV2Api.createAppointment(
        {
          method: "appointment",
          bloodGroup: String(params.bloodGroup),
          date: apptDate,
          units: apptUnits,
          donorIds: [String(params.donorId), ...others].slice(0, apptUnits),
          notes: notes.trim(),
          addressId: addressId ?? undefined,
        },
        key.current,
      );
      key.current = null;
      clearStartMethod();
      if (apptUnits > 1) router.replace({ pathname: "/lifecycle/appointment/[requestId]", params: { requestId: res.data.request.id } } as any);
      else router.replace({ pathname: "/lifecycle/card/[cardId]", params: { cardId: res.data.card.id } });
      if (res.data.skipped?.length) alert(t("lc2StreakSkippedTitle"), t("lc2ApptSkippedBody").replace("{n}", String(res.data.skipped.length)));
    } catch (err: any) {
      if (!err?.response?.status) {
        alert(t("errorTitle"), apiError(err).message);
        return;
      }
      key.current = null;
      alert(t("errorTitle"), tr(errorKey(lifecycleRefusal(err).code)));
    } finally {
      setSending(false);
    }
  };

  const submit = async () => {
    if (addTo) return submitAdd(addTo);
    if (!addressId) {
      alert(t("lc2ErrAddressRequired"));
      return;
    }
    if (method === "streak") return submitStreak();
    if (method === "appointment") return submitAppointment();
    if (!key.current) key.current = newIdempotencyKey();
    setSending(true);
    try {
      const res = await requestsV2Api.createRequest(
        {
          method: "simple",
          donorId: String(params.donorId),
          bloodGroup: String(params.bloodGroup),
          validity: { hours: validity.hours, unlimited: validity.unlimited },
          notes: notes.trim(),
          addressId,
        },
        key.current,
      );
      key.current = null;
      clearStartMethod();
      router.replace({ pathname: "/lifecycle/card/[cardId]", params: { cardId: res.data.card.id } });
    } catch (err: any) {
      if (!err?.response?.status) {
        alert(t("errorTitle"), apiError(err).message); // offline: the same key is reused on retry
        return;
      }
      key.current = null;
      alert(t("errorTitle"), tr(errorKey(lifecycleRefusal(err).code)));
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <AuthHeader title={t("lc2NewTitle")} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 18 }} keyboardShouldPersistTaps="handled">
        {addTo ? (
          <View style={{ backgroundColor: d.infoBg, borderColor: d.infoBorder, borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 }}>
            <AppText variant="body" weight="semibold" style={{ color: d.infoText, textAlign: align }}>{t("lc2AddingToRequest")}</AppText>
            <AppButton
              testID="lc-add-instead-new"
              label={t("lc2SendAsNew")}
              variant="outline"
              height={44}
              onPress={() => {
                clearAddTarget();
                setAddTo(null);
              }}
            />
          </View>
        ) : null}

        {!addTo ? (
        <Section title={t("lc2NewMethod")}>
          <Choice testID="lc-method-simple" label={t("lc2MethodSimple")} desc={t("lc2MethodSimpleDesc")} selected={method === "simple"} onPress={() => setMethod("simple")} />
          <Choice testID="lc-method-streak" label={t("lc2MethodStreak")} desc={t("lc2MethodStreakDesc")} selected={method === "streak"} onPress={() => setMethod("streak")} />
          <Choice testID="lc-method-appointment" label={t("lc2MethodAppointment")} desc={t("lc2MethodAppointmentDesc")} selected={method === "appointment"} onPress={() => setMethod("appointment")} />
        </Section>
        ) : null}

        <Section title={t("lc2Donor")}>
          <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
            <BloodTag group={String(params.bloodGroup)} />
            <AppText variant="body" weight="semibold" style={{ color: d.ink }}>{params.donorName ?? ""}</AppText>
          </View>
        </Section>

        {!addTo && method === "streak" ? (
          <>
            <Section title={t("lc2Units")}>
              <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
                <Stepper testID="lc-units-minus" icon="-" disabled={units <= MIN_UNITS} onPress={() => setUnits((n) => Math.max(MIN_UNITS, n - 1))} />
                <AppText testID="lc-units" variant="h3" weight="semibold" style={{ color: d.ink, minWidth: 32, textAlign: "center" }}>{String(units)}</AppText>
                <Stepper testID="lc-units-plus" icon="+" disabled={units >= MAX_UNITS} onPress={() => setUnits((n) => Math.min(MAX_UNITS, n + 1))} />
              </View>
              <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2UnitsHint")}</AppText>
            </Section>
            <Section title={t("lc2CampaignDate")}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, flexDirection: row }}>
                {[null, ...dates].map((k) => {
                  const on = k === date;
                  return (
                    <Pressable
                      key={k ?? "none"}
                      testID={`lc-date-${k ?? "none"}`}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      onPress={() => setDate(k)}
                      style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: on ? d.teal : d.border, backgroundColor: on ? d.tealTint : d.surface }}
                    >
                      <AppText variant="label" weight={on ? "semibold" : "regular"} style={{ color: on ? d.teal : d.ink }}>{k ? shortDay(k) : t("lc2CampaignNoDate")}</AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2CampaignDateHint")}</AppText>
            </Section>
            <Section title={t("lc2OtherDonors").replace("{n}", String(units - 1))}>
              <LifecycleDonorPicker
                mode="multi"
                count={units - 1}
                bloodGroup={String(params.bloodGroup)}
                city={addresses.find((a) => a._id === addressId)?.city}
                exclude={[String(params.donorId)]}
                onChange={setOthers}
              />
              <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2OtherDonorsHint")}</AppText>
            </Section>
          </>
        ) : null}

        {!addTo && method === "appointment" ? (
          <>
            <Section title={t("lc2ApptDate")}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, flexDirection: row }}>
                {apptDays.map((day) => {
                  const on = day.key === apptDate;
                  return (
                    <Pressable
                      key={day.key}
                      testID={`lc-appt-day-${day.key}`}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on, disabled: day.past }}
                      disabled={day.past}
                      onPress={() => {
                        if (day.tooSoon) {
                          setTooSoonDay(day.key);
                          return;
                        }
                        setTooSoonDay(null);
                        setApptDate(day.key);
                      }}
                      style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: on ? d.teal : d.border, backgroundColor: on ? d.tealTint : day.past || day.tooSoon ? d.segment : d.surface, opacity: day.past ? 0.45 : 1 }}
                    >
                      <AppText variant="label" weight={on ? "semibold" : "regular"} style={{ color: on ? d.teal : d.ink, textDecorationLine: day.past ? "line-through" : "none" }}>{shortDay(day.key)}</AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>
              {tooSoonDay ? (
                <View testID="lc-appt-too-soon" style={{ backgroundColor: d.warnBg, borderColor: d.warnBorder, borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 }}>
                  <AppText variant="bodySmall" style={{ color: d.warnText, textAlign: align }}>{t("lc2ApptTooSoon").replace("{date}", shortDay(tooSoonDay))}</AppText>
                  <AppButton testID="lc-appt-use-simple" label={t("lc2ApptUseSimple")} variant="outline" height={40} onPress={() => { setTooSoonDay(null); setMethod("simple"); }} />
                </View>
              ) : null}
              <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2ApptNoSlot")}</AppText>
            </Section>
            <Section title={t("lc2Units")}>
              <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
                <Stepper testID="lc-appt-units-minus" icon="-" disabled={apptUnits <= 1} onPress={() => setApptUnits((n) => Math.max(1, n - 1))} />
                <AppText testID="lc-appt-units" variant="h3" weight="semibold" style={{ color: d.ink, minWidth: 32, textAlign: "center" }}>{String(apptUnits)}</AppText>
                {/* One or more Units: the approved specification sets no maximum */}
                <Stepper testID="lc-appt-units-plus" icon="+" disabled={false} onPress={() => setApptUnits((n) => n + 1)} />
              </View>
              <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2ApptUnitsHint")}</AppText>
            </Section>
            {apptDate ? (
              <View testID="lc-appt-key-times" style={{ backgroundColor: d.infoBg, borderColor: d.infoBorder, borderWidth: 1, borderRadius: 14, padding: 12, gap: 6 }}>
                <AppText variant="label" weight="semibold" style={{ color: d.infoText, textAlign: align }}>{t("lc2ApptKeyTimes")}</AppText>
                <AppText variant="bodySmall" style={{ color: d.infoText, textAlign: align }}>{t("lc2ApptFromSending")}</AppText>
                {keyTimes(apptDate).map((k) => (
                  <AppText key={k.key} variant="bodySmall" style={{ color: d.infoText, textAlign: align }}>
                    {tr(k.key).replace("{when}", pktLabel(new Date(k.at).toISOString()))}
                  </AppText>
                ))}
                <AppText variant="caption" style={{ color: d.infoText, textAlign: align }}>{t("lc2ApptChangeDateHint")}</AppText>
              </View>
            ) : null}
            {apptUnits > 1 ? (
              <Section title={t("lc2OtherDonors").replace("{n}", String(apptUnits - 1))}>
                <LifecycleDonorPicker
                  mode="multi"
                  count={apptUnits - 1}
                  bloodGroup={String(params.bloodGroup)}
                  city={addresses.find((a) => a._id === addressId)?.city}
                  exclude={[String(params.donorId)]}
                  onChange={setOthers}
                />
                <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2OtherDonorsHint")}</AppText>
              </Section>
            ) : null}
          </>
        ) : null}

        {!addTo ? (
        <>
        {method === "simple" ? (
        <Section title={t("lc2Validity")}>
          <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
            {VALIDITY_CHOICES.map((c) => {
              const on = c.key === validity.key;
              return (
                <Pressable
                  key={c.key}
                  testID={`lc-validity-${c.key}`}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => setValidity(c)}
                  style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: on ? d.teal : d.border, backgroundColor: on ? d.tealTint : d.surface }}
                >
                  <AppText variant="label" weight={on ? "semibold" : "regular"} style={{ color: on ? d.teal : d.ink }}>{validityLabel(c)}</AppText>
                </Pressable>
              );
            })}
          </View>
          {validity.unlimited ? <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2ValidityUnlimitedHint")}</AppText> : null}
        </Section>
        ) : null}

        <Section title={t("lc2Location")}>
          {addresses.map((a) => (
            <Choice
              key={a._id}
              testID={`lc-address-${a._id}`}
              label={`${a.city}, ${a.province}`}
              desc={a.addressLine}
              selected={a._id === addressId}
              onPress={() => setAddressId(a._id)}
            />
          ))}
          {!addresses.length ? (
            <AppButton label={t("lc2ErrAddressRequired")} variant="outline" height={46} onPress={() => router.push("/manage-addresses")} />
          ) : null}
          <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2LocationHint")}</AppText>
        </Section>

        <Section title={t("lc2Notes")}>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            maxLength={1000}
            multiline
            placeholder={t("lc2NotesPlaceholder")}
            placeholderTextColor={d.muted}
            style={{ minHeight: 80, borderWidth: 1, borderColor: d.border, borderRadius: 14, padding: 12, color: d.ink, backgroundColor: d.surface, textAlign: align, textAlignVertical: "top" }}
          />
        </Section>

        </>
        ) : null}

        <View style={{ backgroundColor: d.infoBg, borderColor: d.infoBorder, borderWidth: 1, borderRadius: 14, padding: 12, gap: 6 }}>
          <AppText variant="label" weight="semibold" style={{ color: d.infoText, textAlign: align }}>{t("lc2WhatNext")}</AppText>
          {["lc2WhatNext1", "lc2WhatNext2", "lc2WhatNext3"].map((k, i) => (
            <AppText key={k} variant="bodySmall" style={{ color: d.infoText, textAlign: align }}>{`${i + 1}. ${tr(k)}`}</AppText>
          ))}
        </View>

        <AppButton testID="lc-send" label={t("lc2Send")} loadingLabel={t("lc2Sending")} isLoading={sending} onPress={submit} />
      </ScrollView>
    </View>
  );
}

// Defined outside the screen so their identity is stable across renders (the notes
// TextInput must not remount on each keystroke).
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  return (
    <View style={{ gap: 8 }}>
      <AppText variant="label" weight="semibold" style={{ color: d.text2, textAlign: isRTL ? "right" : "left" }}>{title}</AppText>
      {children}
    </View>
  );
}

function Stepper({ icon, disabled, onPress, testID }: { icon: string; disabled: boolean; onPress: () => void; testID: string }) {
  const d = useDesign();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: d.border, alignItems: "center", justifyContent: "center", backgroundColor: disabled ? d.segment : d.surface, opacity: disabled ? 0.5 : 1 }}
    >
      <AppText variant="h3" weight="semibold" style={{ color: d.ink }}>{icon}</AppText>
    </Pressable>
  );
}

function Choice({ label, desc, selected, disabled, onPress, testID }: { label: string; desc?: string; selected: boolean; disabled?: boolean; onPress?: () => void; testID?: string }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? d.teal : d.border,
        backgroundColor: disabled ? d.segment : d.surface,
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 10,
        minHeight: 44,
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <AppText variant="body" weight="semibold" style={{ color: d.ink, textAlign: align }}>{label}</AppText>
      {desc ? <AppText variant="bodySmall" style={{ color: d.muted, textAlign: align }}>{desc}</AppText> : null}
    </Pressable>
  );
}
