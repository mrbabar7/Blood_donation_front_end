// A new request, one workflow per type (boards 07, 20; UI/UX D, I.1): details, donors,
// review and send. The type comes from where the seeker started (Seeker Home, Guided
// Search) and is never asked again; only a request started from a donor's card, where no
// type was chosen yet, begins with that choice. Donors and the blood group found in
// Guided Search or on a donor's card are carried over.
//   Simple        one unit; one or more donors asked for it, valid 24 hours to 7 days
//   Streak        a campaign of 2 to 20 Units, one donor per Unit
//   Appointment   a set date, with one or more Units
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AuthHeader } from "../../src/components/AuthKit";
import AppText from "../../src/components/AppText";
import FadeUp from "../../src/components/FadeUp";
import Icon from "../../src/components/Icon";
import InitialsAvatar from "../../src/components/InitialsAvatar";
import LifecycleAppointmentCalendar from "../../src/components/LifecycleAppointmentCalendar";
import { AppointmentKeyTimes } from "../../src/components/LifecycleAppointmentTimes";
import LifecycleButton from "../../src/components/LifecycleButton";
import LifecycleDonorSelect from "../../src/components/LifecycleDonorSelect";
import LifecycleMethodCard from "../../src/components/LifecycleMethodCard";
import LifecycleMonth from "../../src/components/LifecycleMonth";
import LifecycleSendLimit from "../../src/components/LifecycleSendLimit";
import BloodGroupPicker from "../../src/components/BloodGroupPicker";
import Skeleton from "../../src/components/Skeleton";
import { useDesign } from "../../src/theme/redesign";
import { useLanguage } from "../../src/context/LanguageContext";
import type { TranslationKey } from "../../src/i18n/translations";
import { addressApi, type Address } from "../../src/api/address";
import { apiError } from "../../src/api/client";
import { lifecycleRefusal, newIdempotencyKey, requestsV2Api } from "../../src/api/requests";
import { useSendLimit } from "../../src/hooks/useSendLimit";
import { askDonors } from "../../src/utils/askDonors";
import { parsePicked, type PickedDonor } from "../../src/utils/donorSelection";
import { errorKey, VALIDITY_CHOICES } from "../../src/utils/lifecycleCardModel";
import { campaignDateChoices, MAX_UNITS, MIN_UNITS } from "../../src/utils/lifecycleCampaignModel";
import { firstOpenDay } from "../../src/utils/lifecycleAppointmentModel";
import { afterDetails, detailsGap, unitsOf, type RequestStep } from "../../src/utils/newRequestFlow";
import { isStartMethod, METHOD_LOOK, START_METHODS, type StartMethod } from "../../src/utils/lifecycleStartMethod";
import { lang, pktKey, shortDay } from "../../src/utils/lifecycleTime";
import { limitRefusal } from "../../src/utils/sendLimitModel";

const STEPS: { key: RequestStep; label: string }[] = [
  { key: "details", label: "lc2StepDetails" },
  { key: "donors", label: "lc2StepDonors" },
  { key: "review", label: "lc2StepReview" },
];

export default function NewLifecycleRequest() {
  // `donors`: chosen before this screen, as JSON [{ id, name }]
  const params = useLocalSearchParams<{ method?: string; bloodGroup?: string; donors?: string; city?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const l = lang(language);
  const tr = (k: string, vars: Record<string, string | number> = {}) =>
    Object.entries(vars).reduce((s, [name, v]) => s.split(`{${name}}`).join(String(v)), t(k as TranslationKey));
  const align = isRTL ? "right" : "left";
  const row = isRTL ? "row-reverse" : "row";

  const carried = useMemo(() => parsePicked(params.donors), [params.donors]);
  const [method, setMethod] = useState<StartMethod | null>(isStartMethod(params.method) ? params.method : null);
  const [step, setStep] = useState<RequestStep>("details");
  const [bloodGroup, setBloodGroup] = useState<string | null>(params.bloodGroup || null);
  const [chosen, setChosen] = useState<PickedDonor[]>(carried);
  // Donors found for this blood group keep it; without them it can be chosen again
  const groupFixed = !!params.bloodGroup && carried.some((x) => chosen.some((y) => y.id === x.id));
  // Simple: how long donors have to respond
  const [validity, setValidity] = useState(VALIDITY_CHOICES[0]);
  // Streak: Units and the Campaign Deadline date (null = 24 hours)
  const [units, setUnits] = useState(() => Math.min(MAX_UNITS, Math.max(MIN_UNITS, carried.length)));
  const [date, setDate] = useState<string | null>(null);
  // The first date a campaign may end on: its end is at least 24 hours away (Q-STK-15)
  const firstDate = campaignDateChoices(Date.now(), 1)[0];
  // Appointment: the date (PKT) and the Units (1 or more)
  const [apptDate, setApptDate] = useState<string | null>(() => firstOpenDay(Date.now()));
  const [apptUnits, setApptUnits] = useState(1);
  const [addresses, setAddresses] = useState<Address[] | null>(null);
  const [addressFailed, setAddressFailed] = useState(false);
  const [addressId, setAddressId] = useState<string | null>(null);
  const [changingAddress, setChangingAddress] = useState(false);
  const [notes, setNotes] = useState("");
  const [sending, setSending] = useState(false);
  /** Why nothing was sent. `donors`: another choice of donors can help. */
  const [refusal, setRefusal] = useState<{ text: string; donors: boolean } | null>(null);
  const [reloadDonors, setReloadDonors] = useState(0);
  const key = useRef<string | null>(null);
  const scroll = useRef<ScrollView>(null);

  // Read again on focus, so an address added from here is ready to use on the way back.
  const loadAddresses = useCallback(() => {
    setAddressFailed(false);
    addressApi
      .list()
      .then((res) => {
        const list = res.data.data ?? [];
        setAddresses(list);
        // Each request has its own location, defaulting to the primary address (Q-DISC-3)
        setAddressId((cur) => (cur && list.some((a) => a._id === cur) ? cur : (list.find((a) => a.isPrimary) ?? list[0])?._id ?? null));
      })
      .catch(() => setAddressFailed(true));
  }, []);
  useFocusEffect(loadAddresses);

  const address = addresses?.find((a) => a._id === addressId);
  // Units with one donor each, or null when several donors are asked for the one Unit
  const slots = method ? unitsOf(method, units, apptUnits) : null;
  const { limit, setLimit } = useSendLimit(chosen.length);
  const gap = method ? detailsGap({ method, bloodGroup, addressId, apptDate }) : null;

  const goTo = (next: RequestStep) => {
    // Fewer Units than donors: the last ones have no Unit
    if (next !== "details" && slots) setChosen((cur) => (cur.length > slots ? cur.slice(0, slots) : cur));
    setRefusal(null);
    setStep(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const back = useCallback(() => {
    if (sending) return;
    if (step === "review") goTo("donors");
    else if (step === "donors") goTo("details");
    else if (method && !isStartMethod(params.method)) setMethod(null);
    else if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/home");
  }, [step, method, sending, params.method, router, slots]);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        back();
        return true;
      });
      return () => sub.remove();
    }, [back]),
  );

  const pickGroup = (g: string) => {
    if (g !== bloodGroup) setChosen([]); // chosen for the other blood group
    setBloodGroup(g);
  };
  const pickAddress = (id: string) => {
    if (id !== addressId && !carried.length) setChosen([]); // chosen around the other address
    setAddressId(id);
    setChangingAddress(false);
  };

  // ---------------------------------------------------------------- send
  const refused = (err: any) => {
    if (!err?.response?.status) return setRefusal({ text: apiError(err).message, donors: false }); // offline: the same key is reused on retry
    key.current = null;
    const limited = limitRefusal(err);
    // The limit card above the button shows the numbers and the time to try again
    if (limited) return setLimit(limited.sendLimit);
    const code = lifecycleRefusal(err).code;
    if (code === "RATE_LIMITED") return setRefusal({ text: t("lc2ErrRateLimited"), donors: false });
    setRefusal({ text: tr(errorKey(code)), donors: true });
  };

  const submit = async () => {
    if (!method || gap || !bloodGroup || !addressId || !chosen.length || sending) return;
    setRefusal(null);
    setSending(true);
    if (!key.current) key.current = newIdempotencyKey();
    const common = { bloodGroup, notes: notes.trim(), addressId };
    const ids = chosen.map((x) => x.id);
    try {
      if (method === "streak") {
        const { data } = await requestsV2Api.createStreak({ method, ...common, units, date, donorIds: ids }, key.current);
        router.replace({ pathname: "/lifecycle/campaign/[requestId]", params: { requestId: data.request.id, asked: String(data.sent.length), skipped: String(data.skipped.length) } } as any);
      } else if (method === "appointment" && slots) {
        const { data } = await requestsV2Api.createAppointment({ method, ...common, date: apptDate!, units: apptUnits, donorIds: ids }, key.current);
        router.replace({ pathname: "/lifecycle/appointment/[requestId]", params: { requestId: data.request.id, asked: String(data.sent.length), skipped: String(data.skipped.length) } } as any);
      } else {
        // One Unit: the first donor opens the request, the others join it, one card each
        const { data } =
          method === "appointment"
            ? await requestsV2Api.createAppointment({ method, ...common, date: apptDate!, units: 1, donorIds: [ids[0]] }, key.current)
            : await requestsV2Api.createRequest({ method: "simple", ...common, donorId: ids[0], validity: { hours: validity.hours, unlimited: validity.unlimited } }, key.current);
        const others = await askDonors(ids.slice(1), (id, k) => requestsV2Api.addDonor(data.request.id, id, k), newIdempotencyKey);
        router.replace({ pathname: "/lifecycle/card/[cardId]", params: { cardId: data.card.id, asked: String(1 + others.sent.length), skipped: String(others.failed.length) } } as any);
      }
      key.current = null;
    } catch (err: any) {
      refused(err);
    } finally {
      setSending(false);
    }
  };
  // Anything the seeker changes is a new request: it must not reuse the last tap's key
  useEffect(() => {
    key.current = null;
  }, [method, bloodGroup, addressId, chosen, units, date, apptDate, apptUnits, validity, notes]);

  const otherDonors = () => {
    setChosen((cur) => (slots ? [] : cur.slice(1)));
    setReloadDonors((n) => n + 1);
    goTo("donors");
  };

  // ---------------------------------------------------------------- parts
  const card = { backgroundColor: d.surface, borderWidth: 1, borderColor: d.border, borderRadius: 18, padding: 14, gap: 12 } as const;
  const hint = (text: string) => <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{text}</AppText>;
  const title = (text: string) => <AppText variant="body" weight="bold" accessibilityRole="header" style={{ color: d.ink, textAlign: align }}>{text}</AppText>;
  const validityLabel = (c: (typeof VALIDITY_CHOICES)[number]) => (c.hours === 24 ? t("lc2Validity24h") : tr("lc2ValidityDays", { n: (c.hours ?? 0) / 24 }));
  const unitsText = (n: number) => (n === 1 ? t("lc2OneUnit") : tr("lc2UnitsCount", { n }));
  const cityOf = (a: Address) => [a.city, a.province].filter(Boolean).join(", ");

  // ---------------------------------------------------------------- the type (from a donor's card only)
  if (!method)
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <AuthHeader title={t("lc2NewTitle")} onBack={back} />
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 + insets.bottom, gap: 12 }}>
          <AppText variant="h3" weight="bold" accessibilityRole="header" style={{ color: d.ink, textAlign: align }}>{t("lc2NewMethod")}</AppText>
          {carried[0]?.name ? hint(tr("newForDonor", { name: carried[0].name })) : null}
          <View testID="lc-method-step" style={{ gap: 10 }}>
            {START_METHODS.map((m) => <LifecycleMethodCard key={m} method={m} testID={`lc-method-${m}`} onPress={() => setMethod(m)} />)}
          </View>
        </ScrollView>
      </View>
    );

  const at = STEPS.findIndex((x) => x.key === step);
  const next = step === "details"
    ? { label: t(afterDetails({ slots, chosen: chosen.length, carried: carried.length }) === "review" ? "newToReview" : "newToDonors"), why: gap ? t(gap as TranslationKey) : null, go: () => goTo(afterDetails({ slots, chosen: chosen.length, carried: carried.length })) }
    : { label: t("newToReview"), why: chosen.length ? null : t("lc2ErrDonorRequired"), go: () => goTo("review") };
  const over = !!limit && chosen.length > limit.remaining;

  const details = (
    <>
      <View style={card}>
        {title(t("lc2BloodGroup"))}
        {groupFixed ? (
          <View testID="lc-group-fixed" style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
            <AppText variant="h2" weight="bold" style={{ color: d.red }}>{`\u200E${bloodGroup}\u200E`}</AppText>
            <View style={{ flex: 1 }}>{hint(t("newGroupFromDonors"))}</View>
          </View>
        ) : (
          <>
            <BloodGroupPicker value={bloodGroup} onChange={pickGroup} />
            {hint(t("lc2GroupLocked"))}
          </>
        )}
      </View>

      <View style={card}>
        {title(t("lc2RequestLocation"))}
        {addresses === null ? (
          addressFailed ? (
            <View style={{ gap: 10 }}>
              <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{t("newAddressFailed")}</AppText>
              <LifecycleButton testID="lc-address-retry" label={t("retryLabel")} onPress={loadAddresses} />
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              <Skeleton width="65%" height={16} />
              <Skeleton width="90%" height={12} />
            </View>
          )
        ) : !address ? (
          <View testID="lc-no-address" style={{ gap: 10 }}>
            <AppText variant="bodySmall" style={{ color: d.text2, textAlign: align }}>{t("newNoAddress")}</AppText>
            <LifecycleButton testID="lc-address-add" kind="primary" label={t("lc2AddAddress")} onPress={() => router.push("/manage-addresses")} />
          </View>
        ) : changingAddress ? (
          <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
            {addresses.map((a) => (
              <Choice key={a._id} testID={`lc-address-${a._id}`} label={`${cityOf(a)}${a.isPrimary ? ` · ${t("lc2PrimaryAddress")}` : ""}`} desc={a.addressLine} selected={a._id === addressId} onPress={() => pickAddress(a._id)} />
            ))}
            <LifecycleButton label={t("lc2AddAddress")} onPress={() => router.push("/manage-addresses")} />
          </View>
        ) : (
          <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
            <Icon symbol="locationOn" size={22} color={d.teal} />
            <View style={{ flex: 1 }}>
              <AppText testID="lc-address" variant="body" weight="semibold" style={{ color: d.ink, textAlign: align }}>{cityOf(address)}</AppText>
              {hint(address.addressLine)}
            </View>
            <LifecycleButton testID="lc-address-change" label={t("lc2ChangeLocation")} onPress={() => setChangingAddress(true)} />
          </View>
        )}
        {address && params.city && params.city.trim().toLowerCase() !== address.city.trim().toLowerCase() ? (
          <AppText testID="lc-other-city" variant="bodySmall" style={{ color: d.warnText, backgroundColor: d.warnBg, borderRadius: 10, padding: 10, textAlign: align }}>{tr("newOtherCity", { searched: params.city, city: address.city })}</AppText>
        ) : null}
        {hint(t("lc2LocationHint"))}
      </View>

      {method === "simple" ? (
        <View style={card}>
          {title(t("lc2Validity"))}
          <View accessibilityRole="radiogroup" style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
            {VALIDITY_CHOICES.map((c) => <Pill key={c.key} testID={`lc-validity-${c.key}`} label={validityLabel(c)} selected={c.key === validity.key} onPress={() => setValidity(c)} />)}
          </View>
          {hint(t("lc2ValidityHint"))}
        </View>
      ) : null}

      {method === "streak" ? (
        <>
          <View style={card}>
            {title(t("newUnitsQuestion"))}
            <Counter id="lc-units" value={units} text={unitsText(units)} min={MIN_UNITS} max={MAX_UNITS} onChange={setUnits} />
            {hint(t("lc2UnitsHint"))}
          </View>
          <View style={card}>
            {title(t("lc2CampaignDate"))}
            <View accessibilityRole="radiogroup" style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
              <Pill testID="lc-date-none" label={t("lc2CampaignNoDate")} selected={!date} onPress={() => setDate(null)} />
              <Pill testID="lc-date-pick" label={date ? shortDay(date, l) : t("lc2PickDate")} selected={!!date} onPress={() => setDate((k) => k ?? firstDate)} />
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
            {hint(t("lc2CampaignDateHint"))}
          </View>
        </>
      ) : null}

      {method === "appointment" ? (
        <>
          <View style={card}>
            {title(t("lc2ApptWhen"))}
            <LifecycleAppointmentCalendar value={apptDate} onChange={setApptDate} onUseSimple={() => setMethod("simple")} />
            {hint(t("lc2ApptNoSlot"))}
            {apptDate ? <AppointmentKeyTimes date={apptDate} /> : null}
          </View>
          <View style={card}>
            {title(t("newUnitsQuestion"))}
            {/* One or more Units: the approved specification sets no maximum */}
            <Counter id="lc-appt-units" value={apptUnits} text={unitsText(apptUnits)} min={1} onChange={setApptUnits} />
            {hint(t("lc2ApptUnitsHint"))}
          </View>
        </>
      ) : null}

      <View style={card}>
        {title(t("lc2NotesLabel"))}
        <TextInput
          value={notes}
          onChangeText={setNotes}
          maxLength={1000}
          multiline
          accessibilityLabel={t("lc2NotesLabel")}
          placeholder={t("lc2NotesPlaceholder")}
          placeholderTextColor={d.muted}
          style={{ minHeight: 80, borderWidth: 1, borderColor: d.border, borderRadius: 14, padding: 12, color: d.ink, backgroundColor: d.segment, textAlign: align, textAlignVertical: "top" }}
        />
      </View>
    </>
  );

  const donors = (
    <>
      <View style={{ gap: 4 }}>
        <AppText variant="h3" weight="bold" accessibilityRole="header" style={{ color: d.ink, textAlign: align }}>{t(slots ? "newDonorsUnits" : "newDonorsOne")}</AppText>
        {hint(t(slots ? "newDonorsUnitsHint" : "lc2UnitDonorsHint"))}
      </View>
      <LifecycleDonorSelect
        mode={slots ? "units" : "candidates"}
        units={slots ?? 1}
        bloodGroup={bloodGroup ?? undefined}
        addressId={addressId ?? undefined}
        value={chosen}
        onChange={setChosen}
        limitLeft={limit?.remaining ?? null}
        reloadKey={reloadDonors}
      />
    </>
  );

  const fact = (icon: any, label: string, value: string, id?: string) => (
    <View style={{ flexDirection: row, alignItems: "flex-start", gap: 10 }}>
      <Icon name={icon} size={18} color={d.teal} style={{ marginTop: 2 }} />
      <AppText variant="bodySmall" style={{ color: d.muted, textAlign: align, width: "34%" }}>{label}</AppText>
      <AppText testID={id} variant="bodySmall" weight="semibold" style={{ color: d.ink, textAlign: align, flex: 1 }}>{value}</AppText>
    </View>
  );
  const link = (label: string, onPress: () => void, id: string) => (
    <Pressable testID={id} accessibilityRole="button" hitSlop={14} onPress={onPress}>
      <AppText variant="label" weight="bold" style={{ color: d.teal }}>{label}</AppText>
    </Pressable>
  );
  const openUnits = slots ? slots - chosen.length : 0;
  const review = (
    <>
      <View testID="lc-review" style={card}>
        <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
          <View style={{ flex: 1 }}>{title(t("newReviewRequest"))}</View>
          {link(t("newEdit"), () => goTo("details"), "lc-review-edit")}
        </View>
        {fact(METHOD_LOOK[method].icon, t("newType"), tr(METHOD_LOOK[method].name), "lc-review-type")}
        {fact("water-outline", t("lc2BloodGroup"), `\u200E${bloodGroup}\u200E · ${unitsText(method === "simple" ? 1 : method === "streak" ? units : apptUnits)}`)}
        {address ? fact("location-outline", t("lc2RequestLocation"), `${cityOf(address)}\n${address.addressLine}`) : null}
        {method === "simple"
          ? fact("time-outline", t("newOpenFor"), validityLabel(validity))
          : fact("calendar-outline", t(method === "streak" ? "lc2CampaignDeadline" : "newDate"), method === "streak" ? (date ? shortDay(date, l) : t("lc2CampaignNoDate")) : apptDate ? shortDay(apptDate, l) : "")}
        {notes.trim() ? fact("document-text-outline", t("lc2NotesLabel"), notes.trim()) : null}
      </View>

      <View testID="lc-review-donors" style={card}>
        <View style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
          <View style={{ flex: 1 }}>{title(slots ? tr("selCount", { n: chosen.length, units: slots }) : t("lc2DonorsForUnit"))}</View>
          {link(t(slots || chosen.length > 1 ? "newChangeDonors" : "newAddDonors"), () => goTo("donors"), "lc-review-change-donors")}
        </View>
        {chosen.map((x, i) => (
          <View key={x.id} style={{ flexDirection: row, alignItems: "center", gap: 10 }}>
            <InitialsAvatar name={x.name} size={36} />
            <AppText variant="body" weight="semibold" numberOfLines={1} style={{ color: d.ink, flex: 1, textAlign: align }}>{x.name || t("lc2Donor")}</AppText>
            {slots ? <AppText variant="caption" weight="bold" style={{ color: d.muted }}>{tr("lc2UnitN", { n: i + 1 })}</AppText> : null}
          </View>
        ))}
        {openUnits > 0 ? (
          <AppText testID="lc-review-open" variant="bodySmall" style={{ color: d.warnText, backgroundColor: d.warnBg, borderRadius: 10, padding: 10, textAlign: align }}>{openUnits === 1 ? t("newOpenUnit") : tr("newOpenUnits", { n: openUnits })}</AppText>
        ) : null}
        {!slots && chosen.length > 1 ? hint(t("lc2UnitDonorsHint")) : null}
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
            <AppText variant="bodySmall" weight="bold" style={{ color: "#FFFFFF", textAlign: align }}>{t("lc2NothingSent")}</AppText>
            <AppText variant="bodySmall" style={{ color: "#FFFFFF", textAlign: align }}>{refusal.text}</AppText>
            {refusal.donors ? (
              <Pressable testID="lc-other-donors" accessibilityRole="button" hitSlop={10} onPress={otherDonors}>
                <AppText variant="label" weight="bold" style={{ color: "#BFE6D8", textAlign: align }}>{t("lc2ShowOtherDonors")}</AppText>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
      <LifecycleSendLimit limit={limit} needed={chosen.length} />
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <AuthHeader title={tr(METHOD_LOOK[method].name)} onBack={back} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 14 }} keyboardShouldPersistTaps="handled">
          <View testID={`lc-step-${step}`} accessible accessibilityLabel={tr("newStepOf", { n: at + 1, name: tr(STEPS[at].label) })} style={{ flexDirection: row, gap: 6 }}>
            {STEPS.map((x, i) => (
              <View key={x.key} style={{ flex: 1, gap: 4 }}>
                <View style={{ height: 5, borderRadius: 3, backgroundColor: i <= at ? d.teal : d.track }} />
                <AppText variant="caption" weight="bold" style={{ color: i <= at ? d.teal : d.muted, textAlign: "center" }}>{tr(x.label)}</AppText>
              </View>
            ))}
          </View>
          <FadeUp key={step} style={{ gap: 14 }}>{step === "details" ? details : step === "donors" ? donors : review}</FadeUp>
        </ScrollView>
        <View style={{ borderTopWidth: 1, borderTopColor: d.divider, backgroundColor: d.surface, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12 + insets.bottom, gap: 6 }}>
          {step === "review" ? (
            <LifecycleButton
              testID="lc-send"
              kind="primary"
              label={chosen.length === 1 ? tr("lc2SendTo", { name: chosen[0].name || t("lc2Donor") }) : tr("newSendToN", { n: chosen.length })}
              busy={sending}
              disabled={over || !chosen.length}
              onPress={submit}
              style={{ minHeight: 50 }}
            />
          ) : (
            <>
              {next.why ? <AppText testID="lc-next-why" variant="caption" style={{ color: d.muted, textAlign: "center" }}>{next.why}</AppText> : null}
              <LifecycleButton testID="lc-next-step" kind="primary" label={next.label} disabled={!!next.why} onPress={next.go} style={{ minHeight: 50 }} />
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

// Defined outside the screen so their identity is stable across renders (the notes
// TextInput must not remount on each keystroke).
function Pill({ label, selected, onPress, testID }: { label: string; selected: boolean; onPress: () => void; testID: string }) {
  const d = useDesign();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      onPress={onPress}
      style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: selected ? d.teal : d.border, backgroundColor: selected ? d.teal : d.surface }}
    >
      <AppText variant="label" weight="bold" style={{ color: selected ? d.onTeal : d.ink }}>{label}</AppText>
    </Pressable>
  );
}

function Counter({ id, value, text, min, max = Infinity, onChange }: { id: string; value: number; text: string; min: number; max?: number; onChange: (n: number) => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const button = (symbol: "remove" | "add", off: boolean, to: number, label: string) => (
    <Pressable
      testID={`${id}-${symbol === "add" ? "plus" : "minus"}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={() => onChange(to)}
      style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: off ? d.border : d.teal, alignItems: "center", justifyContent: "center", backgroundColor: off ? d.segment : d.tealTint, opacity: off ? 0.5 : pressed ? 0.8 : 1 })}
    >
      <Icon symbol={symbol} size={22} color={off ? d.muted : d.teal} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
      {button("remove", value <= min, value - 1, t("newFewerUnits"))}
      <AppText testID={id} accessibilityLiveRegion="polite" variant="h2" weight="bold" style={{ color: d.ink, textAlign: "center", flex: 1 }}>{text}</AppText>
      {button("add", value >= max, value + 1, t("newMoreUnits"))}
    </View>
  );
}

function Choice({ label, desc, selected, onPress, testID }: { label: string; desc?: string; selected: boolean; onPress: () => void; testID: string }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      onPress={onPress}
      style={{ borderWidth: selected ? 2 : 1, borderColor: selected ? d.teal : d.border, backgroundColor: selected ? d.tealTint : d.surface, borderRadius: 14, padding: 12, minHeight: 44, flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 12 }}
    >
      <Icon name={selected ? "radio-button-on" : "radio-button-off"} size={22} color={selected ? d.teal : d.dot} />
      <View style={{ flex: 1 }}>
        <AppText variant="body" weight="semibold" style={{ color: d.ink, textAlign: align }}>{label}</AppText>
        {desc ? <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{desc}</AppText> : null}
      </View>
    </Pressable>
  );
}
