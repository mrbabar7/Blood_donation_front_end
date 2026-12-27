// One blood bank as anyone sees it: what it has, when it is open, how to reach it, what to
// bring, and its other branches.
import React, { useCallback, useState } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Card, DetailHeader, LargeButton, SectionLabel, SmallButton } from "../components/DesignKit";
import Icon from "../components/Icon";
import { useGuestLayout } from "../components/GuestLayout";
import { useDesign } from "../theme/redesign";
import { textStyle } from "../theme/typography";
import { directoryApi, type BloodBankDetails, type PublicBloodBank } from "../api/directory";
import { knownPosition } from "../location/device";
import { formatKm } from "../utils/distance";
import { Chips, useStockText } from "./BloodStockParts";
import { Fact, LoadCard, callNumber, openMap } from "./BloodRequestParts";
import { useOptionNames } from "./BloodBankFields";
import { BLOOD_GROUPS } from "./bloodStock";
import { DAY_TEXT } from "./wizard";
import { useBankActions, useUpdatedText } from "./BloodFinderParts";
import { FINDER_COMPONENT, availabilityOf, hoursText, levelAt, openText } from "./finder";

export default function BloodBankPage() {
  const d = useDesign();
  const { t, align, row, start, isRTL } = useStockText();
  const names = useOptionNames();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const guest = !!useGuestLayout();
  const updated = useUpdatedText();
  const actions = useBankActions();
  const params = useLocalSearchParams<{ id: string; group?: string; component?: string }>();
  const id = String(params.id);
  const [data, setData] = useState<{ bank: BloodBankDetails; others: PublicBloodBank[] } | null>(null);
  const [state, setState] = useState<"loading" | "failed" | "gone">("loading");
  const [group, setGroup] = useState(params.group ? String(params.group) : "");
  const [picked, setComponent] = useState(params.component ? String(params.component) : "");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const at = await knownPosition();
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
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        <DetailHeader title={t("bfBankTitle")} onBack={goBack} />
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
  const line = (icon: "locationOn" | "schedule", text: string) => (
    <View style={[styles.line, { flexDirection: row }]}>
      <Icon symbol={icon} size={20} color={d.garnetInk} />
      <Text style={[styles.body, { color: d.ink, flex: 1, textAlign: align }]}>{text}</Text>
    </View>
  );
  const link = (label: string, onPress: () => void) => <SmallButton label={label} height={42} onPress={onPress} style={{ alignSelf: start, marginTop: 10 }} />;
  const pill = (text: string, ok: boolean) => (
    <View style={[styles.pill, { backgroundColor: ok ? d.okBg : d.track }]}><Text style={[styles.pillText, { color: ok ? d.okText : d.text2 }]}>{text}</Text></View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={bank.name} subtitle={[bank.addressDetails?.city, bank.distanceKm != null ? t("bfKm", { n: formatKm(bank.distanceKm) }) : ""].filter(Boolean).join(" · ") || undefined} onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <View style={[styles.pills, { flexDirection: row }]}>
          {pill(t("bfVerified"), true)}
          {pill(t(hours.key, hours.vars), !!hours.open)}
        </View>
        <Text style={[styles.body, { color: d.text2, textAlign: align, marginBottom: 14 }]}>{t("bfVerifiedNote")}</Text>
        <View style={[styles.buttons, { flexDirection: row }]}>
          {!!bank.phone && <SmallButton label={t("bfCall")} height={48} flex onPress={() => actions.signedIn(() => callNumber(bank.phone))} />}
          <SmallButton label={t("directions")} height={48} flex onPress={() => openMap({ location: bank.location, address: bank.address })} />
        </View>

        <SectionLabel style={styles.section}>{t("bfAvailability")}</SectionLabel>
        <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{updated(bank)}{bank.stockFresh ? "" : `. ${t("bfOldStock")}`}</Text>
        {s.components.length > 1 && <Chips options={s.components.map((c) => ({ id: c, label: names.component(c) }))} value={component} onSelect={setComponent} />}
        <View style={[styles.grid, { flexDirection: row }]}>
          {BLOOD_GROUPS.map((g) => {
            const a = availabilityOf(levelAt(bank, component, g));
            const c = a.kind === "ok" ? { bg: d.okBg, text: d.okText } : a.kind === "warn" ? { bg: d.warnBg, text: d.warnText } : { bg: d.track, text: d.text2 };
            const on = g === group;
            return (
              <Pressable key={g} onPress={() => setGroup(on ? "" : g)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${g}, ${t(a.short)}`} style={[styles.cell, { borderColor: on ? d.garnetInk : d.border, borderWidth: on ? 2 : 1, backgroundColor: d.surface }]}>
                <Text style={[styles.cellGroup, { color: d.ink }]}>{g}</Text>
                <View style={[styles.cellLevel, { backgroundColor: c.bg }]}><Text style={[styles.pillText, { color: c.text }]}>{t(a.short)}</Text></View>
              </Pressable>
            );
          })}
        </View>

        <SectionLabel style={styles.section}>{t("bfBeforeYouCome")}</SectionLabel>
        <Card style={styles.card}>
          {["bfBringForm", "bfBringSample", "bfWaitForAnswer"].map((k) => (
            <View key={k} style={[styles.line, { flexDirection: row }]}>
              <Icon symbol="check" size={18} color={d.garnetInk} />
              <Text style={[styles.body, { color: d.ink, flex: 1, textAlign: align }]}>{t(k)}</Text>
            </View>
          ))}
        </Card>

        <SectionLabel style={styles.section}>{t("bfPlaceAndHours")}</SectionLabel>
        <Card style={styles.card}>
          {line("locationOn", bank.address)}
          {line("schedule", `${days.length === 7 || !days.length ? t("bfEveryDay") : days.map((x) => t(DAY_TEXT[x as keyof typeof DAY_TEXT])).join(", ")} · ${t(week.key, week.vars)}`)}
        </Card>

        {(s.facilities.length > 0 || s.hospitalBased || !!s.secondPhone || !!s.email || !!s.website) && (
          <>
            <SectionLabel style={styles.section}>{t("bfMore")}</SectionLabel>
            <Card style={styles.card}>
              {s.hospitalBased && <Fact label={t("bfInHospital")} value={s.parentHospital || t("yes")} />}
              {s.facilities.length > 0 && <Fact label={t("bfFacilities")} value={s.facilities.map((f) => names.facility(f)).join(", ")} />}
              {!!s.secondPhone && link(s.secondPhone, () => actions.signedIn(() => callNumber(s.secondPhone)))}
              {!!s.email && link(s.email, () => actions.signedIn(() => { Linking.openURL(`mailto:${s.email}`).catch(() => {}); }))}
              {!!s.website && link(t("website"), () => { Linking.openURL(s.website).catch(() => {}); })}
            </Card>
          </>
        )}

        {data.others.length > 0 && (
          <>
            <SectionLabel style={styles.section}>{t("bfOtherBranches")}</SectionLabel>
            <Card style={[styles.card, { paddingVertical: 4 }]}>
              {data.others.map((b, i) => (
                <Pressable key={b._id} onPress={() => actions.openBank(b, group, component)} accessibilityRole="button" style={({ pressed }) => [styles.branch, { flexDirection: row, opacity: pressed ? 0.7 : 1, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: d.divider }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.body, { color: d.ink, textAlign: align }]}>{b.name}</Text>
                    <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{[b.addressDetails?.city, b.distanceKm != null ? t("bfKm", { n: formatKm(b.distanceKm) }) : ""].filter(Boolean).join(" · ")}</Text>
                  </View>
                  <View style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}><Icon symbol="chevronRight" size={20} color={d.muted} /></View>
                </Pressable>
              ))}
            </Card>
          </>
        )}
      </ScrollView>
      <View style={[styles.footer, { backgroundColor: d.surface, borderTopColor: d.border, paddingBottom: Math.max(insets.bottom, 12) }]}>
        {actions.worksAt(bank) ? <LargeButton label={t("bfManageStock")} variant="outline" onPress={() => actions.openStock(bank)} /> : <LargeButton label={group ? t("bfAskFor", { what: `${group} · ${names.component(component)}` }) : t("brAskForBlood")} onPress={() => actions.ask(bank, group, component)} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 32 },
  pills: { flexWrap: "wrap", gap: 8, marginBottom: 10 },
  pill: { borderRadius: 9, paddingHorizontal: 10, paddingVertical: 5 },
  pillText: { ...textStyle("bodySmall", "semibold") },
  body: { ...textStyle("body") },
  meta: { ...textStyle("bodySmall"), marginTop: 2 },
  buttons: { gap: 10 },
  section: { marginTop: 22, marginBottom: 8 },
  grid: { flexWrap: "wrap", gap: 8, marginTop: 14 },
  cell: { width: "22%", flexGrow: 1, borderRadius: 14, overflow: "hidden", alignItems: "center" },
  cellGroup: { ...textStyle("bodyLarge", "bold"), paddingVertical: 9 },
  cellLevel: { alignSelf: "stretch", alignItems: "center", paddingVertical: 6 },
  card: { padding: 16 },
  line: { gap: 12, alignItems: "flex-start", paddingVertical: 6 },
  branch: { alignItems: "center", gap: 10, minHeight: 56, paddingVertical: 8 },
  footer: { borderTopWidth: 1, paddingHorizontal: 20, paddingTop: 12 },
});
