import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { heroesApi, type Hero } from "../src/api/heroes";
import AppText from "../src/components/AppText";
import { DetailHeader, LargeButton } from "../src/components/DesignKit";
import HeroPhoto from "../src/components/HeroPhoto";
import Icon from "../src/components/Icon";
import { SettingsCard, SettingsFailed } from "../src/components/SettingsKit";
import Skeleton from "../src/components/Skeleton";
import { useDebouncedCallback } from "../src/hooks/useDebouncedCallback";
import { useChatText } from "../src/i18n/chatTranslations";
import { useDesign } from "../src/theme/redesign";
import { inputStyle } from "../src/theme/typography";

const PAGE_SIZE = 20;

// Our Heroes: admin-managed directory of notable charity, hospitality and
// healthcare personalities. Active heroes only (enforced by the server).
export default function Heroes() {
  const d = useDesign();
  const { t, isRTL } = useChatText();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";

  const [items, setItems] = useState<Hero[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true); // first load / new search
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState<"replace" | "append" | null>(null); // which request to repeat
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");

  const pageRef = useRef(1);
  // Only the latest request may update state (search typing / refresh races).
  const reqId = useRef(0);

  const load = useCallback(
    async (q: string, page: number, mode: "replace" | "append") => {
      const id = ++reqId.current;
      setFailed(null);
      try {
        const res = await heroesApi.list({
          search: q || undefined,
          page,
          limit: PAGE_SIZE,
        });
        if (id !== reqId.current) return;
        const list = res.data.heroes ?? [];
        pageRef.current = page;
        setHasMore(!!res.data.pagination?.hasMore);
        setItems((prev) =>
          mode === "append"
            ? [
                ...prev,
                ...list.filter((h) => !prev.some((p) => p._id === h._id)),
              ]
            : list,
        );
      } catch {
        if (id === reqId.current) setFailed(mode);
      } finally {
        if (id === reqId.current) {
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    setLoading(true);
    setItems([]);
    load(query, 1, "replace");
  }, [query, load]);

  const { debounced: applySearch, cancel: cancelSearch } = useDebouncedCallback(
    (q: string) => setQuery(q.trim()),
    350,
  );
  const onChangeSearch = (v: string) => {
    setInput(v);
    applySearch(v);
  };

  const loadMore = () => {
    setLoadingMore(true);
    load(query, pageRef.current + 1, "append");
  };
  const onEnd = () => {
    if (!loading && !loadingMore && !refreshing && !failed && hasMore) loadMore();
  };

  const onRefresh = () => {
    setRefreshing(true);
    load(query, 1, "replace");
  };

  const retry = () => {
    setLoading(true);
    load(query, 1, "replace");
  };

  const clear = () => {
    cancelSearch();
    setInput("");
    setQuery("");
  };

  const open = (h: Hero) => router.push({ pathname: "/hero-detail", params: { heroId: h._id } });

  let body: React.ReactNode;
  if (loading) {
    body = (
      <View testID="heroes-loading" accessible accessibilityLabel={t("loadingPage")} style={styles.page}>
        <SettingsCard>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={[styles.row, { flexDirection: rowDir, borderBottomColor: d.divider, borderBottomWidth: i === 3 ? 0 : 1 }]}>
              <Skeleton width={60} height={60} radius={16} />
              <View style={{ flex: 1, gap: 9, alignItems: isRTL ? "flex-end" : "flex-start" }}>
                <Skeleton width="55%" height={15} />
                <Skeleton width="80%" height={12} />
              </View>
            </View>
          ))}
        </SettingsCard>
      </View>
    );
  } else if (failed && items.length === 0) {
    body = (
      <View style={styles.page}>
        <SettingsCard>
          <SettingsFailed testID="heroes-failed" title={t("heroesLoadError")} body={t("setLoadFailedBody")} onRetry={retry} />
        </SettingsCard>
      </View>
    );
  } else {
    body = (
      <FlatList
        data={items}
        keyExtractor={(h) => h._id}
        renderItem={({ item, index }) => <HeroRow hero={item} first={index === 0} last={index === items.length - 1} onPress={() => open(item)} />}
        contentContainerStyle={[styles.page, { paddingBottom: 40 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onEndReached={onEnd}
        onEndReachedThreshold={0.4}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={d.teal} colors={[d.teal]} />}
        ListEmptyComponent={
          <View testID={query ? "heroes-no-match" : "heroes-empty"} style={styles.empty}>
            <View style={[styles.emptyTile, { backgroundColor: d.tealTint }]}>
              <Icon symbol={query ? "search" : "groups"} size={30} color={d.teal} />
            </View>
            <AppText variant="h3" style={{ color: d.ink, textAlign: "center" }}>{t(query ? "heroesNoMatch" : "heroesEmpty")}</AppText>
            <AppText variant="body" style={{ color: d.text2, textAlign: "center" }}>{query ? t("noResultsForTemplate").replace("{query}", query) : t("heroesEmptyBody")}</AppText>
            {query ? <LargeButton label={t("chatSearchClear")} variant="outline" onPress={clear} style={{ alignSelf: "stretch", marginTop: 8 }} /> : null}
          </View>
        }
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator style={{ marginVertical: 16 }} color={d.teal} />
          ) : failed ? (
            <View testID="heroes-more-failed" style={{ gap: 10, marginTop: 16 }}>
              <AppText variant="body" style={{ color: d.text2, textAlign: "center" }}>{t("heroesLoadError")}</AppText>
              <LargeButton label={t("profTryAgain")} variant="outline" onPress={failed === "append" ? loadMore : onRefresh} />
            </View>
          ) : null
        }
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <DetailHeader title={t("ourHeroes")} onBack={() => router.back()} />
      <AppText variant="body" style={{ color: d.text2, textAlign: align, marginHorizontal: 16 }}>{t("heroesSubtitle")}</AppText>
      <View style={[styles.search, { flexDirection: rowDir, backgroundColor: d.surface, borderColor: d.border }]}>
        <Icon symbol="search" size={21} color={d.teal} />
        <TextInput
          value={input}
          onChangeText={onChangeSearch}
          placeholder={t("heroesSearchPlaceholder")}
          placeholderTextColor={d.muted}
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel={t("heroesSearchPlaceholder")}
          style={[styles.input, { color: d.ink, textAlign: align }]}
        />
        {input ? (
          <Pressable onPress={clear} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("chatSearchClear")}>
            <Icon name="close-circle" size="medium" color={d.muted} />
          </Pressable>
        ) : null}
      </View>
      {body}
    </View>
  );
}

/** One person. The rows of the list form a single card, so the first and last are rounded. */
function HeroRow({ hero, first, last, onPress }: { hero: Hero; first: boolean; last: boolean; onPress: () => void }) {
  const d = useDesign();
  const { isRTL } = useChatText();
  const align = isRTL ? "right" : "left";
  return (
    <Pressable
      testID={`hero-${hero._id}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[hero.name, hero.address, hero.shortDescription].filter(Boolean).join(", ")}
      style={({ pressed }) => [
        styles.row,
        styles.sides,
        { flexDirection: isRTL ? "row-reverse" : "row", backgroundColor: pressed ? d.canvasAlt : d.surface, borderColor: d.border, borderBottomColor: last ? d.border : d.divider },
        first && styles.first,
        last && styles.last,
      ]}
    >
      <HeroPhoto uri={hero.imageUrl} name={hero.name} iconSize={28} style={styles.photo} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="button" style={{ color: d.ink, textAlign: align }}>{hero.name}</AppText>
        <AppText variant="label" weight="regular" numberOfLines={1} style={{ color: d.muted, textAlign: align }}>{hero.address}</AppText>
        {hero.shortDescription ? <AppText variant="label" weight="regular" numberOfLines={2} style={{ color: d.text2, textAlign: align, marginTop: 2 }}>{hero.shortDescription}</AppText> : null}
      </View>
      <View style={isRTL && { transform: [{ scaleX: -1 }] }}>
        <Icon symbol="chevronRight" size={20} color={d.muted} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 40, flexGrow: 1 },
  search: { alignItems: "center", gap: 10, marginHorizontal: 16, marginTop: 12, marginBottom: 4, minHeight: 52, borderRadius: 26, borderWidth: 1, paddingHorizontal: 17 },
  input: { ...inputStyle("bodyLarge"), flex: 1, minWidth: 0, height: 50, padding: 0 },
  row: { alignItems: "center", gap: 14, minHeight: 88, padding: 14 },
  sides: { borderLeftWidth: 1, borderRightWidth: 1, borderBottomWidth: 1 },
  first: { borderTopWidth: 1, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  last: { borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  photo: { width: 60, height: 60, borderRadius: 16 },
  empty: { alignItems: "center", gap: 8, paddingTop: 56, paddingHorizontal: 12 },
  emptyTile: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", marginBottom: 6 },
});
