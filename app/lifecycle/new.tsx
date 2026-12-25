// New request: method and details (board 07), opened from a donor card or profile.
// Simple asks one donor; Streak opens a campaign of 2-20 Units with the profile donor first and
// suggested donors for the rest (C2 p.20). Appointment sets a date with one or more
// Units (board 20, UI/UX I.1). Simple and a single-unit Appointment may ask more donors
// for the same unit: each gets their own card.
import React, { useCallback, useRef, useState } from "react";
import { type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, Pressable, ScrollView, TextInput, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AuthHeader } from "../../src/components/AuthKit";
import AppText from "../../src/components/AppText";
import LifecycleButton from "../../src/components/LifecycleButton";
import Icon from "../../src/components/Icon";
import { getInitials } from "../../src/utils/initials";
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
import { campaignDateChoices, MAX_UNITS, MIN_UNITS } from "../../src/utils/lifecycleCampaignModel";
import LifecycleDonorPicker from "../../src/components/LifecycleDonorPicker";
import LifecycleMonth from "../../src/components/LifecycleMonth";
import LifecycleAppointmentCalendar from "../../src/components/LifecycleAppointmentCalendar";
import { firstOpenDay, keyTimes } from "../../src/utils/lifecycleAppointmentModel";
import { lang, pktKey, pktLabel, pktStart, shortDay } from "../../src/utils/lifecycleTime";

type Chosen = { id: string; name: string };
const STEPS = ["lc2StepMethod", "lc2StepDetails", "lc2StepDonors", "lc2StepReview"];

export default function NewLifecycleRequest() {
  const params = useLocalSearchParams<{ donorId: string; donorName?: string; bloodGroup: string; requestId?: string; method?: string }>();
  const router = useRouter();
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const l = lang(language);
  const tr = (k: string) => t(k as TranslationKey);
  const alert = useAlert();
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";

  const [method, setMethod] = useState<"simple" | "streak" | "appointment">(
    params.method === "streak" ? "streak" : params.method === "appointment" ? "appointment" : "simple",
  );
  // Appointment: the date (PKT) and the Units (1 or more)
  const [apptDate, setApptDate] = useState<string | null>(() => firstOpenDay(Date.now()));
  const [apptUnits, setApptUnits] = useState(1);
  const [validity, setValidity] = useState(VALIDITY_CHOICES[0]);
  // Streak: number of Units, Campaign Deadline date (null = 24 hours) and the other donors
  const [units, setUnits] = useState(MIN_UNITS);
  const [date, setDate] = useState<string | null>(null);
  // The first date a campaign may end on: its end is at least 24 hours away (Q-STK-15)
  const firstDate = campaignDateChoices(Date.now(), 1)[0];
  const [others, setOthers] = useState<string[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressId, setAddressId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [sending, setSending] = useState(false);
  const [changingAddress, setChangingAddress] = useState(false);
  const first: Chosen = { id: String(params.donorId), name: String(params.donorName ?? "") };
  // The donors asked for this one unit, the first from the donor's card or profile
  const [chosen, setChosen] = useState<Chosen[]>([first]);
  const [adding, setAdding] = useState(false);
  // Why the server refused; nothing was sent
  const [refusal, setRefusal] = useState<string | null>(null);
  // Steps (board 07): each fills once its part of the page has been reached
  const [reached, setReached] = useState(2);
  const tops = useRef<number[]>([]);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    const seen = contentOffset.y + layoutMeasurement.height * 0.7;
    const atEnd = contentOffset.y + layoutMeasurement.height >= contentSize.height - 24;
    const n = atEnd ? 4 : tops.current[2] && seen > tops.current[2] ? 3 : 2;
    setReached((cur) => Math.max(cur, n));
  };
  const key = useRef<string | null>(null);
  // Add / Find Another Donor: the card joins the seeker's existing request (same Unit).
  const [addTo, setAddTo] = useState<string | null>(params.requestId ? String(params.requestId) : null);

  // Read again on focus, so an address added from here is ready to use on the way back.
  useFocusEffect(
    useCallback(() => {
      addressApi
        .list()
        .then((res) => {
          const list = res.data.data ?? [];
          setAddresses(list);
          // Each request has its own location, defaulting to the primary address (Q-DISC-3)
          setAddressId((cur) => (cur && list.some((a) => a._id === cur) ? cur : (list.find((a) => a.isPrimary) ?? list[0])?._id ?? null));
        })
        .catch(() => {});
    }, []),
  );

  const validityLabel = (c: (typeof VALIDITY_CHOICES)[number]) =>
    c.unlimited ? t("lc2ValidityUnlimited") : c.hours === 24 ? t("lc2Validity24h") : t("lc2ValidityDays").replace("{n}", String((c.hours ?? 0) / 24));

  const refused = (err: any) => {
    if (!err?.response?.status) {
      alert(t("errorTitle"), apiError(err).message); // offline: the same key is reused on retry
      return;
    }
    key.current = null;
    setRefusal(tr(errorKey(lifecycleRefusal(err).code)));
  };

  /** Asks the other chosen donors for the same unit. Returns how many could not be asked. */
  const askOthers = async (requestId: string) => {
    let skipped = 0;
    for (const x of chosen.slice(1)) {
      try {
        await requestsV2Api.addDonor(requestId, x.id, newIdempotencyKey());
      } catch {
        skipped += 1;
      }
    }
    return skipped;
  };
  const tellSkipped = (n: number) => {
    if (n) alert(t("lc2StreakSkippedTitle"), t("lc2UnitDonorsSkipped").replace("{n}", String(n)));
  };

  const submitAdd = async (requestId: string) => {
    if (!key.current) key.current = newIdempotencyKey();
    setSending(true);
    try {
      const res = await requestsV2Api.addDonor(requestId, String(params.donorId), key.current);
      key.current = null;
      clearAddTarget();
      router.replace({ pathname: "/lifecycle/card/[cardId]", params: { cardId: res.data.card.id } });
    } catch (err: any) {
      refused(err);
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
      refused(err);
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
          donorIds: apptUnits > 1 ? [String(params.donorId), ...others].slice(0, apptUnits) : [chosen[0].id],
          notes: notes.trim(),
          addressId: addressId ?? undefined,
        },
        key.current,
      );
      key.current = null;
      clearStartMethod();
      const skipped = apptUnits > 1 ? 0 : await askOthers(res.data.request.id);
      if (apptUnits > 1) router.replace({ pathname: "/lifecycle/appointment/[requestId]", params: { requestId: res.data.request.id } } as any);
      else router.replace({ pathname: "/lifecycle/card/[cardId]", params: { cardId: res.data.card.id } });
      if (res.data.skipped?.length) alert(t("lc2StreakSkippedTitle"), t("lc2ApptSkippedBody").replace("{n}", String(res.data.skipped.length)));
      tellSkipped(skipped);
    } catch (err: any) {
      refused(err);
    } finally {
      setSending(false);
    }
  };

  const submit = async () => {
    setRefusal(null);
    if (addTo) return submitAdd(addTo);
    if (!addressId) {
      alert(t("lc2ErrAddressRequired"));
      return;
    }
    if (single && !chosen.length) {
      setAdding(true);
      alert(t("lc2ErrDonorRequired"));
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
          donorId: chosen[0].id,
          bloodGroup: String(params.bloodGroup),
          validity: { hours: validity.hours, unlimited: validity.unlimited },
          notes: notes.trim(),
          addressId,
        },
        key.current,
      );
      key.current = null;
      clearStartMethod();
      const skipped = await askOthers(res.data.request.id);
      router.replace({ pathname: "/lifecycle/card/[cardId]", params: { cardId: res.data.card.id } });
      tellSkipped(skipped);
    } catch (err: any) {
      refused(err);
    } finally {
      setSending(false);
    }
  };

  // The donor who can't be asked leaves the list; another can be picked in the same place
  const showOthers = () => {
    if (!single) return router.back();
    setChosen((cur) => cur.slice(1));
    setRefusal(null);
    setAdding(true);
  };
  const single = !addTo && (method === "simple" || (method === "appointment" && apptUnits === 1));
  const address = addresses.find((a) => a._id === addressId);
  const need = method === "streak" ? units - 1 : apptUnits - 1;
  const place = (i: number) => (e: LayoutChangeEvent) => {
    tops.current[i] = e.nativeEvent.layout.y;
  };
  const card = { backgroundColor: d.surface, borderWidth: 1, borderColor: d.border, borderRadius: 18, padding: 14 } as const;
  const hint = (k: string) => <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{tr(k)}</AppText>;
  const donorRow = (x: Chosen) => (
    <View key={x.id} style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: d.tealTint, alignItems: "center", justifyContent: "center" }}>
        <AppText variant="label" weight="bold" style={{ color: d.ink }}>{getInitials(x.name)}</AppText>
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: align }} numberOfLines={1}>{x.name || tr("lc2Donor")}</AppText>
        <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{String(params.bloodGroup)}</AppText>
      </View>
      {single && chosen.length > 1 ? (
        <LifecycleButton testID={`lc-remove-${x.id}`} label={tr("lc2RemoveDonor")} onPress={() => setChosen((cur) => cur.filter((y) => y.id !== x.id))} />
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <AuthHeader title={t("lc2NewTitle")} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 18 }} keyboardShouldPersistTaps="handled" onScroll={onScroll} scrollEventThrottle={100}>
        {addTo ? (
          <View style={{ backgroundColor: d.infoBg, borderColor: d.infoBorder, borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 }}>
            <AppText variant="body" weight="semibold" style={{ color: d.infoText, textAlign: align }}>{t("lc2AddingToRequest")}</AppText>
            <LifecycleButton
              testID="lc-add-instead-new"
              label={t("lc2SendAsNew")}
              onPress={() => {
                clearAddTarget();
                setAddTo(null);
              }}
            />
          </View>
        ) : (
          <>
            <View accessible accessibilityLabel={tr("lc2StepOf").replace("{n}", String(reached)).replace("{name}", tr(STEPS[reached - 1]))} style={{ flexDirection: row, gap: 6 }}>
              {STEPS.map((k, i) => (
                <View key={k} style={{ flex: 1, gap: 4 }}>
                  <View style={{ height: 5, borderRadius: 3, backgroundColor: i < reached ? d.teal : d.track }} />
                  <AppText variant="caption" weight="bold" style={{ color: i < reached ? d.teal : d.muted, textAlign: "center" }}>{tr(k)}</AppText>
                </View>
              ))}
            </View>

            <Section title={`1 · ${t("lc2NewMethod")}`}>
              <Choice testID="lc-method-simple" label={t("lc2MethodSimple")} desc={t("lc2MethodSimpleDesc")} selected={method === "simple"} onPress={() => setMethod("simple")} />
              <Choice testID="lc-method-streak" label={t("lc2MethodStreak")} desc={t("lc2MethodStreakDesc")} selected={method === "streak"} onPress={() => setMethod("streak")} />
              <Choice testID="lc-method-appointment" label={t("lc2MethodAppointment")} desc={t("lc2MethodAppointmentDesc")} selected={method === "appointment"} onPress={() => setMethod("appointment")} />
            </Section>

            <Section title={`2 · ${t("lc2StepDetails")}`}>
              <View style={{ ...card, gap: 14 }}>
                <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    {hint("lc2BloodGroup")}
                    <AppText variant="h3" weight="bold" style={{ color: d.red, textAlign: align }}>{String(params.bloodGroup)}</AppText>
                  </View>
                  <AppText variant="caption" style={{ color: d.muted, maxWidth: 150, textAlign: isRTL ? "left" : "right" }}>{tr("lc2GroupLocked")}</AppText>
                </View>

                <Part>
                  <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      {hint("lc2RequestLocation")}
                      <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: align }}>
                        {address ? `${address.city}, ${address.province}${address.isPrimary ? ` · ${tr("lc2PrimaryAddress")}` : ""}` : tr("lc2ErrAddressRequired")}
                      </AppText>
                      {address ? <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{address.addressLine}</AppText> : null}
                    </View>
                    <LifecycleButton
                      testID="lc-address-change"
                      label={tr(address ? "lc2ChangeLocation" : "lc2AddAddress")}
                      onPress={() => (address ? setChangingAddress((x) => !x) : router.push("/manage-addresses"))}
                    />
                  </View>
                  {changingAddress ? (
                    <View style={{ gap: 8 }}>
                      {addresses.map((a) => (
                        <Choice
                          key={a._id}
                          testID={`lc-address-${a._id}`}
                          label={`${a.city}, ${a.province}`}
                          desc={a.addressLine}
                          selected={a._id === addressId}
                          onPress={() => {
                            setAddressId(a._id);
                            setChangingAddress(false);
                          }}
                        />
                      ))}
                      <LifecycleButton label={tr("lc2AddAddress")} onPress={() => router.push("/manage-addresses")} />
                    </View>
                  ) : null}
                  {hint("lc2LocationHint")}
                </Part>

                {method === "simple" ? (
                  <Part>
                    {hint("lc2Validity")}
                    <View accessibilityRole="radiogroup" style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
                      {VALIDITY_CHOICES.map((c) => {
                        const on = c.key === validity.key;
                        return (
                          <Pressable
                            key={c.key}
                            testID={`lc-validity-${c.key}`}
                            accessibilityRole="radio"
                            accessibilityState={{ selected: on }}
                            onPress={() => setValidity(c)}
                            style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: on ? d.teal : d.border, backgroundColor: on ? d.teal : d.surface }}
                          >
                            <AppText variant="label" weight="bold" style={{ color: on ? d.onTeal : d.ink }}>{validityLabel(c)}</AppText>
                          </Pressable>
                        );
                      })}
                    </View>
                    {hint("lc2ValidityHint")}
                  </Part>
                ) : null}

                {method === "streak" ? (
                  <Part>
                    <Sub title={t("lc2Units")}>
                      <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
                        <Stepper testID="lc-units-minus" icon="-" disabled={units <= MIN_UNITS} onPress={() => setUnits((n) => Math.max(MIN_UNITS, n - 1))} />
                        <AppText testID="lc-units" variant="h3" weight="semibold" style={{ color: d.ink, minWidth: 32, textAlign: "center" }}>{String(units)}</AppText>
                        <Stepper testID="lc-units-plus" icon="+" disabled={units >= MAX_UNITS} onPress={() => setUnits((n) => Math.min(MAX_UNITS, n + 1))} />
                      </View>
                      <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2UnitsHint")}</AppText>
                    </Sub>
                    <Sub title={t("lc2CampaignDate")}>
                      <View accessibilityRole="radiogroup" style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
                        <LifecycleButton testID="lc-date-none" label={t("lc2CampaignNoDate")} kind={date ? "outline" : "primary"} onPress={() => setDate(null)} />
                        <LifecycleButton testID="lc-date-pick" label={date ? shortDay(date, l) : t("lc2PickDate")} kind={date ? "primary" : "outline"} onPress={() => setDate((k) => k ?? firstDate)} />
                      </View>
                      {date ? (
                        <LifecycleMonth
                          testID="lc-campaign-calendar"
                          dayTestID="lc-campaign-day"
                          start={date}
                          minMonth={firstDate.slice(0, 7)}
                          dayLook={(k) => ({ selected: k === date, disabled: k < firstDate, crossed: k < pktKey(Date.now()), note: k < firstDate ? t(k < pktKey(Date.now()) ? "lc2CalPast" : "lc2CalNotYet") : undefined })}
                          onDay={setDate}
                        />
                      ) : null}
                      <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2CampaignDateHint")}</AppText>
                    </Sub>
                  </Part>
                ) : null}

                {method === "appointment" ? (
                  <Part>
                    <Sub title={t("lc2ApptDate")}>
                      <LifecycleAppointmentCalendar value={apptDate} onChange={setApptDate} onUseSimple={() => setMethod("simple")} />
                      {apptDate ? (
                        <AppText testID="lc-appt-chosen" variant="body" weight="semibold" style={{ color: d.ink, textAlign: align }}>{shortDay(apptDate, l)}</AppText>
                      ) : null}
                      <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2ApptNoSlot")}</AppText>
                    </Sub>
                    <Sub title={t("lc2Units")}>
                      <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
                        <Stepper testID="lc-appt-units-minus" icon="-" disabled={apptUnits <= 1} onPress={() => setApptUnits((n) => Math.max(1, n - 1))} />
                        <AppText testID="lc-appt-units" variant="h3" weight="semibold" style={{ color: d.ink, minWidth: 32, textAlign: "center" }}>{String(apptUnits)}</AppText>
                        {/* One or more Units: the approved specification sets no maximum */}
                        <Stepper testID="lc-appt-units-plus" icon="+" disabled={false} onPress={() => setApptUnits((n) => n + 1)} />
                      </View>
                      <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{t("lc2ApptUnitsHint")}</AppText>
                    </Sub>
                    {apptDate ? (
                      <View testID="lc-appt-key-times" style={{ backgroundColor: d.infoBg, borderColor: d.infoBorder, borderWidth: 1, borderRadius: 14, padding: 12, gap: 6 }}>
                        <AppText variant="label" weight="semibold" style={{ color: d.infoText, textAlign: align }}>{t("lc2ApptKeyTimes")}</AppText>
                        <AppText variant="bodySmall" style={{ color: d.infoText, textAlign: align }}>{t("lc2ApptFromSending")}</AppText>
                        {keyTimes(apptDate).map((k) => (
                          <AppText key={k.key} variant="bodySmall" style={{ color: d.infoText, textAlign: align }}>
                            {tr(k.key).replace("{when}", (k.start ? pktStart : pktLabel)(new Date(k.at).toISOString(), l))}
                          </AppText>
                        ))}
                        <AppText variant="caption" style={{ color: d.infoText, textAlign: align }}>{t("lc2ApptChangeDateHint")}</AppText>
                      </View>
                    ) : null}
                  </Part>
                ) : null}

                <Part>
                  {hint("lc2NotesLabel")}
                  <TextInput
                    value={notes}
                    onChangeText={setNotes}
                    maxLength={1000}
                    multiline
                    accessibilityLabel={t("lc2NotesLabel")}
                    placeholder={t("lc2NotesPlaceholder")}
                    placeholderTextColor={d.muted}
                    style={{ minHeight: 80, borderWidth: 1, borderColor: d.border, borderRadius: 14, padding: 12, color: d.ink, backgroundColor: d.surface, textAlign: align, textAlignVertical: "top" }}
                  />
                </Part>
              </View>
            </Section>
          </>
        )}

        <View onLayout={place(2)}>
          <Section title={addTo ? t("lc2Donor") : `3 · ${tr(single ? "lc2DonorsForUnit" : "lc2StepDonors")}`}>
            <View style={{ ...card, gap: 12 }}>
              {(single ? chosen : [first]).map(donorRow)}
              {single ? (
                <>
                  {adding ? (
                    <LifecycleDonorPicker
                      mode="single"
                      count={5}
                      bloodGroup={String(params.bloodGroup)}
                      city={address?.city}
                      exclude={chosen.map((x) => x.id)}
                      onChange={(_ids, picked) => {
                        if (!picked.length) return;
                        setChosen((cur) => [...cur, { id: picked[0]._id, name: picked[0].fullName }]);
                        setAdding(false);
                        setRefusal(null);
                      }}
                    />
                  ) : null}
                  <LifecycleButton testID="lc-add-unit-donor" label={adding ? tr("cancel") : `+ ${tr("lc2AddAnotherDonor")}`} onPress={() => setAdding((x) => !x)} style={adding ? undefined : { borderStyle: "dashed" }} />
                  {hint("lc2UnitDonorsHint")}
                </>
              ) : null}
              {!addTo && !single ? (
                <>
                  <AppText variant="label" weight="bold" style={{ color: d.text2, textAlign: align }}>{t("lc2OtherDonors").replace("{n}", String(need))}</AppText>
                  <LifecycleDonorPicker mode="multi" count={need} bloodGroup={String(params.bloodGroup)} city={address?.city} exclude={[String(params.donorId)]} onChange={setOthers} />
                  {hint("lc2OtherDonorsHint")}
                </>
              ) : null}
            </View>
          </Section>
        </View>

        <View style={{ backgroundColor: d.infoBg, borderColor: d.infoBorder, borderWidth: 1, borderRadius: 14, padding: 12, gap: 6 }}>
          <AppText variant="label" weight="semibold" style={{ color: d.infoText, textAlign: align }}>{t("lc2WhatNext")}</AppText>
          {["lc2WhatNext1", "lc2WhatNext2", "lc2WhatNext3"].map((k, i) => (
            <AppText key={k} variant="bodySmall" style={{ color: d.infoText, textAlign: align }}>{`${i + 1}. ${tr(k)}`}</AppText>
          ))}
        </View>

        {refusal ? (
          <View testID="lc-refusal" accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ flexDirection: row, gap: 10, backgroundColor: "#2B1B1E", borderRadius: 14, padding: 14 }}>
            <Icon symbol="error" size={20} color="#FFB4C0" />
            <View style={{ flex: 1, gap: 6 }}>
              <AppText variant="bodySmall" weight="bold" style={{ color: "#FFFFFF", textAlign: align }}>{t("lc2ErrRequestChanged")}</AppText>
              <AppText variant="bodySmall" style={{ color: "#FFFFFF", textAlign: align }}>
                {`${refusal === t("lc2ErrRequestChanged") ? "" : `${refusal} `}${tr("lc2NothingSent")}`}
              </AppText>
              <Pressable testID="lc-other-donors" accessibilityRole="button" hitSlop={10} onPress={showOthers}>
                <AppText variant="label" weight="bold" style={{ color: "#BFE6D8", textAlign: align }}>{tr("lc2ShowOtherDonors")}</AppText>
              </Pressable>
            </View>
          </View>
        ) : null}

        <LifecycleButton testID="lc-send" kind="primary" label={t(sending ? "lc2Sending" : "lc2Send")} busy={sending} onPress={submit} />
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

/** One part of the details card, under a thin line. */
function Part({ children }: { children: React.ReactNode }) {
  const d = useDesign();
  return <View style={{ borderTopWidth: 1, borderTopColor: d.divider, paddingTop: 12, gap: 10 }}>{children}</View>;
}

/** A titled group inside the details card. */
function Sub({ title, children }: { title: string; children: React.ReactNode }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  return (
    <View style={{ gap: 8 }}>
      <AppText variant="caption" weight="semibold" style={{ color: d.muted, textAlign: isRTL ? "right" : "left" }}>{title}</AppText>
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
        padding: 14,
        minHeight: 44,
        flexDirection: isRTL ? "row-reverse" : "row",
        gap: 12,
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: selected ? 7 : 2, borderColor: selected ? d.teal : d.dot, marginTop: 2 }} />
      <View style={{ flex: 1, gap: 2 }}>
      <AppText variant="body" weight="semibold" style={{ color: d.ink, textAlign: align }}>{label}</AppText>
      {desc ? <AppText variant="bodySmall" style={{ color: d.muted, textAlign: align }}>{desc}</AppText> : null}
      </View>
    </Pressable>
  );
}
