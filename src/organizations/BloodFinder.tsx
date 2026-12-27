// Finding blood: choose the group and component, see which verified banks to try, nearest
// first, and ask one of them. Also for visitors without an account, who sign in to ask.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Card, DetailHeader, SmallButton } from "../components/DesignKit";
import Icon from "../components/Icon";
import { useGuestLayout } from "../components/GuestLayout";
import { useDesign } from "../theme/redesign";
import { inputStyle, textStyle } from "../theme/typography";
import { directoryApi, type PublicBloodBank } from "../api/directory";
import { knownPosition, locateDevice } from "../location/device";
import type { LatLng } from "../location/resolve";
import { chosenPlace } from "../location/searchPlace";
import { formatKm } from "../utils/distance";
import { useStockText } from "./BloodStockParts";
import { LoadCard, callNumber } from "./BloodRequestParts";
import { COMPONENT_TEXT, useOptionNames } from "./BloodBankFields";
import { BLOOD_GROUPS } from "./bloodStock";
import { AvailabilityPill, useBankActions, useUpdatedText } from "./BloodFinderParts";
import { FINDER_COMPONENT, openText } from "./finder";

const PAGE = 10;
type Page = { banks: PublicBloodBank[]; cursor: string | null; total: number };

export default function BloodFinder() {
  const d = useDesign();
  const { t, align, row, start } = useStockText();
  const names = useOptionNames();
  const router = useRouter();
  const guest = !!useGuestLayout();
  const updated = useUpdatedText();
  const actions = useBankActions();
  const params = useLocalSearchParams<{ group?: string; component?: string; q?: string }>();
  const [group, setGroup] = useState((BLOOD_GROUPS as readonly string[]).includes(String(params.group)) ? String(params.group) : "");
  const [component, setComponent] = useState(COMPONENT_TEXT[String(params.component)] ? String(params.component) : FINDER_COMPONENT);
  const [openNow, setOpenNow] = useState(false);
  const [query, setQuery] = useState(params.q ? String(params.q) : "");
  const [search, setSearch] = useState(query.trim());
  // Undefined until we know whether there is a position, so the list isn't loaded twice.
  const [at, setAt] = useState<LatLng | null | undefined>(undefined);
  const [locating, setLocating] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [page, setPage] = useState<Page | null>(null);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState<"idle" | "loading" | "failed">("idle");
  const [refreshing, setRefreshing] = useState(false);
  const wanted = useRef(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      const known = chosenPlace()?.at ?? (await knownPosition());
      if (alive && known) return setAt(known);
      const here = await locateDevice({ ask: "permission" });
      if (alive) setAt(here.ok ? here.fix : null);
    })().catch(() => alive && setAt(null));
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);

  const filter = useMemo(
    () => ({
      limit: PAGE,
      ...(group ? { bloodGroup: group, component } : {}),
      ...(openNow ? { openNow: 1 as const } : {}),
      ...(search ? { search } : {}),
      ...(at ? { lat: at.latitude, lng: at.longitude, sort: "nearest" as const } : {}),
    }),
    [group, component, openNow, search, at],
  );
  const load = useCallback(async () => {
    const mine = ++wanted.current;
    setFailed(false);
    setMore("idle");
    try {
      const r = await directoryApi.bloodBanks(filter);
      if (mine === wanted.current) setPage({ banks: r.data, cursor: r.nextCursor, total: r.total ?? r.data.length });
    } catch {
      if (mine === wanted.current) setFailed(true);
    }
  }, [filter]);
  useEffect(() => {
    if (at === undefined) return;
    setPage(null);
    load();
  }, [load, at]);

  const loadMore = async () => {
    if (!page?.cursor || more === "loading") return;
    const mine = wanted.current;
    setMore("loading");
    try {
      const r = await directoryApi.bloodBanks({ ...filter, cursor: page.cursor });
      if (mine !== wanted.current) return;
      setPage((p) => p && { ...p, cursor: r.nextCursor, banks: [...p.banks, ...r.data.filter((b) => !p.banks.some((x) => x._id === b._id))] });
      setMore("idle");
    } catch {
      if (mine === wanted.current) setMore("failed");
    }
  };
  const locate = async () => {
    setLocating(true);
    const here = await locateDevice({ ask: true });
    setLocating(false);
    setBlocked(!here.ok);
    if (here.ok) setAt(here.fix);
  };

  const what = group ? `${group} · ${names.component(component)}` : "";
  const chip = (label: string, on: boolean, onPress: () => void) => (
    <Pressable key={label} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.chip, { borderColor: on ? d.garnetInk : d.border, backgroundColor: on ? d.garnetTint : d.surface }]}>
      <Text style={[styles.chipText, { color: on ? d.garnetInk : d.text2 }]}>{label}</Text>
    </Pressable>
  );

  const header = (
    <View style={{ paddingBottom: 14 }}>
      <View style={[styles.search, { flexDirection: row, backgroundColor: d.surface, borderColor: d.border }]}>
        <Icon symbol="search" size="medium" tone="secondary" />
        <TextInput value={query} onChangeText={setQuery} placeholder={t("bfSearch")} accessibilityLabel={t("bfSearch")} placeholderTextColor={d.muted} returnKeyType="search" maxLength={80} style={[styles.searchInput, { color: d.ink, textAlign: align }]} />
        {!!query && (
          <Pressable onPress={() => setQuery("")} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("bfClear")}>
            <Icon name="close-circle" size="medium" tone="secondary" />
          </Pressable>
        )}
      </View>

      <Text style={[styles.label, { color: d.ink, textAlign: align }]}>{t("bloodGroupLabel")}</Text>
      <View style={[styles.groups, { flexDirection: row }]}>
        {BLOOD_GROUPS.map((g) => {
          const on = g === group;
          return (
            <Pressable key={g} onPress={() => setGroup(on ? "" : g)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={g} style={[styles.group, { backgroundColor: on ? d.garnet : d.surface, borderColor: on ? d.garnet : d.border }]}>
              <Text style={[styles.groupText, { color: on ? "#FFFFFF" : d.ink }]}>{g}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={[styles.chips, { flexDirection: row }]}>
        {!!group && Object.keys(COMPONENT_TEXT).map((c) => chip(names.component(c), c === component, () => setComponent(c)))}
        {chip(t("bfOpenNow"), openNow, () => setOpenNow((v) => !v))}
      </View>

      {at !== undefined && (
        <View style={[styles.place, { flexDirection: row }]}>
          <Icon symbol="locationOn" size={18} color={d.garnetInk} />
          <Text style={[styles.meta, { color: d.text2, flex: 1, textAlign: align }]}>{t(at ? "bfNearestFirst" : blocked ? "bfNoLocation" : "bfLocationOff")}</Text>
          {!at && <SmallButton label={t("bfUseLocation")} height={36} loading={locating} onPress={locate} />}
        </View>
      )}
      {page && page.banks.length > 0 && (
        <Text accessibilityRole="header" style={[styles.title, { color: d.ink, textAlign: align }]}>
          {t(group ? (page.total === 1 ? "bfOneToTry" : "bfManyToTry") : page.total === 1 ? "bfOneListed" : "bfManyListed", { n: page.total, what })}
        </Text>
      )}
    </View>
  );

  const renderBank = ({ item: b }: { item: PublicBloodBank }) => {
    const hours = openText(b);
    const mine = actions.worksAt(b);
    return (
      <Card style={styles.card}>
        <Pressable onPress={() => actions.openBank(b, group, component)} accessibilityRole="button" accessibilityLabel={b.name} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
          <View style={[styles.top, { flexDirection: row }]}>
            <View style={{ flex: 1 }}>
              <View style={[styles.nameRow, { flexDirection: row }]}>
                <Text style={[styles.name, { color: d.ink, textAlign: align }]}>{b.name}</Text>
                <Icon symbol="verified" size={18} color={d.okIcon} />
              </View>
              <Text style={[styles.meta, { color: d.text2, textAlign: align }]} numberOfLines={2}>{b.address}</Text>
            </View>
            {b.distanceKm != null && <Text style={[styles.km, { color: d.ink }]}>{t("bfKm", { n: formatKm(b.distanceKm) })}</Text>}
          </View>
          {!!group && (
            <View style={[styles.bag, { flexDirection: row, borderColor: d.garnetInk }]}>
              <View style={[styles.bagGroup, { backgroundColor: d.garnet }]}><Text style={styles.bagGroupText}>{group}</Text></View>
              <View style={{ flex: 1, padding: 12 }}>
                <View style={[styles.nameRow, { flexDirection: row, justifyContent: "space-between" }]}>
                  <Text style={[styles.component, { color: d.ink }]}>{names.component(component)}</Text>
                  <AvailabilityPill value={b.availability} />
                </View>
                <Text style={[styles.meta, { color: d.text2, textAlign: align }]}>{updated(b)}</Text>
              </View>
            </View>
          )}
          <View style={[styles.nameRow, { flexDirection: row, justifyContent: "space-between", marginTop: 12 }]}>
            <Text style={[styles.hours, { color: hours.open ? d.okText : d.text2 }]}>{t(hours.key, hours.vars)}</Text>
            <Text style={[styles.hours, { color: d.garnetInk }]}>{t("bfDetails")}</Text>
          </View>
        </Pressable>
        <View style={[styles.buttons, { flexDirection: row }]}>
          {mine ? <SmallButton label={t("bfManageStock")} height={46} flex onPress={() => actions.openStock(b)} /> : <SmallButton label={t("brAskForBlood")} variant="primary" height={46} flex onPress={() => actions.ask(b, group, component)} />}
          {!!b.phone && <SmallButton label={t("bfCall")} height={46} onPress={() => actions.signedIn(() => callNumber(b.phone))} />}
        </View>
      </Card>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("bfTitle")} subtitle={t("bfSubtitle")} onBack={() => (router.canGoBack() ? router.back() : router.replace(guest ? "/guest/directories" : "/(tabs)/services"))} />
      <FlatList
        data={page?.banks ?? []}
        keyExtractor={(b) => b._id}
        renderItem={renderBank}
        ListHeaderComponent={header}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        onEndReached={more === "idle" ? loadMore : undefined}
        onEndReachedThreshold={0.4}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        ListEmptyComponent={
          !page ? (
            <LoadCard state={failed ? "failed" : "loading"} gone="" failed={t("bfCouldntLoad")} onRetry={load} />
          ) : (
            <Card style={styles.card}>
              <Text style={[styles.name, { color: d.ink, textAlign: align }]}>{t(group ? "bfNoneForGroup" : "bfNoneFound", { what })}</Text>
              <Text style={[styles.meta, { color: d.text2, textAlign: align, marginTop: 6 }]}>{t(group ? "bfNoneForGroupHint" : "bfNoneFoundHint")}</Text>
              {(!!group || openNow || !!search) && <SmallButton label={t("bfShowAll")} onPress={() => { setGroup(""); setOpenNow(false); setQuery(""); setSearch(""); }} style={{ marginTop: 14, alignSelf: start }} />}
            </Card>
          )
        }
        ListFooterComponent={
          <>
            {more === "loading" && <ActivityIndicator color={d.garnetInk} style={{ marginVertical: 14 }} />}
            {more === "failed" && <SmallButton label={t("tryAgain")} onPress={loadMore} style={{ alignSelf: "center", marginVertical: 10 }} />}
            {!!page && (
              <View style={[styles.note, { flexDirection: row, backgroundColor: d.infoBg }]}>
                <Icon name="call-outline" size={18} color={d.infoIcon} />
                <Text style={[styles.noteText, { color: d.infoText, textAlign: align }]}>{t("bfNote")}</Text>
              </View>
            )}
          </>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48 },
  search: { alignItems: "center", gap: 10, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, minHeight: 50 },
  searchInput: { ...inputStyle("body"), flex: 1, paddingVertical: 10 },
  label: { ...textStyle("label", "semibold"), marginTop: 16, marginBottom: 8 },
  groups: { flexWrap: "wrap", gap: 8 },
  group: { width: "22%", flexGrow: 1, minHeight: 48, borderWidth: 1, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  groupText: { ...textStyle("bodyLarge", "bold") },
  chips: { flexWrap: "wrap", gap: 8, marginTop: 12 },
  chip: { minHeight: 44, justifyContent: "center", borderWidth: 1, borderRadius: 14, paddingHorizontal: 14 },
  chipText: { ...textStyle("label", "semibold") },
  place: { alignItems: "center", gap: 8, marginTop: 14 },
  title: { ...textStyle("h3"), marginTop: 14 },
  card: { marginBottom: 14, padding: 16 },
  top: { gap: 12, alignItems: "flex-start" },
  nameRow: { alignItems: "center", gap: 6 },
  name: { ...textStyle("bodyLarge", "bold"), flexShrink: 1 },
  km: { ...textStyle("bodyLarge", "bold") },
  meta: { ...textStyle("bodySmall"), marginTop: 2 },
  bag: { borderWidth: 1, borderRadius: 12, overflow: "hidden", marginTop: 12 },
  bagGroup: { width: 72, alignItems: "center", justifyContent: "center" },
  bagGroupText: { ...textStyle("h2"), color: "#FFFFFF" },
  component: { ...textStyle("label", "semibold"), flexShrink: 1 },
  hours: { ...textStyle("bodySmall", "semibold") },
  buttons: { gap: 10, marginTop: 14 },
  note: { gap: 10, borderRadius: 14, padding: 14, marginTop: 2 },
  noteText: { ...textStyle("bodySmall"), flex: 1 },
});
