// Finding blood: choose the group and component, see which verified banks to try, nearest
// first, and ask one of them. Also for visitors without an account, who sign in to ask.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import StickyFooter from "../components/StickyFooter";
import BottomSheet, { SheetTitle } from "../components/BottomSheet";
import { useGuestLayout } from "../components/GuestLayout";
import { ServicesPageBar } from "../components/ServicesTabBar";
import { directoryApi, type PublicBloodBank } from "../api/directory";
import { useRegions } from "../hooks/useRegions";
import { useSearchPlace } from "../hooks/useSearchPlace";
import { areaOf, knownPosition, locateDevice } from "../location/device";
import type { LatLng } from "../location/resolve";
import { choosePlace, chosenPlace } from "../location/searchPlace";
import { F } from "../theme/fonts";
import { inputStyle } from "../theme/typography";
import { formatKm } from "../utils/distance";
import { BankButton, BankCard, BankHeader, BankText, HeaderButton, LineIcon, useBankLook, PAGE_END } from "./BankKit";
import { BagBox, BankChip, BankChoice, BankNote, GroupGrid, UnitStepper } from "./BankParts";
import { useStockText } from "./BloodStockParts";
import PlaceRow from "./PlaceRow";
import { CheckRow, LoadCard, callNumber, useBloodText } from "./BloodRequestParts";
import { COMPONENT_TEXT, useOptionNames } from "./BloodBankFields";
import { BLOOD_GROUPS } from "./bloodStock";
import { MAX_REQUEST_UNITS, unitsFrom } from "./bloodRequests";
import { AvailabilityPill, useBankActions, useUpdatedText } from "./BloodFinderParts";
import { FINDER_COMPONENT, NEAR_KM, availabilityOf, groupSign, nearCount, openText } from "./finder";

const PAGE = 10;
type Page = { banks: PublicBloodBank[]; cursor: string | null; total: number };

export default function BloodFinder() {
  const { c, row, align } = useBankLook();
  const { t } = useStockText();
  const { bags } = useBloodText();
  const names = useOptionNames();
  const router = useRouter();
  const guest = !!useGuestLayout();
  const updated = useUpdatedText();
  const actions = useBankActions();
  const params = useLocalSearchParams<{ group?: string; component?: string; units?: string; q?: string }>();
  const [group, setGroup] = useState((BLOOD_GROUPS as readonly string[]).includes(String(params.group)) ? String(params.group) : "");
  const [component, setComponent] = useState(COMPONENT_TEXT[String(params.component)] ? String(params.component) : FINDER_COMPONENT);
  const [units, setUnits] = useState(unitsFrom(params.units));
  const [openNow, setOpenNow] = useState(false);
  const [query, setQuery] = useState(params.q ? String(params.q) : "");
  const [search, setSearch] = useState(query.trim());
  const [searching, setSearching] = useState(!!query);
  const [sheet, setSheet] = useState<"component" | "units" | "filters" | null>(null);
  const { regions } = useRegions();
  const { place, ready } = useSearchPlace();
  // The phone's own position, for when it is outside the areas we know. Undefined until asked.
  const [here, setHere] = useState<LatLng | null | undefined>(undefined);
  const at = here === undefined || !ready ? undefined : place?.at ?? here;
  const [page, setPage] = useState<Page | null>(null);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState<"idle" | "loading" | "failed">("idle");
  const [refreshing, setRefreshing] = useState(false);
  const wanted = useRef(0);

  // Without any place to search from, ask for the location once.
  useEffect(() => {
    let alive = true;
    (async () => {
      if (chosenPlace() || (await knownPosition())) return null;
      const found = await locateDevice({ ask: "permission" });
      if (!found.ok) return null;
      const spot = { latitude: found.fix.latitude, longitude: found.fix.longitude };
      const area = areaOf(spot, regions);
      if (alive && area) choosePlace({ province: area.province, city: area.city, at: spot });
      return spot;
    })()
      .catch(() => null)
      .then((spot) => alive && setHere(spot));
    return () => {
      alive = false;
    };
    // Once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  const waitingForPlace = at === undefined;
  useEffect(() => {
    if (waitingForPlace) return;
    setPage(null);
    load();
  }, [load, waitingForPlace]);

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

  const close = () => setSheet(null);
  const showAll = () => {
    setGroup("");
    setOpenNow(false);
    setQuery("");
    setSearch("");
  };
  const words = { group: groupSign(group), component: names.component(component).toLowerCase() };
  const near = nearCount(page?.banks ?? []);
  const banks = page?.banks ?? [];

  const header = (
    <View style={{ gap: 16 }}>
      {searching && (
        <View style={[styles.search, { flexDirection: row, backgroundColor: c.surface, borderColor: c.field }]}>
          <LineIcon name="search" size={20} color={c.muted} />
          <TextInput autoFocus={!query} value={query} onChangeText={setQuery} placeholder={t("bfSearch")} accessibilityLabel={t("bfSearch")} placeholderTextColor={c.muted} returnKeyType="search" maxLength={80} style={[styles.searchInput, { color: c.ink, textAlign: align }]} />
          <Pressable onPress={() => { setQuery(""); setSearching(false); }} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("bfClear")}>
            <LineIcon name="close" size={20} color={c.muted} />
          </Pressable>
        </View>
      )}
      <GroupGrid value={group} onChange={setGroup} clearable />
      <View style={[styles.chips, { flexDirection: row }]}>
        {!!group && <BankChip label={names.component(component)} icon="down" on onPress={() => setSheet("component")} />}
        {!!group && <BankChip label={bags(units)} icon="down" on onPress={() => setSheet("units")} />}
        <BankChip label={t(openNow ? "bfFiltersOn" : "bfFilters")} on={openNow} onPress={() => setSheet("filters")} />
      </View>
      <PlaceRow near />
      {banks.length > 0 && <BankText size="section">{t(group ? (page!.total === 1 ? "bfOneToTry" : "bfManyToTry") : page!.total === 1 ? "bfOneListed" : "bfManyListed", { n: page!.total, ...words })}</BankText>}
      {near === 0 && banks.length > 0 && <FarNote title={t("bfNoneNear", { n: NEAR_KM })} body={t("bfFarther")} />}
    </View>
  );

  const renderBank = ({ item: b, index }: { item: PublicBloodBank; index: number }) => {
    const hours = openText(b);
    const mine = actions.worksAt(b);
    const askThem = availabilityOf(b.availability).kind === "off";
    const line = askThem ? t(b.stockUpdatedAt ? "bfNotCounted" : "bfNeverUpdated") : t(units === 1 ? "bfConfirmsOne" : "bfConfirmsMany", { n: units });
    return (
      <View style={{ gap: 16 }}>
        <BankCard>
          <Pressable onPress={() => actions.openBank(b, group, component, units)} accessibilityRole="button" accessibilityLabel={b.name} style={({ pressed }) => ({ gap: 12, opacity: pressed ? 0.8 : 1 })}>
            <View style={[styles.top, { flexDirection: row }]}>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={[styles.name, { flexDirection: row }]}>
                  <BankText size="card" style={{ flexShrink: 1 }}>{b.name}</BankText>
                  <LineIcon name="shield" size={18} color={c.greenInk} />
                </View>
                <BankText numberOfLines={2}>{b.address}</BankText>
              </View>
              {b.distanceKm != null && <BankText size="strong" style={{ fontSize: 16 }}>{t("bfKm", { n: formatKm(b.distanceKm) })}</BankText>}
            </View>
            {!!group && <BagBox group={group} title={names.component(component)} line={line} pill={<AvailabilityPill value={b.availability} />} />}
            <View style={[styles.facts, { flexDirection: row }]}>
              <BankText size="small" color={hours.open ? c.openInk : c.text} style={{ flex: 1, fontFamily: F.sansSemi }}>{t(hours.key, hours.vars)}</BankText>
              <BankText size="small" color={c.muted}>{updated(b)}</BankText>
            </View>
          </Pressable>
          <View style={[styles.facts, { flexDirection: row }]}>
            {mine ? <BankButton label={t("bfManageStock")} onPress={() => actions.openStock(b)} style={{ flex: 1 }} /> : <BankButton label={t("brAskForBlood")} kind="primary" onPress={() => actions.ask(b, { group, component, units, level: b.availability })} style={{ flex: 1 }} />}
            {!!b.phone && <BankButton label={t("bfCall")} kind="plain" icon="phone" onPress={() => actions.signedIn(() => callNumber(b.phone))} />}
          </View>
        </BankCard>
        {index === near - 1 && near < banks.length && <FarNote title={t("bfNoMoreNear", { n: NEAR_KM })} body={t("bfFarther")} />}
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.page }}>
      <BankHeader
        title={t("bfTitle")}
        subtitle={t("bfSubtitle")}
        onBack={() => (router.canGoBack() ? router.back() : router.replace(guest ? "/guest/directories" : "/(tabs)/services"))}
        right={!searching && <HeaderButton icon="search" label={t("bfSearchByName")} onPress={() => setSearching(true)} />}
      />
      <FlatList
        style={{ flex: 1 }}
        data={banks}
        keyExtractor={(b) => b._id}
        renderItem={renderBank}
        ListHeaderComponent={header}
        ListHeaderComponentStyle={{ marginBottom: 16 }}
        ItemSeparatorComponent={Gap}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        onEndReached={more === "idle" ? loadMore : undefined}
        onEndReachedThreshold={0.4}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        ListEmptyComponent={
          !page ? (
            <LoadCard state={failed ? "failed" : "loading"} gone="" failed={t("bfCouldntLoad")} onRetry={load} />
          ) : (
            <FarNote title={t(group ? "bfNoneForGroup" : "bfNoneFound", words)} body={t(group ? "bfNoneForGroupHint" : "bfNoneFoundHint")}>
              {(!!group || openNow || !!search) && <BankButton label={t("bfShowAll")} onPress={showAll} />}
            </FarNote>
          )
        }
        ListFooterComponent={
          <View style={{ gap: 16, marginTop: 16 }}>
            {more === "loading" && <ActivityIndicator color={c.maroonInk} />}
            {more === "failed" && <BankButton label={t("tryAgain")} onPress={loadMore} />}
            {!!page && !page.cursor && !!group && banks.length > 0 && banks.length < 3 && near === banks.length && <FarNote title={t("bfNoMore")} body={t("bfNoMoreHint")} />}
            {!!page && <BankNote icon="phone" text={t("bfNote")} />}
          </View>
        }
      />
      <ServicesPageBar from="services" />

      {sheet && (
        <BottomSheet visible onClose={close} testID="finder-sheet">
          {sheet === "component" && <BankChoice label={t("brWhatNeeded")} options={Object.keys(COMPONENT_TEXT).map((x) => ({ id: x, label: names.component(x) }))} value={component} onSelect={(x) => { setComponent(x); close(); }} />}
          {sheet === "units" && (
            <>
              <SheetTitle>{t("brUnits")}</SheetTitle>
              <UnitStepper value={units} max={MAX_REQUEST_UNITS} onChange={setUnits} />
              <StickyFooter><BankButton label={t("bfDone")} kind="primary" onPress={close} /></StickyFooter>
            </>
          )}
          {sheet === "filters" && (
            <>
              <SheetTitle>{t("bfFilters")}</SheetTitle>
              <CheckRow on={openNow} label={t("bfOpenNow")} onPress={() => setOpenNow((v) => !v)} />
              <StickyFooter><BankButton label={t("bfDone")} kind="primary" onPress={close} /></StickyFooter>
            </>
          )}
        </BottomSheet>
      )}
    </View>
  );
}

const Gap = () => <View style={{ height: 16 }} />;

/** What the list doesn't have, in a dashed box. */
function FarNote({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  const { c } = useBankLook();
  return (
    <View style={[styles.far, { borderColor: c.field }]}>
      <LineIcon name="drop" size={30} color={c.muted} />
      <BankText size="strong" style={{ textAlign: "center" }}>{title}</BankText>
      <BankText style={{ textAlign: "center" }}>{body}</BankText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: PAGE_END },
  search: { alignItems: "center", gap: 10, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, minHeight: 50 },
  searchInput: { ...inputStyle("body", "medium"), flex: 1, minWidth: 0, paddingVertical: 10 },
  chips: { flexWrap: "wrap", gap: 8 },
  top: { gap: 12, alignItems: "flex-start" },
  name: { alignItems: "center", gap: 6 },
  facts: { alignItems: "center", gap: 12 },
  far: { alignItems: "center", gap: 8, borderWidth: 1, borderStyle: "dashed", borderRadius: 16, padding: 20 },
});
