// Requests screen of the new Request Lifecycle (boards 12–15, UI/UX G): Active /
// History tabs with counts, a chip row with counts (empty chips hidden), a filter
// and sort sheet, then the cards. Chips, counts, the default chip (N-4) and the
// order all come from the server. Shown only while the server answers engine "v2";
// requests made before stay reachable through "Earlier requests".
import React, { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Modal, Pressable, RefreshControl, ScrollView, TextInput, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import AppText from "./AppText";
import AppButton from "./AppButton";
import Chip from "./Chip";
import Icon from "./Icon";
import ScreenLoader from "./ScreenLoader";
import LifecycleCardRow from "./LifecycleCardRow";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import { requestsV2Api, type LcListItem, type LcListPage } from "../api/requests";
import {
  activeFilterCount,
  chipLabelKey,
  DATE_CHOICES,
  eligibilityStrip,
  METHOD_CHOICES,
  methodLabelKey,
  SORT_CHOICES,
  sortLabelKey,
  type DateRange,
} from "../utils/lifecycleListModel";
import LifecycleDateRange from "./LifecycleDateRange";
import SeekerCoachMarks from "./SeekerCoachMarks";
import { useAuth } from "../context/AuthContext";

type Tab = "active" | "history";
type Query = { tab: Tab; chip: string | null; sort: string | null; days: number | null; methods: string[]; range: DateRange; q: string };
const PKT = 5 * 3600 * 1000;
const todayKey = () => new Date(Date.now() + PKT).toISOString().slice(0, 10);
const shortDate = (k: string) => {
  const [, m, d] = k.split("-").map(Number);
  return `${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]}`;
};

export default function LifecycleRequestsView({
  role,
  onShowEarlier,
  initialChip = null,
  initialTab = "active",
}: {
  role: "seeker" | "donor";
  /** Opens the requests made before the new engine (legacy list). */
  onShowEarlier?: () => void;
  initialChip?: string | null;
  initialTab?: Tab;
}) {
  const d = useDesign();
  const router = useRouter();
  const { t, isRTL } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const { user } = useAuth();
  const tabsCoachRef = useRef<View>(null);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [chip, setChip] = useState<string | null>(initialChip);
  const [sort, setSort] = useState<string | null>(null);
  const [days, setDays] = useState<number | null>(null);
  const [methods, setMethods] = useState<string[]>([]);
  const [range, setRange] = useState<DateRange>({ from: null, to: null });
  const [picking, setPicking] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState<LcListPage | null>(null);
  const [items, setItems] = useState<LcListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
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
            {tr(strip.key).replace("{date}", strip.date ? new Date(strip.date).toLocaleDateString() : "")}
          </AppText>
        </View>
      ) : null}

      {/* Search (G.1) */}
      <View style={{ flexDirection: row, alignItems: "center", gap: 8, backgroundColor: d.surface, borderRadius: 12, borderWidth: 1, borderColor: d.border, paddingHorizontal: 12 }}>
        <Icon name="search" size={18} tone="secondary" />
        <TextInput
          testID="lc-search"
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
      {/* Active / History tabs with counts */}
      <View ref={tabsCoachRef} collapsable={false} style={{ flexDirection: row, backgroundColor: d.segment, borderRadius: 12, padding: 4 }}>
        {(["active", "history"] as Tab[]).map((k) => {
          const on = tab === k;
          const count = page ? page.tabs[k] : null;
          return (
            <Pressable
              key={k}
              testID={`lc-tab-${k}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => switchTab(k)}
              style={{ flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: "center", backgroundColor: on ? d.surface : "transparent" }}
            >
              <AppText variant="label" weight={on ? "semibold" : "regular"} style={{ color: on ? d.ink : d.muted }}>
                {tr(k === "active" ? "lc2TabActive" : "lc2TabHistory")}
                {count != null ? ` · ${count}` : ""}
              </AppText>
            </Pressable>
          );
        })}
        <Pressable
          testID="lc-filter"
          accessibilityRole="button"
          accessibilityLabel={tr("lc2Filters")}
          onPress={() => setSheet(true)}
          style={{ paddingHorizontal: 12, justifyContent: "center" }}
        >
          <View>
            <Icon name="options-outline" size={20} tone="secondary" />
            {filters ? (
              <View style={{ position: "absolute", top: -4, right: -6, backgroundColor: d.red, borderRadius: 8, minWidth: 16, paddingHorizontal: 3, alignItems: "center" }}>
                <AppText variant="caption" style={{ color: "#fff", fontSize: 10 }}>{filters}</AppText>
              </View>
            ) : null}
          </View>
        </Pressable>
      </View>

      {/* Chip row: counts, empty chips hidden (G.2) */}
      {page && page.chips.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, flexDirection: row }}>
          {page.chips.map((c) => (
            <Chip key={c.chip} label={`${tr(chipLabelKey(c.chip))} · ${c.count}`} selected={page.chip === c.chip} onPress={() => pickChip(c.chip)} />
          ))}
        </ScrollView>
      ) : null}

      {page ? (
        <AppText variant="caption" style={{ color: d.muted, textAlign: isRTL ? "right" : "left" }}>
          {tr("lc2ShowingSorted").replace("{n}", String(page.total)).replace("{sort}", tr(sortLabelKey(page.sort)))}
        </AppText>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      {loading ? (
        <ScreenLoader />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(x) => x.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 10 }}
          ListHeaderComponent={header}
          renderItem={({ item }) => (
            <LifecycleCardRow card={item} needsYou={item.needsYou} onPress={() => router.push({ pathname: "/lifecycle/card/[cardId]", params: { cardId: item.id } } as any)} />
          )}
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); reload(); }} />}
          ListEmptyComponent={
            <AppText variant="body" style={{ color: d.muted, textAlign: "center", marginTop: 32 }}>
              {tr(failed ? "lc2ListFailed" : search.trim() || filters ? "lc2ListEmptyFiltered" : tab === "active" ? "lc2ListEmptyActive" : "lc2ListEmptyHistory")}
            </AppText>
          }
          ListFooterComponent={
            onShowEarlier ? (
              <Pressable testID="lc-show-earlier" accessibilityRole="button" onPress={onShowEarlier} style={{ paddingVertical: 16, alignItems: "center" }}>
                <AppText variant="label" weight="semibold" style={{ color: d.teal }}>{tr("lc2EarlierRequests")}</AppText>
              </Pressable>
            ) : null
          }
        />
      )}

      {/* Filter and sort sheet (G.4): method, sort, date (Pick dates opens the calendar). */}
      <Modal visible={sheet} transparent animationType="slide" onRequestClose={() => setSheet(false)}>
        <Pressable style={{ flex: 1, backgroundColor: d.scrim }} onPress={() => setSheet(false)} />
        <View style={{ backgroundColor: d.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: "90%" }}>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
          <AppText variant="h3" weight="semibold" style={{ color: d.ink }}>{tr("lc2Filters")}</AppText>
          <AppText variant="label" style={{ color: d.text2 }}>{tr("lc2MethodLabel")}</AppText>
          <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
            {METHOD_CHOICES.map((m) => (
              <Chip
                key={m}
                label={tr(methodLabelKey(m))}
                selected={methods.includes(m)}
                onPress={() => setMethods((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]))}
              />
            ))}
          </View>
          <AppText variant="label" style={{ color: d.text2 }}>{tr("lc2SortBy")}</AppText>
          <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
            {SORT_CHOICES.map((s) => (
              <Chip key={s} label={tr(sortLabelKey(s))} selected={(sort || "needs_action") === s} onPress={() => setSort(s === "needs_action" ? null : s)} />
            ))}
          </View>
          <AppText variant="label" style={{ color: d.text2 }}>{tr("lc2DateLabel")}</AppText>
          <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
            {DATE_CHOICES.map((c) => (
              <Chip key={c.key} label={tr(c.key)} selected={!range.from && !picking && days === c.days} onPress={() => { setDays(c.days); setRange({ from: null, to: null }); setPicking(false); }} />
            ))}
            <Chip
              label={range.from ? `${shortDate(range.from)}${range.to && range.to !== range.from ? ` – ${shortDate(range.to)}` : ""}` : tr("lc2DatePick")}
              selected={picking || !!range.from}
              onPress={() => setPicking(true)}
            />
          </View>
          {picking ? <LifecycleDateRange value={range} onChange={(r) => { setRange(r); setDays(null); }} todayKey={todayKey()} /> : null}
          <View style={{ flexDirection: row, gap: 10, marginTop: 6 }}>
            <View style={{ flex: 1 }}>
              <AppButton
                label={tr("lc2Reset")}
                variant="outline"
                onPress={() => {
                  setSort(null);
                  setDays(null);
                  setMethods([]);
                  setRange({ from: null, to: null });
                  setPicking(false);
                  setSheet(false);
                  reload({ sort: null, days: null, methods: [], range: { from: null, to: null } });
                }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <AppButton label={tr("lc2ShowRequests")} onPress={() => { setSheet(false); setPicking(false); reload({ chip: null }); }} />
            </View>
          </View>
          </ScrollView>
        </View>
      </Modal>
      {/* First-visit guidance for the new Requests screen (J.1, board 22). */}
      <SeekerCoachMarks
        active={!loading && !!page}
        storageKey={`@blood-donation/coach/lc-requests-${role}/${user?.userId ?? "guest"}`}
        steps={[
          { title: tr("lc2CoachRequestsTitle"), description: tr("lc2CoachRequestsBody"), targetRef: tabsCoachRef },
          ...(role === "donor" ? [{ title: tr("lc2CoachAcceptTitle"), description: tr("lc2CoachAcceptBody") }] : []),
        ]}
      />
    </View>
  );
}
