// import React, { useEffect, useState } from "react";
// import RequireAuth from "../src/components/RequireAuth";
// import {
//   View,
//   Text,
//   ScrollView,
//   Pressable,
//   StyleSheet,
//   TextInput,
//   ActivityIndicator,
// } from "react-native";
// import { useRouter } from "expo-router";
// import * as Location from "expo-location";
// import AppTabBar from "../src/components/AppTabBar";
// import { Card, DetailHeader, SectionLabel } from "../src/components/DesignKit";
// import { MaterialSymbolName } from "../src/theme/materialSymbolPaths";
// import { directoryApi, OrgType } from "../src/api/directory";
// import {
//   useDirectoryCounts,
//   useDirectorySearch,
// } from "../src/hooks/useDirectoryOverview";
// import { addressApi } from "../src/api/address";
// import { useAuth } from "../src/context/AuthContext";
// import { useFeatureFlag } from "../src/context/FeatureFlagContext";
// import { useLanguage } from "../src/context/LanguageContext";
// import { useDesign } from "../src/theme/redesign";
// import { textStyle, inputStyle } from "../src/theme/typography";
// import GradientTile from "../src/components/GradientTile";
// import Icon from "../src/components/Icon";

// const types: OrgType[] = ["bloodbanks", "hospitals", "ambulances", "ngos"];

// function DirectoriesScreen() {
//   const d = useDesign();
//   const { t, isRTL } = useLanguage();
//   const router = useRouter();
//   const { token } = useAuth();
//   const registrationEnabled = useFeatureFlag("directory_registration");
//   const rowDir = isRTL ? "row-reverse" : "row";
//   const align = isRTL ? "right" : "left";

//   const [mineCount, setMineCount] = useState(0);
//   const [city, setCity] = useState<string | null>(null);
//   const [query, setQuery] = useState("");

//   // Non-blocking: the category cards and actions render right away; counts and search
//   // results fill in when (and if) their requests return.
//   const counts = useDirectoryCounts();

//   // Signed-in only: how many listings this person manages, and their city.
//   useEffect(() => {
//     if (!token) return;
//     Promise.all(
//       types.map((ty) =>
//         directoryApi
//           .mine(ty)
//           .then((res) => (res.data.data ?? []).length as number)
//           .catch(() => 0),
//       ),
//     ).then((counts) => setMineCount(counts.reduce((a, b) => a + b, 0)));
//     addressApi
//       .listPage({ limit: 1 }) // primary address comes first
//       .then((res) => {
//         const list = res.data.data ?? [];
//         const primary = list.find((a) => a.isPrimary) ?? list[0];
//         if (primary?.city) setCity(primary.city);
//       })
//       .catch(() => {});
//   }, [token]);

//   // No saved address (guests, or nothing added yet): name the city the phone is
//   // actually in, only if location permission was already granted — this screen
//   // never prompts for it by itself.
//   useEffect(() => {
//     if (city) return;
//     (async () => {
//       try {
//         const perm = await Location.getForegroundPermissionsAsync();
//         if (!perm.granted) return;
//         const pos = await Location.getLastKnownPositionAsync();
//         if (!pos) return;
//         const [place] = await Location.reverseGeocodeAsync(pos.coords);
//         const name = place?.city || place?.subregion || place?.region;
//         if (name) setCity(name);
//       } catch {
//         // keep the generic subtitle
//       }
//     })();
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [token]);

//   const orgLabel = (type: OrgType): string =>
//     ({
//       bloodbanks: t("orgTypeBloodbanks"),
//       hospitals: t("orgTypeHospitals"),
//       ambulances: t("orgTypeAmbulances"),
//       ngos: t("orgTypeNgos"),
//     })[type];

//   const sub = (type: OrgType): string => {
//     if (!counts) return "\u00A0"; // keeps the line height until the count arrives
//     const n = String(counts[type] ?? 0);
//     switch (type) {
//       case "bloodbanks":
//         return t("dirListedBank").replace("{n}", n);
//       case "hospitals":
//         return t("dirListedHospital").replace("{n}", n);
//       case "ambulances":
//         return t("dirListedAmb").replace("{n}", n);
//       default:
//         return t("dirListedNgo").replace("{n}", n);
//     }
//   };

//   const kindOf: Record<OrgType, "red" | "teal" | "amber" | "indigo"> = {
//     bloodbanks: "red",
//     hospitals: "teal",
//     ambulances: "amber",
//     ngos: "indigo",
//   };
//   const tile: Record<
//     OrgType,
//     { icon: React.ReactNode; bg: string; border: string }
//   > = {
//     bloodbanks: {
//       icon: <Icon symbol="bloodtype" size={28} color="#FFFFFF" />,
//       bg: d.redTint,
//       border: d.dark ? d.red + "55" : "#F6DAD7",
//     },
//     hospitals: {
//       icon: <Icon name="medkit-outline" size="large" color="#FFFFFF" />,
//       bg: d.dark ? d.canvasAlt : "#EAF4F3",
//       border: d.dark ? d.border : "#D3E8E6",
//     },
//     ambulances: {
//       icon: <Icon name="location-outline" size="large" color="#FFFFFF" />,
//       bg: d.amberTint,
//       border: d.dark ? d.warnBorder : "#F1E3C4",
//     },
//     ngos: {
//       icon: <Icon symbol="groups" size={28} color="#FFFFFF" />,
//       bg: d.dark ? d.canvasAlt : "#ECEEF6",
//       border: d.dark ? d.border : "#D8DDEE",
//     },
//   };

//   const q = query.trim().toLowerCase();
//   const { results, searching } = useDirectorySearch(query);

//   const chevron = (
//     <View style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}>
//       <Icon symbol="chevronRight" size="medium" tone="secondary" />
//     </View>
//   );

//   return (
//     <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
//       <DetailHeader
//         menu
//         title={t("directoriesLabel")}
//         subtitle={
//           city ? t("dirSubtitleNear").replace("{city}", city) : t("dirSubtitle")
//         }
//         onBack={() => router.back()}
//       />
//       <ScrollView
//         contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
//         keyboardShouldPersistTaps="handled"
//         showsVerticalScrollIndicator={false}
//       >
//         <View
//           style={[
//             styles.search,
//             {
//               flexDirection: rowDir,
//               backgroundColor: d.surface,
//               borderColor: d.border,
//             },
//           ]}
//         >
//           <Icon symbol="search" size="medium" tone="secondary" />
//           <TextInput
//             value={query}
//             onChangeText={setQuery}
//             placeholder={t("dirSearchAll")}
//             placeholderTextColor={d.muted}
//             style={[
//               styles.searchInput,
//               { color: d.ink, textAlign: align },
//               isRTL ? { marginRight: 12 } : { marginLeft: 12 },
//             ]}
//           />
//           {!!query && (
//             <Pressable
//               onPress={() => setQuery("")}
//               hitSlop={8}
//               accessibilityRole="button"
//             >
//               <Icon name="close-circle" size="medium" tone="secondary" />
//             </Pressable>
//           )}
//         </View>

//         {q ? (
//           <Card style={{ overflow: "hidden" }}>
//             {searching && results.length === 0 ? (
//               <View style={{ padding: 16 }}>
//                 <ActivityIndicator color={d.teal} />
//               </View>
//             ) : results.length === 0 ? (
//               <Text
//                 style={{
//                   ...textStyle("body"),
//                   color: d.text2,
//                   padding: 16,
//                   textAlign: align,
//                 }}
//               >
//                 {t("dirNoResults")}
//               </Text>
//             ) : (
//               results.map((r, i) => (
//                 <Pressable
//                   key={r.type + r._id}
//                   onPress={() =>
//                     router.push({
//                       pathname: "/directory/[type]",
//                       params: { type: r.type, q: query.trim() },
//                     })
//                   }
//                   accessibilityRole="button"
//                   style={[
//                     styles.resultRow,
//                     { flexDirection: rowDir },
//                     i > 0 && { borderTopWidth: 1, borderTopColor: d.divider },
//                   ]}
//                 >
//                   <GradientTile kind={kindOf[r.type]} size={38}>
//                     {r.type === "bloodbanks" ? (
//                       <Icon symbol="bloodtype" size="medium" color="#FFFFFF" />
//                     ) : r.type === "hospitals" ? (
//                       <Icon
//                         name="medkit-outline"
//                         size="small"
//                         color="#FFFFFF"
//                       />
//                     ) : r.type === "ambulances" ? (
//                       <Icon
//                         name="location-outline"
//                         size="small"
//                         color="#FFFFFF"
//                       />
//                     ) : (
//                       <Icon symbol="groups" size="medium" color="#FFFFFF" />
//                     )}
//                   </GradientTile>
//                   <View
//                     style={[
//                       { flex: 1 },
//                       isRTL ? { marginRight: 12 } : { marginLeft: 12 },
//                     ]}
//                   >
//                     <Text
//                       numberOfLines={1}
//                       style={[
//                         styles.rowTitle,
//                         { color: d.ink, textAlign: align },
//                       ]}
//                     >
//                       {r.name}
//                     </Text>
//                     <Text
//                       numberOfLines={1}
//                       style={[
//                         styles.rowSub,
//                         { color: d.muted, textAlign: align },
//                       ]}
//                     >
//                       {[orgLabel(r.type), r.address]
//                         .filter(Boolean)
//                         .join(" · ")}
//                     </Text>
//                   </View>
//                   {chevron}
//                 </Pressable>
//               ))
//             )}
//           </Card>
//         ) : (
//           <>
//             {types.map((ty) => (
//               <Pressable
//                 key={ty}
//                 onPress={() =>
//                   router.push({
//                     pathname: "/directory/[type]",
//                     params: { type: ty },
//                   })
//                 }
//                 accessibilityRole="button"
//                 style={({ pressed }) => ({
//                   opacity: pressed ? 0.9 : 1,
//                   marginBottom: 12,
//                 })}
//               >
//                 <Card style={[styles.typeCard, { flexDirection: rowDir }]}>
//                   <GradientTile kind={kindOf[ty]} size={52}>
//                     {tile[ty].icon}
//                   </GradientTile>
//                   <View
//                     style={[
//                       { flex: 1 },
//                       isRTL ? { marginRight: 16 } : { marginLeft: 16 },
//                     ]}
//                   >
//                     <Text
//                       numberOfLines={1}
//                       style={[
//                         styles.typeTitle,
//                         { color: d.ink, textAlign: align },
//                       ]}
//                     >
//                       {orgLabel(ty)}
//                     </Text>
//                     <Text
//                       numberOfLines={1}
//                       style={[
//                         styles.typeSub,
//                         { color: d.muted, textAlign: align },
//                       ]}
//                     >
//                       {sub(ty)}
//                     </Text>
//                   </View>
//                   {chevron}
//                 </Card>
//               </Pressable>
//             ))}

//             <SectionLabel style={{ marginTop: 10, marginBottom: 10 }}>
//               {t("dirForOrgs")}
//             </SectionLabel>
//             <Card style={{ overflow: "hidden" }}>
//               <Pressable
//                 onPress={() => router.push("/my-directories")}
//                 accessibilityRole="button"
//                 style={[styles.orgRow, { flexDirection: rowDir }]}
//               >
//                 <GradientTile kind="teal" size={44}>
//                   <Icon symbol="storefront" size="large" color="#FFFFFF" />
//                 </GradientTile>
//                 <Text
//                   style={[
//                     styles.orgLabel,
//                     { color: d.ink, textAlign: align },
//                     isRTL ? { marginRight: 16 } : { marginLeft: 16 },
//                   ]}
//                 >
//                   {t("dirMyListings")}
//                 </Text>
//                 {mineCount > 0 && (
//                   <Text
//                     style={[
//                       styles.orgCount,
//                       { color: d.muted },
//                       isRTL ? { marginLeft: 10 } : { marginRight: 10 },
//                     ]}
//                   >
//                     {mineCount}
//                   </Text>
//                 )}
//                 {chevron}
//               </Pressable>
//               {registrationEnabled && (
//                 <Pressable
//                   onPress={() => router.push("/register-organization")}
//                   accessibilityRole="button"
//                   style={[
//                     styles.orgRow,
//                     {
//                       flexDirection: rowDir,
//                       borderTopWidth: 1,
//                       borderTopColor: d.divider,
//                     },
//                   ]}
//                 >
//                   <GradientTile kind="amber" size={44}>
//                     <Icon symbol="add" size="large" color="#FFFFFF" />
//                   </GradientTile>
//                   <Text
//                     style={[
//                       styles.orgLabel,
//                       { color: d.ink, textAlign: align },
//                       isRTL ? { marginRight: 16 } : { marginLeft: 16 },
//                     ]}
//                   >
//                     {t("dirRegisterOrg")}
//                   </Text>
//                   {chevron}
//                 </Pressable>
//               )}
//             </Card>
//           </>
//         )}
//       </ScrollView>
//       <AppTabBar
//         focusedName={null}
//         routeNames={["home", "requests", "chats", "alerts", "profile"]}
//         onNavigate={(name) => router.replace(`/(tabs)/${name}` as any)}
//       />
//     </View>
//   );
// }

// const styles = StyleSheet.create({
//   search: {
//     height: 52,
//     borderWidth: 1,
//     borderRadius: 12,
//     paddingHorizontal: 14,
//     alignItems: "center",
//     marginBottom: 14,
//   },
//   searchInput: {
//     flex: 1,
//     height: "100%",
//     ...inputStyle("bodyLarge", "regular"),
//     padding: 0,
//   },
//   typeCard: {
//     alignItems: "center",
//     paddingHorizontal: 14,
//     paddingVertical: 16,
//   },
//   bigTile: {
//     width: 62,
//     height: 62,
//     borderRadius: 14,
//     borderWidth: 1,
//     alignItems: "center",
//     justifyContent: "center",
//   },
//   smallTile: {
//     width: 40,
//     height: 40,
//     borderRadius: 10,
//     borderWidth: 1,
//     alignItems: "center",
//     justifyContent: "center",
//   },
//   typeTitle: { ...textStyle("h3") },
//   typeSub: { ...textStyle("body"), marginTop: 2 },
//   resultRow: {
//     alignItems: "center",
//     paddingHorizontal: 14,
//     paddingVertical: 13,
//   },
//   rowTitle: { ...textStyle("button") },
//   rowSub: { ...textStyle("label", "regular"), marginTop: 1 },
//   orgRow: { alignItems: "center", paddingHorizontal: 16, paddingVertical: 20 },
//   orgLabel: { flex: 1, ...textStyle("h3") },
//   orgCount: { ...textStyle("bodyLarge", "regular") },
// });

// // Authenticated-only route: signed-out visitors are redirected, never shown it.
// export default function Directories() {
//   return (
//     <RequireAuth redirectTo="/guest/directories">
//       <DirectoriesScreen />
//     </RequireAuth>
//   );
// }

import React, { useEffect, useRef, useState } from "react";
import RequireAuth from "../src/components/RequireAuth";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  TextInput,
  ActivityIndicator,
  Animated,
  Easing,
} from "react-native";
import { useRouter } from "expo-router";
import * as Location from "expo-location";
import AppTabBar from "../src/components/AppTabBar";
import { Card, DetailHeader } from "../src/components/DesignKit";
import { directoryApi, OrgType } from "../src/api/directory";
import {
  useDirectoryCounts,
  useDirectorySearch,
} from "../src/hooks/useDirectoryOverview";
import { addressApi } from "../src/api/address";
import { useAuth } from "../src/context/AuthContext";
import { useFeatureFlag } from "../src/context/FeatureFlagContext";
import { useLanguage } from "../src/context/LanguageContext";
import { useDesign } from "../src/theme/redesign";
import { textStyle, inputStyle } from "../src/theme/typography";
import GradientTile from "../src/components/GradientTile";
import Icon from "../src/components/Icon";

const types: OrgType[] = ["bloodbanks", "hospitals", "ambulances", "ngos"];

function DirectoriesScreen() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const router = useRouter();
  const { token } = useAuth();
  const registrationEnabled = useFeatureFlag("directory_registration");
  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";

  const [mineCount, setMineCount] = useState(0);
  const [city, setCity] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  // Counts and search are intentionally non-blocking.
  const counts = useDirectoryCounts();
  const q = query.trim().toLowerCase();
  const { results, searching } = useDirectorySearch(query);

  // Signed-in only: number of listings managed by this user and their city.
  useEffect(() => {
    if (!token) return;

    Promise.all(
      types.map((type) =>
        directoryApi
          .mine(type)
          .then((res) => (res.data.data ?? []).length as number)
          .catch(() => 0),
      ),
    ).then((values) => setMineCount(values.reduce((a, b) => a + b, 0)));

    addressApi
      .listPage({ limit: 1 })
      .then((res) => {
        const list = res.data.data ?? [];
        const primary = list.find((address) => address.isPrimary) ?? list[0];
        if (primary?.city) setCity(primary.city);
      })
      .catch(() => {});
  }, [token]);

  // Use the last known location only when permission was already granted.
  // This screen never requests location permission.
  useEffect(() => {
    if (city) return;

    (async () => {
      try {
        const permission = await Location.getForegroundPermissionsAsync();
        if (!permission.granted) return;

        const position = await Location.getLastKnownPositionAsync();
        if (!position) return;

        const [place] = await Location.reverseGeocodeAsync(position.coords);
        const name = place?.city || place?.subregion || place?.region;
        if (name) setCity(name);
      } catch {
        // Keep the generic subtitle if location lookup is unavailable.
      }
    })();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const orgLabel = (type: OrgType): string =>
    ({
      bloodbanks: t("orgTypeBloodbanks"),
      hospitals: t("orgTypeHospitals"),
      ambulances: t("orgTypeAmbulances"),
      ngos: t("orgTypeNgos"),
    })[type];

  const sub = (type: OrgType): string => {
    if (!counts) return "\u00A0";
    const number = String(counts[type] ?? 0);

    switch (type) {
      case "bloodbanks":
        return t("dirListedBank").replace("{n}", number);
      case "hospitals":
        return t("dirListedHospital").replace("{n}", number);
      case "ambulances":
        return t("dirListedAmb").replace("{n}", number);
      default:
        return t("dirListedNgo").replace("{n}", number);
    }
  };

  const kindOf: Record<OrgType, "red" | "teal" | "amber" | "indigo"> = {
    bloodbanks: "red",
    hospitals: "teal",
    ambulances: "amber",
    ngos: "indigo",
  };

  const categoryAccent: Record<OrgType, string> = {
    bloodbanks: d.dark ? "#F17B83" : "#C83C4B",
    hospitals: d.dark ? "#55B9AE" : "#168C80",
    ambulances: d.dark ? "#E6B45E" : "#D58A2E",
    ngos: d.dark ? "#9A9FE8" : "#6875CF",
  };

  const categoryTile: Record<OrgType, React.ReactNode> = {
    bloodbanks: <Icon symbol="bloodtype" size={30} color="#FFFFFF" />,
    hospitals: <Icon name="medkit-outline" size="large" color="#FFFFFF" />,
    ambulances: <Icon name="location-outline" size="large" color="#FFFFFF" />,
    ngos: <Icon symbol="groups" size={30} color="#FFFFFF" />,
  };

  // Each tile has its own animation value so the grid reveals in a deliberate
  // stagger instead of moving all content as one block.
  const searchEntrance = useRef(new Animated.Value(0)).current;
  const categoryEntrances = useRef(
    types.map(() => new Animated.Value(0)),
  ).current;
  const organizationEntrances = useRef([
    new Animated.Value(0),
    new Animated.Value(0),
  ]).current;

  useEffect(() => {
    const animations = [
      Animated.timing(searchEntrance, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.stagger(
        105,
        [...categoryEntrances, ...organizationEntrances].map((value) =>
          Animated.timing(value, {
            toValue: 1,
            duration: 520,
            easing: Easing.out(Easing.back(1.12)),
            useNativeDriver: true,
          }),
        ),
      ),
    ];

    Animated.sequence(animations).start();

    return () => {
      searchEntrance.stopAnimation();
      categoryEntrances.forEach((value) => value.stopAnimation());
      organizationEntrances.forEach((value) => value.stopAnimation());
    };
  }, [searchEntrance, categoryEntrances, organizationEntrances]);

  const reveal = (value: Animated.Value) => ({
    opacity: value,
    transform: [
      {
        translateY: value.interpolate({
          inputRange: [0, 1],
          outputRange: [22, 0],
        }),
      },
      {
        scale: value.interpolate({
          inputRange: [0, 1],
          outputRange: [0.92, 1],
        }),
      },
    ],
  });

  // Decorative centered heading used by the About screen visual language:
  // fine horizontal rules, small diamond ornaments, and compact typography.
  const sectionHeading = (title: string) => (
    <View style={styles.sectionHeading}>
      <View
        style={[
          styles.headingLine,
          { backgroundColor: d.dark ? "#4D9E94" : "#8CBEB5" },
        ]}
      />
      <Text style={[styles.headingOrnament, { color: d.teal }]}>✦</Text>
      <Text
        style={[styles.sectionHeadingText, { color: d.ink }]}
        numberOfLines={2}
      >
        {title}
      </Text>
      <Text style={[styles.headingOrnament, { color: d.teal }]}>✦</Text>
      <View
        style={[
          styles.headingLine,
          { backgroundColor: d.dark ? "#4D9E94" : "#8CBEB5" },
        ]}
      />
    </View>
  );

  const chevron = (
    <View style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}>
      <Icon symbol="chevronRight" size="medium" tone="secondary" />
    </View>
  );

  const openCategory = (type: OrgType) =>
    router.push({
      pathname: "/directory/[type]",
      params: { type },
    });

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader
        menu
        title={t("directoriesLabel")}
        subtitle={
          city ? t("dirSubtitleNear").replace("{city}", city) : t("dirSubtitle")
        }
        onBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={reveal(searchEntrance)}>
          <View
            style={[
              styles.search,
              {
                flexDirection: rowDir,
                backgroundColor: d.surface,
                borderColor: d.dark ? d.border : "#DCE8E5",
              },
            ]}
          >
            <View
              style={[
                styles.searchIcon,
                { backgroundColor: d.dark ? d.canvasAlt : "#EAF5F2" },
              ]}
            >
              <Icon symbol="search" size="medium" color={d.teal} />
            </View>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t("dirSearchAll")}
              placeholderTextColor={d.muted}
              style={[
                styles.searchInput,
                { color: d.ink, textAlign: align },
                isRTL ? { marginRight: 11 } : { marginLeft: 11 },
              ]}
              returnKeyType="search"
              accessibilityLabel={t("dirSearchAll")}
            />
            {!!query && (
              <Pressable
                onPress={() => setQuery("")}
                hitSlop={9}
                accessibilityRole="button"
                accessibilityLabel={t("cancel")}
                style={styles.clearButton}
              >
                <Icon name="close-circle" size="medium" tone="secondary" />
              </Pressable>
            )}
          </View>
        </Animated.View>

        {q ? (
          <Card style={styles.searchResultsCard}>
            {searching && results.length === 0 ? (
              <View style={styles.searchEmpty}>
                <ActivityIndicator color={d.teal} />
              </View>
            ) : results.length === 0 ? (
              <View style={styles.searchEmpty}>
                <View
                  style={[
                    styles.emptySearchIcon,
                    { backgroundColor: d.dark ? d.canvasAlt : "#EDF4F3" },
                  ]}
                >
                  <Icon symbol="search" size="large" color={d.muted} />
                </View>
                <Text
                  style={[
                    styles.emptySearchText,
                    { color: d.text2, textAlign: "center" },
                  ]}
                >
                  {t("dirNoResults")}
                </Text>
              </View>
            ) : (
              results.map((result, index) => (
                <Pressable
                  key={result.type + result._id}
                  onPress={() =>
                    router.push({
                      pathname: "/directory/[type]",
                      params: { type: result.type, q: query.trim() },
                    })
                  }
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.resultRow,
                    {
                      flexDirection: rowDir,
                      opacity: pressed ? 0.7 : 1,
                    },
                    index > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: d.divider,
                    },
                  ]}
                >
                  <GradientTile kind={kindOf[result.type]} size={44}>
                    {categoryTile[result.type]}
                  </GradientTile>
                  <View
                    style={[
                      styles.resultCopy,
                      isRTL ? { marginRight: 13 } : { marginLeft: 13 },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.resultTitle,
                        { color: d.ink, textAlign: align },
                      ]}
                    >
                      {result.name}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.resultSubtitle,
                        { color: d.muted, textAlign: align },
                      ]}
                    >
                      {[orgLabel(result.type), result.address]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  </View>
                  {chevron}
                </Pressable>
              ))
            )}
          </Card>
        ) : (
          <>
            {sectionHeading(t("directoriesLabel"))}

            <View style={styles.categoryGrid}>
              {types.map((type, index) => (
                <Animated.View
                  key={type}
                  style={[
                    styles.categoryGridItem,
                    reveal(categoryEntrances[index]),
                  ]}
                >
                  <Pressable
                    onPress={() => openCategory(type)}
                    accessibilityRole="button"
                    accessibilityLabel={orgLabel(type)}
                    style={({ pressed }) => [
                      styles.categoryPressable,
                      { opacity: pressed ? 0.82 : 1 },
                    ]}
                  >
                    <Card
                      style={[
                        styles.categoryCard,
                        {
                          backgroundColor: d.surface,
                          borderColor: d.dark ? d.border : "#DDE8E5",
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.categoryAccent,
                          { backgroundColor: categoryAccent[type] },
                        ]}
                      />

                      <View
                        style={[
                          styles.categoryIconHalo,
                          {
                            backgroundColor: d.dark ? d.canvasAlt : "#F0F7F5",
                          },
                        ]}
                      >
                        <GradientTile kind={kindOf[type]} size={66}>
                          {categoryTile[type]}
                        </GradientTile>
                      </View>

                      <Text
                        numberOfLines={2}
                        style={[styles.categoryTitle, { color: d.ink }]}
                      >
                        {orgLabel(type)}
                      </Text>

                      <View
                        style={[
                          styles.listingBadge,
                          {
                            backgroundColor: d.dark ? d.canvasAlt : "#F0F6F4",
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.listingDot,
                            { backgroundColor: categoryAccent[type] },
                          ]}
                        />
                        <Text
                          numberOfLines={1}
                          style={[styles.categorySubtitle, { color: d.text2 }]}
                        >
                          {sub(type)}
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.categoryFooter,
                          {
                            borderTopColor: d.dark ? d.border : "#EDF1EF",
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.categoryArrow,
                            {
                              backgroundColor: d.dark ? d.canvasAlt : "#F5F7F7",
                            },
                          ]}
                        >
                          {chevron}
                        </View>
                      </View>
                    </Card>
                  </Pressable>
                </Animated.View>
              ))}
            </View>

            <View style={styles.organizationSection}>
              {sectionHeading(t("dirForOrgs"))}

              <View style={styles.organizationGrid}>
                <Animated.View
                  style={[
                    styles.organizationGridItem,
                    reveal(organizationEntrances[0]),
                    !registrationEnabled && styles.singleOrganizationItem,
                  ]}
                >
                  <Pressable
                    onPress={() => router.push("/my-directories")}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.organizationPressable,
                      { opacity: pressed ? 0.78 : 1 },
                    ]}
                  >
                    <Card
                      style={[
                        styles.organizationCard,
                        {
                          backgroundColor: d.surface,
                          borderColor: d.dark ? d.border : "#DDE8E5",
                        },
                      ]}
                    >
                      <GradientTile kind="teal" size={54}>
                        <Icon
                          symbol="storefront"
                          size="large"
                          color="#FFFFFF"
                        />
                      </GradientTile>
                      <Text
                        style={[styles.organizationTitle, { color: d.ink }]}
                        numberOfLines={2}
                      >
                        {t("dirMyListings")}
                      </Text>
                      <View
                        style={[
                          styles.organizationCount,
                          { backgroundColor: d.dark ? d.canvasAlt : "#EAF5F2" },
                        ]}
                      >
                        <Text
                          style={[
                            styles.organizationCountText,
                            { color: d.teal },
                          ]}
                        >
                          {mineCount}
                        </Text>
                      </View>
                    </Card>
                  </Pressable>
                </Animated.View>

                {registrationEnabled && (
                  <Animated.View
                    style={[
                      styles.organizationGridItem,
                      reveal(organizationEntrances[1]),
                    ]}
                  >
                    <Pressable
                      onPress={() => router.push("/register-organization")}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.organizationPressable,
                        { opacity: pressed ? 0.78 : 1 },
                      ]}
                    >
                      <Card
                        style={[
                          styles.organizationCard,
                          {
                            backgroundColor: d.surface,
                            borderColor: d.dark ? d.border : "#E8E3D7",
                          },
                        ]}
                      >
                        <GradientTile kind="amber" size={54}>
                          <Icon symbol="add" size="large" color="#FFFFFF" />
                        </GradientTile>
                        <Text
                          style={[styles.organizationTitle, { color: d.ink }]}
                          numberOfLines={2}
                        >
                          {t("dirRegisterOrg")}
                        </Text>
                        <View
                          style={[
                            styles.organizationCount,
                            {
                              backgroundColor: d.dark ? d.canvasAlt : "#FBF4E8",
                            },
                          ]}
                        >
                          <Icon
                            symbol="add"
                            size="small"
                            color={d.dark ? "#E6B45E" : "#C58A32"}
                          />
                        </View>
                      </Card>
                    </Pressable>
                  </Animated.View>
                )}
              </View>
            </View>
          </>
        )}
      </ScrollView>

      {/* <AppTabBar
        focusedName={null}
        routeNames={["home", "requests", "chats", "alerts", "profile"]}
        onNavigate={(name) => router.replace(`/(tabs)/${name}` as any)}
      /> */}
    </View>
  );
}

export default function Directories() {
  return (
    <RequireAuth redirectTo="/guest/directories">
      <DirectoriesScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 15,
    paddingBottom: 100,
  },
  search: {
    minHeight: 60,
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: 11,
    alignItems: "center",
    marginBottom: 17,
    shadowColor: "#173A35",
    shadowOpacity: 0.055,
    shadowRadius: 13,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  searchIcon: {
    width: 39,
    height: 39,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  searchInput: {
    flex: 1,
    minHeight: 54,
    ...inputStyle("body", "regular"),
    padding: 0,
  },
  clearButton: {
    width: 36,
    height: 36,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },

  // Section title closely follows the decorative heading treatment in About Us.
  sectionHeading: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    marginTop: 14,
    marginBottom: 19,
    paddingHorizontal: 1,
  },
  headingLine: {
    flex: 1,
    height: 2,
    borderRadius: 2,
    opacity: 0.95,
  },
  headingOrnament: {
    ...textStyle("body", "bold"),
    fontSize: 19,
    lineHeight: 23,
    marginTop: -1,
  },
  sectionHeadingText: {
    ...textStyle("bodyLarge", "bold"),
    letterSpacing: 0.05,
    textAlign: "center",
    flexShrink: 1,
  },

  // Distinctive two-column vertical category cards.
  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  categoryGridItem: {
    width: "48.2%",
    marginBottom: 14,
  },
  categoryPressable: {
    borderRadius: 25,
  },
  categoryCard: {
    minHeight: 218,
    borderRadius: 25,
    borderWidth: 1,
    paddingTop: 15,
    paddingHorizontal: 11,
    paddingBottom: 10,
    alignItems: "center",
    overflow: "hidden",
    shadowColor: "#163B35",
    shadowOpacity: 0.075,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  categoryAccent: {
    position: "absolute",
    top: 0,
    left: "28%",
    right: "28%",
    height: 4,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  categoryIconHalo: {
    width: 82,
    height: 82,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 3,
    marginBottom: 12,
  },
  categoryTitle: {
    ...textStyle("body", "bold"),
    textAlign: "center",
    minHeight: 40,
    textAlignVertical: "center",
    lineHeight: 21,
    paddingHorizontal: 2,
  },
  listingBadge: {
    maxWidth: "100%",
    minHeight: 27,
    borderRadius: 14,
    paddingHorizontal: 9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 5,
    marginBottom: 11,
  },
  listingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  categorySubtitle: {
    ...textStyle("caption", "medium"),
    flexShrink: 1,
    textAlign: "center",
  },
  categoryFooter: {
    width: "100%",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 9,
    marginTop: "auto",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  categoryArrow: {
    width: 27,
    height: 27,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },

  organizationSection: {
    marginTop: 6,
  },
  organizationGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  organizationGridItem: {
    width: "48.2%",
    marginBottom: 12,
  },
  singleOrganizationItem: {
    width: "100%",
  },
  organizationPressable: {
    borderRadius: 23,
  },
  organizationCard: {
    minHeight: 155,
    borderRadius: 23,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 15,
    gap: 9,
    shadowColor: "#173A35",
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  organizationTitle: {
    ...textStyle("body", "semibold"),
    textAlign: "center",
    minHeight: 22,
  },
  organizationCount: {
    minWidth: 30,
    height: 25,
    borderRadius: 13,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  organizationCountText: {
    ...textStyle("caption", "bold"),
  },

  // Search result presentation remains a compact, readable list.
  searchResultsCard: {
    borderRadius: 23,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#DDE8E5",
  },
  searchEmpty: {
    minHeight: 118,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    gap: 10,
  },
  emptySearchIcon: {
    width: 46,
    height: 46,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  emptySearchText: {
    ...textStyle("bodySmall", "medium"),
  },
  resultRow: {
    minHeight: 74,
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  resultCopy: {
    flex: 1,
    minWidth: 0,
  },
  resultTitle: {
    ...textStyle("body", "semibold"),
  },
  resultSubtitle: {
    ...textStyle("caption", "regular"),
    marginTop: 4,
  },
});
