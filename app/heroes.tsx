// import React, { useCallback, useEffect, useRef, useState } from "react";
// import { View, Text, FlatList, TextInput, Pressable, StyleSheet, Image, ActivityIndicator, RefreshControl } from "react-native";
// import { useRouter } from "expo-router";
// import { Card, DetailHeader, SmallButton } from "../src/components/DesignKit";
// import Skeleton from "../src/components/Skeleton";
// import Icon from "../src/components/Icon";
// import { heroesApi, Hero } from "../src/api/heroes";
// import { apiError } from "../src/api/client";
// import { useLanguage } from "../src/context/LanguageContext";
// import { useDebouncedCallback } from "../src/hooks/useDebouncedCallback";
// import { useDesign } from "../src/theme/redesign";
// import { textStyle, inputStyle } from "../src/theme/typography";

// const PAGE_SIZE = 20;

// // Our Heroes: admin-managed directory of notable charity, hospitality and
// // healthcare personalities. Active heroes only (enforced by the server).
// export default function Heroes() {
//   const d = useDesign();
//   const { t, isRTL } = useLanguage();
//   const router = useRouter();
//   const rowDir = isRTL ? "row-reverse" : "row";
//   const align = isRTL ? "right" : "left";

//   const [items, setItems] = useState<Hero[]>([]);
//   const [hasMore, setHasMore] = useState(false);
//   const [loading, setLoading] = useState(true); // first load / new search
//   const [loadingMore, setLoadingMore] = useState(false);
//   const [refreshing, setRefreshing] = useState(false);
//   const [error, setError] = useState<string | null>(null);
//   const [input, setInput] = useState("");
//   const [query, setQuery] = useState("");

//   const pageRef = useRef(1);
//   // Only the latest request may update state (search typing / refresh races).
//   const reqId = useRef(0);

//   const load = useCallback(async (q: string, page: number, mode: "replace" | "append") => {
//     const id = ++reqId.current;
//     setError(null);
//     try {
//       const res = await heroesApi.list({ search: q || undefined, page, limit: PAGE_SIZE });
//       if (id !== reqId.current) return;
//       const list = res.data.heroes ?? [];
//       pageRef.current = page;
//       setHasMore(!!res.data.pagination?.hasMore);
//       setItems((prev) => (mode === "append" ? [...prev, ...list.filter((h) => !prev.some((p) => p._id === h._id))] : list));
//     } catch (err) {
//       if (id !== reqId.current) return;
//       setError(apiError(err).message || t("heroesLoadError"));
//     } finally {
//       if (id === reqId.current) {
//         setLoading(false);
//         setLoadingMore(false);
//         setRefreshing(false);
//       }
//     }
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, []);

//   useEffect(() => {
//     setLoading(true);
//     load(query, 1, "replace");
//   }, [query, load]);

//   const { debounced: applySearch } = useDebouncedCallback((q: string) => setQuery(q.trim()), 350);
//   const onChangeSearch = (v: string) => {
//     setInput(v);
//     applySearch(v);
//   };

//   const onEnd = () => {
//     if (loading || loadingMore || refreshing || error || !hasMore) return;
//     setLoadingMore(true);
//     load(query, pageRef.current + 1, "append");
//   };

//   const onRefresh = () => {
//     setRefreshing(true);
//     load(query, 1, "replace");
//   };

//   const retry = () => {
//     setLoading(true);
//     load(query, 1, "replace");
//   };

//   const open = (h: Hero) => router.push({ pathname: "/hero-detail", params: { heroId: h._id } });

//   const renderItem = ({ item }: { item: Hero }) => <HeroCard hero={item} onPress={() => open(item)} />;

//   let body: React.ReactNode;
//   if (loading && !refreshing) {
//     body = (
//       <View style={{ padding: 16 }}>
//         {[0, 1, 2, 3].map((i) => (
//           <Card key={i} style={{ padding: 14, marginBottom: 12, flexDirection: rowDir, alignItems: "center" }}>
//             <Skeleton width={84} height={84} radius={16} />
//             <View style={{ flex: 1, marginHorizontal: 14 }}>
//               <Skeleton width="60%" height={16} />
//               <Skeleton width="85%" height={12} style={{ marginTop: 10 }} />
//               <Skeleton width="95%" height={12} style={{ marginTop: 8 }} />
//             </View>
//           </Card>
//         ))}
//       </View>
//     );
//   } else if (error && items.length === 0) {
//     body = (
//       <View style={styles.center}>
//         <Icon symbol="error" size="large" tone="secondary" />
//         <Text style={[styles.centerTitle, { color: d.ink }]}>{t("heroesLoadError")}</Text>
//         <Text style={[styles.centerSub, { color: d.text2 }]}>{error}</Text>
//         <SmallButton label={t("heroesRetry")} variant="outline" ink height={45} style={{ marginTop: 16, borderRadius: 14 }} onPress={retry} />
//       </View>
//     );
//   } else {
//     body = (
//       <FlatList
//         data={items}
//         keyExtractor={(h) => h._id}
//         renderItem={renderItem}
//         contentContainerStyle={{ padding: 16, paddingBottom: 100, flexGrow: 1 }}
//         showsVerticalScrollIndicator={false}
//         keyboardShouldPersistTaps="handled"
//         keyboardDismissMode="on-drag"
//         onEndReached={onEnd}
//         onEndReachedThreshold={0.4}
//         refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={d.teal} colors={[d.teal]} />}
//         ListEmptyComponent={
//           <View style={styles.center}>
//             <Icon symbol="groups" size="large" tone="secondary" />
//             <Text style={[styles.centerTitle, { color: d.ink }]}>{query ? t("heroesNoMatch") : t("heroesEmpty")}</Text>
//             {!!query && <Text style={[styles.centerSub, { color: d.text2 }]}>{t("noResultsForTemplate").replace("{query}", query)}</Text>}
//           </View>
//         }
//         ListFooterComponent={
//           loadingMore ? (
//             <ActivityIndicator style={{ marginVertical: 16 }} color={d.teal} />
//           ) : error && items.length > 0 ? (
//             <View style={{ alignItems: "center", marginVertical: 12 }}>
//               <Text style={[styles.centerSub, { color: d.text2 }]}>{error}</Text>
//               <SmallButton label={t("heroesRetry")} variant="outline" ink height={40} style={{ marginTop: 10, borderRadius: 14 }} onPress={onEnd} />
//             </View>
//           ) : null
//         }
//       />
//     );
//   }

//   return (
//     <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
//       <DetailHeader title={t("ourHeroes")} subtitle={t("heroesSubtitle")} onBack={() => router.back()} />
//       <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>
//         <View style={[styles.searchRow, { flexDirection: rowDir, backgroundColor: d.surface, borderColor: d.border }]}>
//           <Icon symbol="search" size="medium" tone="secondary" />
//           <TextInput
//             value={input}
//             onChangeText={onChangeSearch}
//             placeholder={t("heroesSearchPlaceholder")}
//             placeholderTextColor={d.muted}
//             autoCorrect={false}
//             returnKeyType="search"
//             accessibilityLabel={t("heroesSearchPlaceholder")}
//             style={[styles.searchInput, { color: d.ink, textAlign: align }, isRTL ? { marginRight: 12 } : { marginLeft: 12 }]}
//           />
//           {!!input && (
//             <Pressable
//               hitSlop={10}
//               accessibilityRole="button"
//               accessibilityLabel="Clear"
//               onPress={() => {
//                 setInput("");
//                 setQuery("");
//               }}
//             >
//               <Icon symbol="close" size="medium" tone="secondary" />
//             </Pressable>
//           )}
//         </View>
//       </View>
//       {body}
//     </View>
//   );
// }

// function HeroCard({ hero, onPress }: { hero: Hero; onPress: () => void }) {
//   const d = useDesign();
//   const { isRTL } = useLanguage();
//   const [imgFailed, setImgFailed] = useState(false);
//   const rowDir = isRTL ? "row-reverse" : "row";
//   const align = isRTL ? "right" : "left";
//   return (
//     <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={hero.name} style={({ pressed }) => ({ opacity: pressed ? 0.92 : 1, marginBottom: 12 })}>
//       <Card style={{ padding: 14, flexDirection: rowDir, alignItems: "center" }}>
//         <View style={[styles.thumb, { backgroundColor: d.canvasAlt }]}>
//           {hero.imageUrl && !imgFailed ? (
//             <Image source={{ uri: hero.imageUrl }} style={StyleSheet.absoluteFillObject} resizeMode="cover" onError={() => setImgFailed(true)} />
//           ) : (
//             <View style={styles.thumbFallback}>
//               <Icon symbol="groups" size="large" tone="secondary" />
//             </View>
//           )}
//         </View>
//         <View style={[{ flex: 1 }, isRTL ? { marginRight: 14, marginLeft: 8 } : { marginLeft: 14, marginRight: 8 }]}>
//           <Text numberOfLines={1} style={[styles.name, { color: d.ink, textAlign: align }]}>
//             {hero.name}
//           </Text>
//           <View style={{ flexDirection: rowDir, alignItems: "center", marginTop: 6 }}>
//             <Icon symbol="locationOn" size="medium" tone="secondary" />
//             <Text numberOfLines={1} style={[styles.meta, { color: d.text2, textAlign: align, flex: 1 }, isRTL ? { marginRight: 8 } : { marginLeft: 8 }]}>
//               {hero.address}
//             </Text>
//           </View>
//           <Text numberOfLines={2} style={[styles.desc, { color: d.text2, textAlign: align }]}>
//             {hero.shortDescription}
//           </Text>
//         </View>
//         <View style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}>
//           <Icon symbol="chevronRight" size="medium" tone="secondary" />
//         </View>
//       </Card>
//     </Pressable>
//   );
// }

// const styles = StyleSheet.create({
//   searchRow: { alignItems: "center", borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, height: 54 },
//   searchInput: { flex: 1, ...inputStyle("bodyLarge", "regular"), paddingVertical: 0 },
//   thumb: { width: 84, height: 84, borderRadius: 16, overflow: "hidden" },
//   thumbFallback: { flex: 1, alignItems: "center", justifyContent: "center" },
//   name: { ...textStyle("bodyLarge", "semibold") },
//   meta: { ...textStyle("label", "regular") },
//   desc: { ...textStyle("label", "regular"), marginTop: 6 },
//   center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32, paddingVertical: 48 },
//   centerTitle: { ...textStyle("bodyLarge", "semibold"), marginTop: 12, textAlign: "center" },
//   centerSub: { ...textStyle("label", "regular"), marginTop: 6, textAlign: "center" },
// });

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TextInput,
  Pressable,
  StyleSheet,
  Image,
  ActivityIndicator,
  RefreshControl,
  Animated,
} from "react-native";
import { useRouter } from "expo-router";
import { Card, DetailHeader, SmallButton } from "../src/components/DesignKit";
import Skeleton from "../src/components/Skeleton";
import Icon from "../src/components/Icon";
import { heroesApi, Hero } from "../src/api/heroes";
import { apiError } from "../src/api/client";
import { useLanguage } from "../src/context/LanguageContext";
import { useDebouncedCallback } from "../src/hooks/useDebouncedCallback";
import { useDesign } from "../src/theme/redesign";
import { textStyle, inputStyle } from "../src/theme/typography";

const PAGE_SIZE = 20;

// Our Heroes: admin-managed directory of notable charity, hospitality and
// healthcare personalities. Active heroes only (enforced by the server).
export default function Heroes() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const router = useRouter();
  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";

  const [items, setItems] = useState<Hero[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true); // first load / new search
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");

  const pageRef = useRef(1);
  // Only the latest request may update state (search typing / refresh races).
  const reqId = useRef(0);

  const load = useCallback(
    async (q: string, page: number, mode: "replace" | "append") => {
      const id = ++reqId.current;
      setError(null);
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
      } catch (err) {
        if (id !== reqId.current) return;
        setError(apiError(err).message || t("heroesLoadError"));
      } finally {
        if (id === reqId.current) {
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
        }
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [],
  );

  useEffect(() => {
    setLoading(true);
    load(query, 1, "replace");
  }, [query, load]);

  const { debounced: applySearch } = useDebouncedCallback(
    (q: string) => setQuery(q.trim()),
    350,
  );
  const onChangeSearch = (v: string) => {
    setInput(v);
    applySearch(v);
  };

  const onEnd = () => {
    if (loading || loadingMore || refreshing || error || !hasMore) return;
    setLoadingMore(true);
    load(query, pageRef.current + 1, "append");
  };

  const onRefresh = () => {
    setRefreshing(true);
    load(query, 1, "replace");
  };

  const retry = () => {
    setLoading(true);
    load(query, 1, "replace");
  };

  const open = (h: Hero) =>
    router.push({ pathname: "/hero-detail", params: { heroId: h._id } });

  const renderItem = ({ item }: { item: Hero }) => (
    <HeroCard hero={item} onPress={() => open(item)} />
  );

  let body: React.ReactNode;
  if (loading && !refreshing) {
    body = (
      <View style={{ padding: 16 }}>
        {[0, 1, 2, 3].map((i) => (
          <Card
            key={i}
            style={{
              padding: 14,
              marginBottom: 12,
              flexDirection: rowDir,
              alignItems: "center",
            }}
          >
            <Skeleton width={84} height={84} radius={16} />
            <View style={{ flex: 1, marginHorizontal: 14 }}>
              <Skeleton width="60%" height={16} />
              <Skeleton width="85%" height={12} style={{ marginTop: 10 }} />
              <Skeleton width="95%" height={12} style={{ marginTop: 8 }} />
            </View>
          </Card>
        ))}
      </View>
    );
  } else if (error && items.length === 0) {
    body = (
      <View style={styles.center}>
        <Icon symbol="error" size="large" tone="secondary" />
        <Text style={[styles.centerTitle, { color: d.ink }]}>
          {t("heroesLoadError")}
        </Text>
        <Text style={[styles.centerSub, { color: d.text2 }]}>{error}</Text>
        <SmallButton
          label={t("heroesRetry")}
          variant="outline"
          ink
          height={45}
          style={{ marginTop: 16, borderRadius: 14 }}
          onPress={retry}
        />
      </View>
    );
  } else {
    body = (
      <FlatList
        data={items}
        keyExtractor={(h) => h._id}
        renderItem={renderItem}
        contentContainerStyle={{ padding: 16, paddingBottom: 100, flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onEndReached={onEnd}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={d.teal}
            colors={[d.teal]}
          />
        }
        ListEmptyComponent={
          <View style={styles.center}>
            <Icon symbol="groups" size="large" tone="secondary" />
            <Text style={[styles.centerTitle, { color: d.ink }]}>
              {query ? t("heroesNoMatch") : t("heroesEmpty")}
            </Text>
            {!!query && (
              <Text style={[styles.centerSub, { color: d.text2 }]}>
                {t("noResultsForTemplate").replace("{query}", query)}
              </Text>
            )}
          </View>
        }
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator style={{ marginVertical: 16 }} color={d.teal} />
          ) : error && items.length > 0 ? (
            <View style={{ alignItems: "center", marginVertical: 12 }}>
              <Text style={[styles.centerSub, { color: d.text2 }]}>
                {error}
              </Text>
              <SmallButton
                label={t("heroesRetry")}
                variant="outline"
                ink
                height={40}
                style={{ marginTop: 10, borderRadius: 14 }}
                onPress={onEnd}
              />
            </View>
          ) : null
        }
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader
        title={t("ourHeroes")}
        subtitle={t("heroesSubtitle")}
        onBack={() => router.back()}
      />
      <View style={{ paddingHorizontal: 16, paddingTop: 13, paddingBottom: 8 }}>
        <View style={styles.introCard}>
          <View
            style={[
              styles.introOrb,
              isRTL
                ? { left: -24, right: undefined }
                : { right: -24, left: undefined },
            ]}
          />
          <View style={{ flexDirection: rowDir, alignItems: "center" }}>
            <View style={styles.introIcon}>
              <Icon symbol="groups" size="large" color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, marginHorizontal: 12 }}>
              <Text style={[styles.introTitle, { textAlign: align }]}>
                {t("ourHeroes")}
              </Text>
              <Text style={[styles.introSubtitle, { textAlign: align }]}>
                {t("heroesSubtitle")}
              </Text>
            </View>
          </View>
        </View>
        <View
          style={[
            styles.searchRow,
            {
              flexDirection: rowDir,
              backgroundColor: d.surface,
              borderColor: d.borderSoft,
            },
          ]}
        >
          <Icon symbol="search" size="medium" tone="secondary" />
          <TextInput
            value={input}
            onChangeText={onChangeSearch}
            placeholder={t("heroesSearchPlaceholder")}
            placeholderTextColor={d.muted}
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel={t("heroesSearchPlaceholder")}
            style={[
              styles.searchInput,
              { color: d.ink, textAlign: align },
              isRTL ? { marginRight: 12 } : { marginLeft: 12 },
            ]}
          />
          {!!input && (
            <Pressable
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Clear"
              onPress={() => {
                setInput("");
                setQuery("");
              }}
            >
              <Icon symbol="close" size="medium" tone="secondary" />
            </Pressable>
          )}
        </View>
      </View>
      {body}
    </View>
  );
}

function HeroCard({ hero, onPress }: { hero: Hero; onPress: () => void }) {
  const d = useDesign();
  const { isRTL, t } = useLanguage();
  const [imgFailed, setImgFailed] = useState(false);
  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const entrance = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(entrance, {
      toValue: 1,
      useNativeDriver: true,
      damping: 19,
      stiffness: 125,
      mass: 0.82,
    }).start();
  }, [entrance]);

  return (
    <Animated.View
      style={{
        opacity: entrance,
        transform: [
          {
            translateY: entrance.interpolate({
              inputRange: [0, 1],
              outputRange: [18, 0],
            }),
          },
        ],
        marginBottom: 15,
      }}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={hero.name}
        style={({ pressed }) => ({
          opacity: pressed ? 0.94 : 1,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        })}
      >
        <View
          style={[
            styles.heroCard,
            { backgroundColor: d.surface, borderColor: d.borderSoft },
          ]}
        >
          <View
            style={[styles.heroCardAccent, isRTL ? { right: 0 } : { left: 0 }]}
          />
          <View style={[styles.heroCardContent, { flexDirection: rowDir }]}>
            <View style={styles.imageFrame}>
              <View
                style={[styles.imageInner, { backgroundColor: d.canvasAlt }]}
              >
                {hero.imageUrl && !imgFailed ? (
                  <Image
                    source={{ uri: hero.imageUrl }}
                    style={StyleSheet.absoluteFillObject}
                    resizeMode="cover"
                    onError={() => setImgFailed(true)}
                    accessibilityLabel={hero.name}
                  />
                ) : (
                  <View style={styles.thumbFallback}>
                    <Icon symbol="groups" size="large" color="#B91C32" />
                    <Text style={styles.imageFallbackLabel}>
                      {t("ourHeroes")}
                    </Text>
                  </View>
                )}
                <View style={styles.imageBottomShade} />
                <View style={styles.imageBadge}>
                  <Icon symbol="verified" size="small" color="#FFFFFF" />
                </View>
              </View>
            </View>

            <View
              style={[
                styles.heroInfo,
                isRTL ? { marginRight: 14 } : { marginLeft: 14 },
              ]}
            >
              <View style={[styles.eyebrowRow, { flexDirection: rowDir }]}>
                <View style={styles.eyebrowDot} />
                <Text style={styles.eyebrowText}>{t("ourHeroes")}</Text>
              </View>
              <Text
                numberOfLines={2}
                style={[styles.heroName, { color: d.ink, textAlign: align }]}
              >
                {hero.name}
              </Text>
              <View style={[styles.locationRow, { flexDirection: rowDir }]}>
                <View style={styles.locationIcon}>
                  <Icon symbol="locationOn" size="small" color="#B91C32" />
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.locationText,
                    { color: d.text2, textAlign: align, flex: 1 },
                    isRTL ? { marginRight: 7 } : { marginLeft: 7 },
                  ]}
                >
                  {hero.address}
                </Text>
              </View>
              <Text
                numberOfLines={2}
                style={[
                  styles.heroDescription,
                  { color: d.text2, textAlign: align },
                ]}
              >
                {hero.shortDescription}
              </Text>
              <View style={[styles.cardFooter, { flexDirection: rowDir }]}>
                <Text style={styles.discoverText}>{t("heroAbout")}</Text>
                <View
                  style={[
                    styles.cardArrow,
                    isRTL ? { transform: [{ scaleX: -1 }] } : undefined,
                  ]}
                >
                  <Icon symbol="chevronRight" size="small" color="#FFFFFF" />
                </View>
              </View>
            </View>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  introCard: {
    backgroundColor: "#B91C32",
    borderRadius: 23,
    padding: 17,
    marginBottom: 13,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  introOrb: {
    position: "absolute",
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 18,
    borderColor: "rgba(255,255,255,0.09)",
    top: -42,
  },
  introIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.17)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    alignItems: "center",
    justifyContent: "center",
  },
  introTitle: { ...textStyle("bodyLarge", "bold"), color: "#FFFFFF" },
  introSubtitle: {
    ...textStyle("label", "regular"),
    color: "rgba(255,255,255,0.86)",
    marginTop: 4,
  },
  searchRow: {
    alignItems: "center",
    borderRadius: 17,
    borderWidth: 1,
    paddingHorizontal: 15,
    height: 55,
    shadowColor: "#172033",
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  searchInput: {
    flex: 1,
    ...inputStyle("bodyLarge", "regular"),
    paddingVertical: 0,
  },
  heroCard: {
    borderRadius: 24,
    borderWidth: 1,
    overflow: "hidden",
    shadowColor: "#4B1020",
    shadowOpacity: 0.075,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 7 },
    elevation: 3,
  },
  heroCardAccent: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: "#B91C32",
    zIndex: 2,
  },
  heroCardContent: { padding: 12, alignItems: "stretch" },
  imageFrame: {
    width: 112,
    minHeight: 142,
    borderRadius: 19,
    padding: 3,
    backgroundColor: "#B91C3215",
  },
  imageInner: { flex: 1, minHeight: 136, borderRadius: 16, overflow: "hidden" },
  imageBottomShade: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 34,
    backgroundColor: "rgba(25, 12, 18, 0.20)",
  },
  imageBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 27,
    height: 27,
    borderRadius: 10,
    backgroundColor: "#B91C32",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.65)",
    alignItems: "center",
    justifyContent: "center",
  },
  thumbFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 5,
  },
  imageFallbackLabel: {
    ...textStyle("caption", "semibold"),
    color: "#B91C32",
    textAlign: "center",
    marginTop: 7,
  },
  heroInfo: {
    flex: 1,
    justifyContent: "center",
    minWidth: 0,
    paddingVertical: 2,
  },
  eyebrowRow: { alignItems: "center", marginBottom: 7 },
  eyebrowDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#B91C32",
    marginHorizontal: 6,
  },
  eyebrowText: {
    ...textStyle("caption", "bold"),
    color: "#B91C32",
    letterSpacing: 0.65,
    textTransform: "uppercase",
  },
  heroName: { ...textStyle("bodyLarge", "bold"), fontSize: 17, lineHeight: 23 },
  locationRow: { alignItems: "center", marginTop: 9 },
  locationIcon: {
    width: 25,
    height: 25,
    borderRadius: 8,
    backgroundColor: "#B91C3210",
    alignItems: "center",
    justifyContent: "center",
  },
  locationText: { ...textStyle("caption", "regular"), lineHeight: 17 },
  heroDescription: {
    ...textStyle("label", "regular"),
    lineHeight: 19,
    marginTop: 8,
  },
  cardFooter: {
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 11,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: "#B91C3218",
  },
  discoverText: { ...textStyle("caption", "bold"), color: "#B91C32" },
  cardArrow: {
    width: 27,
    height: 27,
    borderRadius: 9,
    backgroundColor: "#B91C32",
    alignItems: "center",
    justifyContent: "center",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    paddingVertical: 48,
  },
  centerTitle: {
    ...textStyle("bodyLarge", "semibold"),
    marginTop: 12,
    textAlign: "center",
  },
  centerSub: {
    ...textStyle("label", "regular"),
    marginTop: 6,
    textAlign: "center",
  },
});
