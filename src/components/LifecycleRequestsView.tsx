// Requests screen (boards 12-15, UI/UX G): Active / History tabs with counts, a chip
// row with counts (empty chips hidden), a filter and sort sheet, then the cards. Chips,
// counts, the default chip (N-4) and the order all come from the server. Requests made
// before the Request Lifecycle are in History like any other finished request.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Modal, Pressable, RefreshControl, ScrollView, TextInput, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import AppText from "./AppText";
import LifecycleButton from "./LifecycleButton";
import Chip from "./Chip";
import LifecycleMessage from "./LifecycleMessage";
import { DetailHeader } from "./DesignKit";
import Icon from "./Icon";
import ScreenLoader from "./ScreenLoader";
import LifecycleItemRow from "./LifecycleItemRow";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import { requestsV2Api, type LcListItem, type LcListPage } from "../api/requests";
import {
  activeFilterCount,
  chipLabelKey,
  isCampaignItem,
  DATE_CHOICES,
  eligibilityStrip,
  METHOD_CHOICES,
  methodLabelKey,
  SORT_CHOICES,
  sortLabelKey,
  type DateRange,
} from "../utils/lifecycleListModel";
import type { LcCardView } from "../utils/lifecycleCardModel";
import { dayMonth, lang, pktDate, pktKey } from "../utils/lifecycleTime";
import LifecycleDateRange from "./LifecycleDateRange";
import BloodBankReservations from "./BloodBankReservations";
import { useRequestUpdates } from "../hooks/useRequestUpdates";
import CoachMarks from "./CoachMarks";
import { useCoachScroll } from "../hooks/useCoachScroll";
import { useAuth } from "../context/AuthContext";

type Tab = "active" | "history";
type Query = { tab: Tab; chip: string | null; sort: string | null; days: number | null; methods: string[]; range: DateRange; q: string };
type Draft = Pick<Query, "sort" | "days" | "methods" | "range">;
const NO_DATES: DateRange = { from: null, to: null };

export default function LifecycleRequestsView({
  title,
  role,
  initialChip = null,
  initialTab = "active",
}: {
  title: string;
  role: "seeker" | "donor";
  initialChip?: string | null;
  initialTab?: Tab;
}) {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const l = lang(language);
  const tr = (k: string) => t(k as TranslationKey);
  const { user } = useAuth();
  const tabsCoachRef = useRef<View>(null);
  const needsYouCoachRef = useRef<View>(null);
  const cardCoachRef = useRef<View>(null);
  const historyCoachRef = useRef<View>(null);
  const coachScroll = useCoachScroll();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [chip, setChip] = useState<string | null>(initialChip);
  const [sort, setSort] = useState<string | null>(null);
  const [days, setDays] = useState<number | null>(null);
  const [methods, setMethods] = useState<string[]>([]);
  const [range, setRange] = useState<DateRange>({ from: null, to: null });
  // The sheet edits a draft; "Show n requests" applies it.
  const [draft, setDraft] = useState<Draft>({ sort: null, days: null, methods: [], range: NO_DATES });
  const [matching, setMatching] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);
  const router = useRouter();
  const [searching, setSearching] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState<LcListPage | null>(null);
  const [items, setItems] = useState<LcListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshes, setRefreshes] = useState(0);
  const [failed, setFailed] = useState(false);
  const [sheet, setSheet] = useState(false);
  const loadingMore = useRef(false);
  const seq = useRef(0);

  const params = (o: Query) => ({
    role,
    tab: o.tab,
    chip: o.chip,
    sort: o.sort,
    days: o.range.from ? null : o.days,
    method: o.methods.join(",") || undefined,
    from: o.range.from,
    to: o.range.to || o.range.from,
    q: o.q.trim() || null,
  });
  const load = useCallback(
    async (opts: Query) => {
      const mine = ++seq.current;
      try {
        const res = await requestsV2Api.listCards(params(opts));
        if (mine !== seq.current) return;
        setPage(res.data);
        setItems(res.data.items);
        setFailed(false);
      } catch {
        if (mine === seq.current) setFailed(true);
      } finally {
        if (mine === seq.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [role],
  );

  const current = (): Query => ({ tab, chip, sort, days, methods, range, q: search });
  const reload = (next: Partial<Query> = {}) => load({ ...current(), ...next });

  useFocusEffect(
    useCallback(() => {
      load(current());
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load]),
  );

  useRequestUpdates(() => reload());

  // Search box (G.1): name, city or blood group; sent after a short pause in typing.
  const firstSearch = useRef(true);
  useEffect(() => {
    if (firstSearch.current) {
      firstSearch.current = false;
      return;
    }
    const id = setTimeout(() => reload({ chip: null }), 350);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const loadMore = async () => {
    if (!page?.nextCursor || loadingMore.current) return;
    loadingMore.current = true;
    try {
      const res = await requestsV2Api.listCards({ ...params(current()), chip: page.chip, cursor: page.nextCursor });
      setPage(res.data);
      setItems((prev) => [...prev, ...res.data.items.filter((x) => !prev.some((p) => p.id === x.id))]);
    } catch {
      /* the next scroll retries */
    } finally {
      loadingMore.current = false;
    }
  };

  const openSheet = () => {
    setDraft({ sort, days, methods, range });
    setPicking(false);
    setSheet(true);
  };
  const applyDraft = (x: Draft) => {
    setSort(x.sort);
    setDays(x.days);
    setMethods(x.methods);
    setRange(x.range);
    setSheet(false);
    reload({ ...x, chip: null });
    setChip(null);
  };
  // "Show n requests": how many the draft matches, before it is applied
  useEffect(() => {
    if (!sheet) return;
    let live = true;
    setMatching(null);
    const id = setTimeout(() => {
      requestsV2Api
        .listCards({ ...params({ ...current(), ...draft }), chip: "all", limit: 1 })
        .then((r) => live && setMatching(r.data.total))
        .catch(() => {});
    }, 250);
    return () => {
      live = false;
      clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet, draft]);

  const replaceCard = (c: LcCardView) => {
    setItems((prev) => prev.map((x) => (x.id === c.id && !isCampaignItem(x) ? { ...x, ...c } : x)));
    reload();
  };

  const switchTab = (next: Tab) => {
    if (next === tab) return;
    setTab(next);
    setChip(null);
    setLoading(true);
    reload({ tab: next, chip: null });
  };
  const pickChip = (c: string) => {
    setChip(c);
    reload({ chip: c });
  };

  const row = isRTL ? "row-reverse" : "row";
  const filters = activeFilterCount({ sort, days, method: methods.join(","), from: range.from });
  const strip = role === "donor" ? eligibilityStrip(page?.eligibility) : null;
  const stripColor = strip ? (strip.tone === "ok" ? d.teal : strip.tone === "warn" ? d.amber : d.muted) : d.muted;

  const header = (
    <View style={{ gap: 12, paddingBottom: 8 }}>
      {/* Donor eligibility strip (G.1) */}
      {strip ? (
        <View testID="lc-elig-strip" style={{ flexDirection: row, alignItems: "center", gap: 8, backgroundColor: d.surface, borderRadius: 12, borderWidth: 1, borderColor: d.border, paddingHorizontal: 12, paddingVertical: 8 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: stripColor }} />
          <AppText variant="caption" weight="semibold" style={{ color: d.text2, flex: 1, textAlign: isRTL ? "right" : "left" }}>
            {tr(strip.key).replace("{date}", pktDate(strip.date, l))}
          </AppText>
        </View>
      ) : null}

      {/* Search (G.1) */}
      {searching ? (
      <View style={{ flexDirection: row, alignItems: "center", gap: 8, backgroundColor: d.surface, borderRadius: 12, borderWidth: 1, borderColor: d.border, paddingHorizontal: 12 }}>
        <Icon name="search" size={18} tone="secondary" />
        <TextInput
          testID="lc-search"
          autoFocus
          value={search}
          onChangeText={setSearch}
          placeholder={tr("lc2SearchPlaceholder")}
          placeholderTextColor={d.muted}
          returnKeyType="search"
          maxLength={60}
          style={{ flex: 1, paddingVertical: 10, color: d.ink, textAlign: isRTL ? "right" : "left" }}
        />
        {search ? (
          <Pressable accessibilityRole="button" accessibilityLabel={tr("lc2Clear")} onPress={() => setSearch("")} hitSlop={8}>
            <Icon name="close-circle" size={18} tone="secondary" />
          </Pressable>
        ) : null}
      </View>
      ) : null}
      {/* Active / History tabs with counts */}
      <View ref={tabsCoachRef} collapsable={false} style={{ flexDirection: row, backgroundColor: d.surface, borderWidth: 1, borderColor: d.border, borderRadius: 999, padding: 4 }}>
        {(["active", "history"] as Tab[]).map((k) => {
          const on = tab === k;
          const count = page ? page.tabs[k] : null;
          return (
            <Pressable
              key={k}
              ref={k === "history" ? historyCoachRef : undefined}
              testID={`lc-tab-${k}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => switchTab(k)}
              style={{ flex: 1, minHeight: 40, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: on ? d.teal : "transparent" }}
            >
              <AppText variant="label" weight="bold" style={{ color: on ? d.onTeal : d.text2 }}>
                {tr(k === "active" ? "lc2TabActive" : "lc2TabHistory")}
                {count != null ? ` · ${count}` : ""}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {/* Chip row: counts, empty chips hidden (G.2) */}
      {page && page.chips.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, flexDirection: row }}>
          {page.chips.map((c) => (
            <View key={c.chip} ref={c.chip === "needs_you" ? needsYouCoachRef : undefined} collapsable={false}>
            <CountChip label={tr(chipLabelKey(c.chip))} count={c.count} dot={c.chip === "needs_you"} selected={page.chip === c.chip} onPress={() => pickChip(c.chip)} />
            </View>
          ))}
        </ScrollView>
      ) : null}

      {page && page.total ? (
        <AppText variant="caption" style={{ color: d.muted, textAlign: isRTL ? "right" : "left" }}>
          {tr(page.chip === "needs_you" ? "lc2ShowingNeedYou" : "lc2ShowingSorted").replace("{n}", String(page.total)).replace("{sort}", tr(sortLabelKey(page.sort)))}
        </AppText>
      ) : null}
    </View>
  );

  const roundButton = (testID: string, label: string, onPress: () => void, icon: React.ReactNode, badge = 0) => (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge}` : label}
      onPress={onPress}
      style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: d.surface, borderWidth: 1, borderColor: d.border, alignItems: "center", justifyContent: "center" }}
    >
      {icon}
      {badge ? (
        <View style={{ position: "absolute", top: -3, right: -3, backgroundColor: d.teal, borderRadius: 8, minWidth: 16, paddingHorizontal: 3, alignItems: "center" }}>
          <AppText variant="caption" weight="bold" style={{ color: d.onTeal, fontSize: 10, lineHeight: 16 }}>{badge}</AppText>
        </View>
      ) : null}
    </Pressable>
  );
  const heading = (k: string) => <AppText variant="caption" weight="bold" style={{ color: d.text2, textAlign: isRTL ? "right" : "left" }}>{tr(k)}</AppText>;
  const narrowed = !!search.trim() || !!filters;
  const empty = failed ? (
    <LifecycleMessage testID="lc-list-failed" symbol="error" title={tr("lc2ListFailed")} action={{ label: tr("retryLabel"), onPress: () => { setLoading(true); reload(); } }} />
  ) : narrowed ? (
    <LifecycleMessage symbol="search" title={tr("lc2ListEmptyFiltered")} action={{ label: tr("lc2Clear"), onPress: () => { firstSearch.current = true; setSearch(""); setSearching(false); setSort(null); setDays(null); setMethods([]); setRange(NO_DATES); setChip(null); reload({ q: "", sort: null, days: null, methods: [], range: NO_DATES, chip: null }); } }} />
  ) : tab === "history" ? (
    <LifecycleMessage symbol="history" title={tr("lc2ListEmptyHistory")} body={tr("lc2ListEmptyHistoryBody")} />
  ) : (
    <LifecycleMessage
      symbol="listAlt"
      title={tr("lc2ListEmptyActive")}
      body={tr(role === "seeker" ? "lc2ListEmptyActiveSeeker" : "lc2ListEmptyActiveDonor")}
      action={role === "seeker" ? { label: tr("lc2StartRequest"), onPress: () => router.push("/(tabs)/home" as any) } : undefined}
    />
  );

  return (
    <View style={{ flex: 1 }}>
      <DetailHeader
        title={title}
        menu
        onBack={() => {}}
        right={
          <View style={{ flexDirection: row, gap: 8 }}>
            {roundButton("lc-search-toggle", tr("lc2SearchRequests"), () => { if (searching && search) setSearch(""); setSearching((x) => !x); }, <Icon name={searching ? "close" : "search"} size={18} color={d.ink} />)}
            {roundButton("lc-filter", tr("lc2Filters"), openSheet, <Icon symbol="filterList" size={20} color={d.ink} />, filters)}
          </View>
        }
      />
      {loading ? (
        <ScreenLoader />
      ) : (
        <FlatList
          {...coachScroll.props}
          data={items}
          keyExtractor={(x) => x.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 12 }}
          ListHeaderComponent={header}
          renderItem={({ item, index }) => (
            <View ref={index ? undefined : cardCoachRef} collapsable={false}>
              <LifecycleItemRow item={item} live="full" onCard={replaceCard} onReload={reload} />
            </View>
          )}
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); setRefreshes((n) => n + 1); reload(); }} />}
          ListEmptyComponent={empty}
          ListFooterComponent={
            role === "seeker" ? <BloodBankReservations tab={tab} refreshKey={refreshes} /> : null
          }
        />
      )}

      {/* Filter and sort sheet (board 14): method, sort, date (Pick dates opens the calendar). */}
      <Modal visible={sheet} transparent animationType="slide" onRequestClose={() => setSheet(false)}>
        <Pressable style={{ flex: 1, backgroundColor: d.scrim }} onPress={() => setSheet(false)} />
        <View style={{ backgroundColor: d.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: "90%" }}>
          <View style={{ alignSelf: "center", width: 44, height: 5, borderRadius: 3, backgroundColor: d.dot, marginTop: 10 }} />
          <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
            <View style={{ flexDirection: row, alignItems: "center", justifyContent: "space-between" }}>
              <AppText variant="h3" weight="bold" style={{ color: d.ink }}>{tr("lc2Filters")}</AppText>
              <Pressable testID="lc-filter-reset" accessibilityRole="button" hitSlop={10} onPress={() => { setDraft({ sort: null, days: null, methods: [], range: NO_DATES }); setPicking(false); }}>
                <AppText variant="label" weight="bold" style={{ color: d.teal }}>{tr("lc2Reset")}</AppText>
              </Pressable>
            </View>
            {heading("lc2MethodLabel")}
            <View style={{ flexDirection: row, flexWrap: "wrap" }}>
              {METHOD_CHOICES.map((m) => (
                <Chip
                  key={m}
                  label={tr(methodLabelKey(m))}
                  selected={draft.methods.includes(m)}
                  onPress={() => setDraft((x) => ({ ...x, methods: x.methods.includes(m) ? x.methods.filter((y) => y !== m) : [...x.methods, m] }))}
                />
              ))}
            </View>
            {heading("lc2SortBy")}
            <View style={{ flexDirection: row, flexWrap: "wrap" }}>
              {SORT_CHOICES.map((s) => (
                <Chip key={s} label={tr(sortLabelKey(s))} selected={(draft.sort || "needs_action") === s} onPress={() => setDraft((x) => ({ ...x, sort: s === "needs_action" ? null : s }))} />
              ))}
            </View>
            {heading("lc2DateLabel")}
            <View style={{ flexDirection: row, flexWrap: "wrap" }}>
              {DATE_CHOICES.map((c) => (
                <Chip key={c.key} label={tr(c.key)} selected={!draft.range.from && !picking && draft.days === c.days} onPress={() => { setDraft((x) => ({ ...x, days: c.days, range: NO_DATES })); setPicking(false); }} />
              ))}
              <Chip
                label={draft.range.from ? `${dayMonth(draft.range.from, l)}${draft.range.to && draft.range.to !== draft.range.from ? ` – ${dayMonth(draft.range.to, l)}` : ""}` : tr("lc2DatePick")}
                selected={picking || !!draft.range.from}
                onPress={() => setPicking(true)}
              />
            </View>
            {picking ? <LifecycleDateRange value={draft.range} onChange={(r) => setDraft((x) => ({ ...x, range: r, days: null }))} todayKey={pktKey(Date.now())} /> : null}
          </ScrollView>
          <View style={{ flexDirection: row, gap: 10, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, borderTopWidth: 1, borderTopColor: d.divider }}>
            <LifecycleButton label={tr("cancel")} onPress={() => setSheet(false)} style={{ flex: 1 }} />
            <LifecycleButton
              testID="lc-filter-apply"
              kind="primary"
              label={matching == null ? tr("lc2ShowRequests") : tr("lc2ShowNRequests").replace("{n}", String(matching))}
              onPress={() => applyDraft(draft)}
              style={{ flex: 1.4 }}
            />
          </View>
        </View>
      </Modal>
      {/* First-visit guidance for the Requests screen (J.1, board 22). */}
      <CoachMarks
        active={!loading && !!page && !sheet}
        screen={`lc-requests-${role}`}
        scroller={coachScroll.scroller}
        steps={[
          { title: tr("lc2CoachRequestsTitle"), description: tr("lc2CoachRequestsBody"), target: page?.chips.some((c) => c.chip === "needs_you") ? needsYouCoachRef : tabsCoachRef },
          ...(role === "donor"
            ? [{ title: tr("lc2CoachAcceptTitle"), description: tr("lc2CoachAcceptBody"), ...(items.length ? { target: cardCoachRef } : {}) }]
            : [{ title: tr("lc2CoachDeadlineTitle"), description: tr("lc2CoachDeadlineBody"), target: cardCoachRef }]),
          { title: tr("lc2CoachHistoryTitle"), description: tr("lc2CoachHistoryBody"), target: historyCoachRef },
        ]}
      />
    </View>
  );
}

/** A chip of the status row: label and count; "Needs you" carries a dot (board 12). */
function CountChip({ label, count, dot, selected, onPress }: { label: string; count: number; dot: boolean; selected: boolean; onPress: () => void }) {
  const d = useDesign();
  const { isRTL } = useLanguage();
  const dark = d.dark ? d.teal : "#0F3B32";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${label}, ${count}`}
      onPress={onPress}
      style={{ flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", gap: 6, minHeight: 38, borderRadius: 999, borderWidth: 1, borderColor: selected ? dark : d.border, backgroundColor: selected ? dark : d.surface, paddingHorizontal: 12 }}
    >
      {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: selected ? "#FF8FA3" : d.red }} /> : null}
      <AppText variant="label" weight="bold" style={{ color: selected ? "#FFFFFF" : d.ink }}>{label}</AppText>
      <View style={{ backgroundColor: selected ? "rgba(255,255,255,0.16)" : d.segment, borderRadius: 999, paddingHorizontal: 6 }}>
        <AppText variant="caption" weight="bold" style={{ color: selected ? "#FFFFFF" : d.text2 }}>{count}</AppText>
      </View>
    </Pressable>
  );
}
