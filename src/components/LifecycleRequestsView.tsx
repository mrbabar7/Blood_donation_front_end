// Requests screen of the new Request Lifecycle (boards 12–15, UI/UX G): Active /
// History tabs with counts, a chip row with counts (empty chips hidden), a filter
// and sort sheet, then the cards. Chips, counts, the default chip (N-4) and the
// order all come from the server. Shown only while the server answers engine "v2";
// requests made before stay reachable through "Earlier requests".
import React, { useCallback, useRef, useState } from "react";
import { FlatList, Modal, Pressable, RefreshControl, ScrollView, View } from "react-native";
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
import { activeFilterCount, chipLabelKey, DATE_CHOICES, SORT_CHOICES, sortLabelKey } from "../utils/lifecycleListModel";

type Tab = "active" | "history";

export default function LifecycleRequestsView({
  role,
  onShowEarlier,
  initialChip = null,
}: {
  role: "seeker" | "donor";
  /** Opens the requests made before the new engine (legacy list). */
  onShowEarlier?: () => void;
  initialChip?: string | null;
}) {
  const d = useDesign();
  const router = useRouter();
  const { t, isRTL } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  const [tab, setTab] = useState<Tab>("active");
  const [chip, setChip] = useState<string | null>(initialChip);
  const [sort, setSort] = useState<string | null>(null);
  const [days, setDays] = useState<number | null>(null);
  const [page, setPage] = useState<LcListPage | null>(null);
  const [items, setItems] = useState<LcListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sheet, setSheet] = useState(false);
  const loadingMore = useRef(false);
  const seq = useRef(0);

  const load = useCallback(
    async (opts: { tab: Tab; chip: string | null; sort: string | null; days: number | null }) => {
      const mine = ++seq.current;
      try {
        const res = await requestsV2Api.listCards({ role, tab: opts.tab, chip: opts.chip, sort: opts.sort, days: opts.days });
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
    [role],
  );

  const reload = (next: Partial<{ tab: Tab; chip: string | null; sort: string | null; days: number | null }> = {}) => {
    const o = { tab, chip, sort, days, ...next };
    load(o);
  };

  useFocusEffect(
    useCallback(() => {
      load({ tab, chip, sort, days });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load]),
  );

  const loadMore = async () => {
    if (!page?.nextCursor || loadingMore.current) return;
    loadingMore.current = true;
    try {
      const res = await requestsV2Api.listCards({ role, tab, chip: page.chip, sort, days, cursor: page.nextCursor });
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
  const filters = activeFilterCount({ sort, days });

  const header = (
    <View style={{ gap: 12, paddingBottom: 8 }}>
      {/* Active / History tabs with counts */}
      <View style={{ flexDirection: row, backgroundColor: d.segment, borderRadius: 12, padding: 4 }}>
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
              {tr(failed ? "lc2ListFailed" : tab === "active" ? "lc2ListEmptyActive" : "lc2ListEmptyHistory")}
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

      {/* Filter and sort sheet (G.4). Method: only Simple is served in Phase 1. */}
      <Modal visible={sheet} transparent animationType="slide" onRequestClose={() => setSheet(false)}>
        <Pressable style={{ flex: 1, backgroundColor: d.scrim }} onPress={() => setSheet(false)} />
        <View style={{ backgroundColor: d.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 14 }}>
          <AppText variant="h3" weight="semibold" style={{ color: d.ink }}>{tr("lc2Filters")}</AppText>
          <AppText variant="label" style={{ color: d.text2 }}>{tr("lc2SortBy")}</AppText>
          <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
            {SORT_CHOICES.map((s) => (
              <Chip key={s} label={tr(sortLabelKey(s))} selected={(sort || "needs_action") === s} onPress={() => setSort(s === "needs_action" ? null : s)} />
            ))}
          </View>
          <AppText variant="label" style={{ color: d.text2 }}>{tr("lc2DateLabel")}</AppText>
          <View style={{ flexDirection: row, flexWrap: "wrap", gap: 8 }}>
            {DATE_CHOICES.map((c) => (
              <Chip key={c.key} label={tr(c.key)} selected={days === c.days} onPress={() => setDays(c.days)} />
            ))}
          </View>
          <View style={{ flexDirection: row, gap: 10, marginTop: 6 }}>
            <View style={{ flex: 1 }}>
              <AppButton label={tr("lc2Reset")} variant="outline" onPress={() => { setSort(null); setDays(null); setSheet(false); reload({ sort: null, days: null }); }} />
            </View>
            <View style={{ flex: 1 }}>
              <AppButton label={tr("lc2ShowRequests")} onPress={() => { setSheet(false); reload(); }} />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
