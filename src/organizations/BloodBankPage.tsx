// One blood bank as anyone sees it: what it has, when it is open, how to reach it, what to
// bring, and its other branches.
import React, { useCallback, useState } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import LifecycleSheet from "../components/LifecycleSheet";
import { useGuestLayout } from "../components/GuestLayout";
import { directoryApi, type BloodBankDetails, type PublicBloodBank } from "../api/directory";
import { knownPosition } from "../location/device";
import { chosenPlace } from "../location/searchPlace";
import { F } from "../theme/fonts";
import { formatKm } from "../utils/distance";
import { BankButton, BankCard, BankHeader, BankLink, BankPill, BankText, HeaderButton, LineIcon, useBankLook, PAGE_END, type LineIconName } from "./BankKit";
import { BankChoice, BankFooter } from "./BankParts";
import { useStockText } from "./BloodStockParts";
import { LoadCard, callNumber, openMap } from "./BloodRequestParts";
import { useOptionNames } from "./BloodBankFields";
import { BLOOD_GROUPS } from "./bloodStock";
import { unitsFrom } from "./bloodRequests";
import { DAY_TEXT } from "./wizard";
import { useBankActions, useUpdatedText } from "./BloodFinderParts";
import { FINDER_COMPONENT, availabilityOf, dayRun, groupSign, hoursText, levelAt, openText } from "./finder";

export default function BloodBankPage() {
  const { c, row, isRTL } = useBankLook();
  const { t } = useStockText();
  const names = useOptionNames();
  const router = useRouter();
  const guest = !!useGuestLayout();
  const updated = useUpdatedText();
  const actions = useBankActions();
  const params = useLocalSearchParams<{ id: string; group?: string; component?: string; units?: string }>();
  const id = String(params.id);
  const [data, setData] = useState<{ bank: BloodBankDetails; others: PublicBloodBank[] } | null>(null);
  const [state, setState] = useState<"loading" | "failed" | "gone">("loading");
  const [group, setGroup] = useState(params.group ? String(params.group) : "");
  const [picked, setComponent] = useState(params.component ? String(params.component) : "");
  const units = unitsFrom(params.units);
  const [more, setMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const at = chosenPlace()?.at ?? (await knownPosition());
      const r = await directoryApi.bloodBank(id, at ? { lat: at.latitude, lng: at.longitude } : null);
      setData({ bank: r.data, others: r.otherBranches });
    } catch (e: any) {
      setData(null); // what it said before may no longer be true
      setState(e?.response?.status === 404 ? "gone" : "failed");
    }
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const goBack = () => (router.canGoBack() ? router.back() : router.replace({ pathname: guest ? "/guest/directory/[type]" : "/directory/[type]", params: { type: "bloodbanks" } }));
  const bank = data?.bank;
  if (!bank)
    return (
      <View style={{ flex: 1, backgroundColor: c.page }}>
        <BankHeader title={t("bfBankTitle")} onBack={goBack} />
        <View style={styles.content}>
          <LoadCard state={state} gone={t("bfGone")} failed={t("bfCouldntLoadBank")} onRetry={() => { setState("loading"); load(); }} />
        </View>
      </View>
    );

  const s = bank.services;
  const component = s.components.includes(picked) ? picked : s.components.includes(FINDER_COMPONENT) ? FINDER_COMPONENT : s.components[0] ?? FINDER_COMPONENT;
  const hours = openText(bank);
  const days = bank.operatingDays ?? [];
  const week = hoursText(bank);
  const dayName = (x: string) => t(DAY_TEXT[x as keyof typeof DAY_TEXT]);
  const comma = isRTL ? "، " : ", ";
  const run = dayRun(days);
  const daysOpen = days.length === 7 || !days.length ? t("bfEveryDay") : run ? t("bfHours", { from: dayName(run[0]), to: dayName(run[1]) }) : days.map(dayName).join(comma);
  const whenOpen = `${daysOpen}${comma}${bank.open24h ? t("bfAllDay") : t(week.key, week.vars)}`;
  const aside = (b: PublicBloodBank) => [b.addressDetails?.city, b.distanceKm != null ? t("bfKm", { n: formatKm(b.distanceKm) }) : ""].filter(Boolean).join(" · ");
  const bring = (icon: LineIconName, text: string) => (
    <View style={{ flexDirection: row, alignItems: "flex-start", gap: 12 }}>
      <LineIcon name={icon} size={20} color={c.maroonInk} />
      <BankText color={c.ink} style={{ flex: 1 }}>{text}</BankText>
    </View>
  );
  const fact = (label: string, value: string) => (
    <View style={{ gap: 2 }}>
      <BankText size="small" color={c.muted}>{label}</BankText>
      <BankText color={c.ink}>{value}</BankText>
    </View>
  );
  const others = [
    s.secondPhone && { label: s.secondPhone, open: () => actions.signedIn(() => callNumber(s.secondPhone)) },
    s.email && { label: s.email, open: () => actions.signedIn(() => { Linking.openURL(`mailto:${s.email}`).catch(() => {}); }) },
    s.website && { label: t("website"), open: () => { Linking.openURL(s.website).catch(() => {}); } },
  ].filter((x) => !!x);

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader title={bank.name} subtitle={aside(bank) || undefined} onBack={goBack} right={others.length > 0 && <HeaderButton icon="more" label={t("bfMoreOptions")} onPress={() => setMore(true)} />} />
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
          <BankPill label={t("bfVerified")} tone="green" icon="shield" />
          <BankPill label={t(hours.key, hours.vars)} tone={hours.open ? "good" : "plain"} />
        </View>
        <BankText>{t("bfVerifiedNote")}</BankText>
        <View style={{ flexDirection: row, gap: 12 }}>
          {!!bank.phone && <BankButton label={t("bfCall")} kind="plain" icon="phone" style={{ flex: 1 }} onPress={() => actions.signedIn(() => callNumber(bank.phone))} />}
          <BankButton label={t("directions")} kind="plain" icon="pin" style={{ flex: 1 }} onPress={() => openMap({ location: bank.location, address: bank.address })} />
        </View>

        <View style={{ flexDirection: row, alignItems: "center", gap: 12 }}>
          <BankText size="section" style={{ flex: 1 }}>{t("bfAvailability")}</BankText>
          <BankText size="small" color={c.muted}>{updated(bank)}</BankText>
        </View>
        {s.components.length > 1 && <BankChoice options={s.components.map((x) => ({ id: x, label: names.component(x) }))} value={component} onSelect={setComponent} />}
        <View style={[styles.grid, { flexDirection: row }]}>
          {BLOOD_GROUPS.map((g) => {
            const a = availabilityOf(levelAt(bank, component, g));
            const [bg, ink] = a.kind === "ok" ? [c.goodTint, c.openInk] : a.kind === "warn" ? [c.amberTint, c.amberInk] : [c.plainTint, c.text];
            const on = g === group;
            return (
              <Pressable key={g} onPress={() => setGroup(on ? "" : g)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${g}, ${t(a.short)}`} style={[styles.cell, { borderColor: on ? c.maroonInk : c.line, borderWidth: on ? 2 : 1, backgroundColor: c.surface }]}>
                <BankText style={styles.cellGroup} color={c.ink} maxFontSizeMultiplier={1.2}>{groupSign(g)}</BankText>
                <View style={[styles.cellLevel, { backgroundColor: bg }]}>
                  <BankText size="pill" color={ink} style={{ textAlign: "center" }}>{t(a.short)}</BankText>
                </View>
              </Pressable>
            );
          })}
        </View>

        <BankText size="section">{t("bfBeforeYouCome")}</BankText>
        <BankCard>
          {bring("form", t("bfBringForm"))}
          {bring("drop", t("bfBringSample"))}
        </BankCard>

        <BankText size="section">{t("bfPlaceAndHours")}</BankText>
        <BankCard style={{ gap: 4 }}>
          <BankText size="place">{bank.address}</BankText>
          <BankText>{whenOpen}</BankText>
        </BankCard>

        {(s.facilities.length > 0 || s.hospitalBased) && (
          <>
            <BankText size="section">{t("bfMore")}</BankText>
            <BankCard>
              {s.hospitalBased && fact(t("bfInHospital"), s.parentHospital || t("yes"))}
              {s.facilities.length > 0 && fact(t("bfFacilities"), s.facilities.map((f) => names.facility(f)).join(", "))}
            </BankCard>
          </>
        )}

        {data.others.length > 0 && (
          <>
            <BankText size="section">{t("bfOtherBranches")}</BankText>
            <BankCard style={{ gap: 0, paddingVertical: 4 }}>
              {data.others.map((b, i) => (
                <Pressable key={b._id} onPress={() => actions.openBank(b, group, component, units)} accessibilityRole="button" accessibilityLabel={b.name} style={({ pressed }) => [styles.branch, { flexDirection: row, opacity: pressed ? 0.7 : 1, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: c.line }]}>
                  <View style={{ flex: 1 }}>
                    <BankText size="strong">{b.name}</BankText>
                    <BankText size="small">{aside(b)}</BankText>
                  </View>
                  <LineIcon name="next" size={18} color={c.muted} />
                </Pressable>
              ))}
            </BankCard>
          </>
        )}
      </ScrollView>
      <BankFooter>
        {actions.worksAt(bank) ? (
          <BankButton label={t("bfManageStock")} onPress={() => actions.openStock(bank)} />
        ) : (
          <BankButton label={t("brAskForBlood")} kind="primary" icon="drop" onPress={() => actions.ask(bank, { group, component, units, level: group ? levelAt(bank, component, group) : undefined })} />
        )}
      </BankFooter>
      {more && (
        <LifecycleSheet visible onClose={() => setMore(false)} testID="bank-more">
          <BankText size="header">{bank.name}</BankText>
          {others.map((x) => <BankLink key={x.label} label={x.label} onPress={() => { setMore(false); x.open(); }} />)}
        </LifecycleSheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 18, paddingBottom: PAGE_END },
  grid: { flexWrap: "wrap", gap: 8 },
  cell: { width: "22%", flexGrow: 1, borderRadius: 11, overflow: "hidden" },
  cellGroup: { fontFamily: F.display, fontSize: 17, lineHeight: 23, textAlign: "center", paddingTop: 9, paddingBottom: 7 },
  cellLevel: { paddingVertical: 6 },
  branch: { alignItems: "center", gap: 10, minHeight: 56, paddingVertical: 8 },
});
