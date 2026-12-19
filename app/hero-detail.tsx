// import React, { useCallback, useEffect, useState } from "react";
// import {
//   View,
//   Text,
//   ScrollView,
//   Pressable,
//   StyleSheet,
//   Image,
//   Linking,
//   Share,
//   useWindowDimensions,
// } from "react-native";
// import { useLocalSearchParams, useRouter } from "expo-router";
// import {
//   DetailHeader,
//   LargeButton,
//   SectionLabel,
//   Card,
//   SmallButton,
// } from "../src/components/DesignKit";
// import ScreenLoader from "../src/components/ScreenLoader";
// import Icon from "../src/components/Icon";
// import { heroesApi, Hero } from "../src/api/heroes";
// import { apiError } from "../src/api/client";
// import { useLanguage } from "../src/context/LanguageContext";
// import { useAlert } from "../src/context/AlertContext";
// import { useDesign } from "../src/theme/redesign";
// import { textStyle } from "../src/theme/typography";

// const BANNER_HEIGHT = 280; // spec: 250-300 px

// // A dialable number: optional leading +, 7-15 digits. Mirrors the server's check.
// function dialable(raw?: string | null): string | null {
//   const s = String(raw ?? "").trim();
//   if (!s) return null;
//   const digits = s.replace(/\D/g, "");
//   if (digits.length < 7 || digits.length > 15) return null;
//   return (s.startsWith("+") ? "+" : "") + digits;
// }

// export default function HeroDetail() {
//   const d = useDesign();
//   const { t, isRTL } = useLanguage();
//   const alert = useAlert();
//   const router = useRouter();
//   const { width } = useWindowDimensions();
//   const { heroId } = useLocalSearchParams<{ heroId?: string }>();
//   const id = Array.isArray(heroId) ? heroId[0] : heroId;

//   const [hero, setHero] = useState<Hero | null>(null);
//   const [loading, setLoading] = useState(true);
//   const [error, setError] = useState<{
//     message: string;
//     notFound: boolean;
//   } | null>(null);
//   const [imgFailed, setImgFailed] = useState(false);
//   const rowDir = isRTL ? "row-reverse" : "row";
//   const align = isRTL ? "right" : "left";

//   const load = useCallback(async () => {
//     if (!id) {
//       setError({ message: t("heroNotFound"), notFound: true });
//       setLoading(false);
//       return;
//     }
//     setLoading(true);
//     setError(null);
//     try {
//       const res = await heroesApi.get(id);
//       setHero(res.data.hero);
//       setImgFailed(false);
//     } catch (err: any) {
//       const status = err?.response?.status;
//       setError({
//         message:
//           status === 404 || status === 400
//             ? t("heroNotFound")
//             : apiError(err).message || t("heroLoadError"),
//         notFound: status === 404 || status === 400,
//       });
//     } finally {
//       setLoading(false);
//     }
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [id]);

//   useEffect(() => {
//     load();
//   }, [load]);

//   const phone = dialable(hero?.contact);

//   const callNow = async () => {
//     if (!phone) return;
//     try {
//       await Linking.openURL(`tel:${phone}`);
//     } catch {
//       alert(t("errorTitle"), t("heroCallFailed"));
//     }
//   };

//   const share = () => {
//     if (!hero) return;
//     Share.share({
//       title: hero.name,
//       message: `${hero.name}\n${hero.address}\n\n${hero.shortDescription}`,
//     }).catch(() => {});
//   };

//   const header = (
//     <DetailHeader
//       title={hero?.name ?? t("ourHeroes")}
//       onBack={() => router.back()}
//       right={
//         hero ? (
//           <Pressable
//             onPress={share}
//             hitSlop={10}
//             accessibilityRole="button"
//             accessibilityLabel={t("heroShare")}
//           >
//             <Icon name="share-outline" size="medium" tone="primary" />
//           </Pressable>
//         ) : undefined
//       }
//     />
//   );

//   if (loading) {
//     return (
//       <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
//         {header}
//         <ScreenLoader />
//       </View>
//     );
//   }

//   if (error || !hero) {
//     return (
//       <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
//         {header}
//         <View style={styles.center}>
//           <Icon symbol="error" size="large" tone="secondary" />
//           <Text style={[styles.centerTitle, { color: d.ink }]}>
//             {error?.notFound ? t("heroNotFound") : t("heroLoadError")}
//           </Text>
//           {!error?.notFound && !!error?.message && (
//             <Text style={[styles.centerSub, { color: d.text2 }]}>
//               {error.message}
//             </Text>
//           )}
//           {!error?.notFound && (
//             <SmallButton
//               label={t("heroesRetry")}
//               variant="outline"
//               ink
//               height={45}
//               style={{ marginTop: 16, borderRadius: 14 }}
//               onPress={load}
//             />
//           )}
//           <SmallButton
//             label={t("heroBackToList")}
//             variant="outline"
//             ink
//             height={45}
//             style={{ marginTop: 10, borderRadius: 14 }}
//             onPress={() => router.back()}
//           />
//         </View>
//       </View>
//     );
//   }

//   return (
//     <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
//       {header}
//       <ScrollView
//         contentContainerStyle={{ paddingBottom: phone ? 120 : 100 }}
//         showsVerticalScrollIndicator={false}
//       >
//         <View
//           style={{ width, height: BANNER_HEIGHT, backgroundColor: d.surface }}
//         >
//           {hero.imageUrl && !imgFailed ? (
//             <Image
//               source={{ uri: hero.imageUrl }}
//               style={StyleSheet.absoluteFillObject}
//               resizeMode="cover"
//               onError={() => setImgFailed(true)}
//               accessibilityLabel={hero.name}
//             />
//           ) : (
//             <View style={styles.bannerFallback}>
//               <Icon symbol="groups" size="large" tone="secondary" />
//             </View>
//           )}
//         </View>

//         <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
//           <Text style={[styles.name, { color: d.ink, textAlign: align }]}>
//             {hero.name}
//           </Text>
//           <View
//             style={{
//               flexDirection: rowDir,
//               alignItems: "flex-start",
//               marginTop: 10,
//             }}
//           >
//             <Icon symbol="locationOn" size="medium" tone="secondary" />
//             <Text
//               style={[
//                 styles.meta,
//                 { color: d.text2, textAlign: align, flex: 1 },
//                 isRTL ? { marginRight: 10 } : { marginLeft: 10 },
//               ]}
//             >
//               {hero.address}
//             </Text>
//           </View>
//           {!!phone && (
//             <Pressable
//               onPress={callNow}
//               accessibilityRole="button"
//               accessibilityLabel={`${t("heroContactNow")} ${hero.contact}`}
//               style={{
//                 flexDirection: rowDir,
//                 alignItems: "center",
//                 marginTop: 10,
//               }}
//             >
//               <Icon symbol="phone" size="medium" tone="active" />
//               <Text
//                 style={[
//                   styles.meta,
//                   { color: d.teal, textAlign: align },
//                   isRTL ? { marginRight: 10 } : { marginLeft: 10 },
//                 ]}
//               >
//                 {hero.contact}
//               </Text>
//             </Pressable>
//           )}

//           <SectionLabel style={{ marginTop: 22 }}>
//             {t("heroAbout")}
//           </SectionLabel>
//           <Card style={{ padding: 16, marginTop: 5 }}>
//             <Text style={[styles.body, { color: d.ink, textAlign: align }]}>
//               {hero.fullDescription}
//             </Text>
//           </Card>

//           {hero.specialties?.length > 0 && (
//             <>
//               <SectionLabel style={{ marginTop: 18 }}>
//                 {t("heroSpecialties")}
//               </SectionLabel>
//               <View
//                 style={{
//                   flexDirection: rowDir,
//                   flexWrap: "wrap",
//                   marginTop: 8,
//                 }}
//               >
//                 {hero.specialties.map((s) => (
//                   <View
//                     key={s}
//                     style={[
//                       styles.chip,
//                       {
//                         backgroundColor: d.tealTint,
//                         borderColor: d.teal + "33",
//                       },
//                       isRTL ? { marginLeft: 8 } : { marginRight: 8 },
//                     ]}
//                   >
//                     <Text style={[styles.chipText, { color: d.teal }]}>
//                       {s}
//                     </Text>
//                   </View>
//                 ))}
//               </View>
//             </>
//           )}

//           {hero.activities?.length > 0 && (
//             <>
//               <SectionLabel style={{ marginTop: 18 }}>
//                 {t("heroActivities")}
//               </SectionLabel>
//               <Card style={{ padding: 16, marginTop: 5 }}>
//                 {hero.activities.map((a, i) => (
//                   <View
//                     key={`${i}-${a}`}
//                     style={{
//                       flexDirection: rowDir,
//                       alignItems: "flex-start",
//                       marginTop: i === 0 ? 0 : 10,
//                     }}
//                   >
//                     <View
//                       style={[
//                         styles.dot,
//                         { backgroundColor: d.teal },
//                         isRTL ? { marginLeft: 12 } : { marginRight: 12 },
//                       ]}
//                     />
//                     <Text
//                       style={[
//                         styles.body,
//                         { color: d.ink, textAlign: align, flex: 1 },
//                       ]}
//                     >
//                       {a}
//                     </Text>
//                   </View>
//                 ))}
//               </Card>
//             </>
//           )}
//           {!!phone && (
//             <View style={[styles.cta]}>
//               <LargeButton
//                 label={t("heroContactNow")}
//                 onPress={callNow}
//                 icon={<Icon symbol="phone" size="medium" color="#FFFFFF" />}
//               />
//             </View>
//           )}
//         </View>
//       </ScrollView>

//       {/* {!!phone && (
//         <View
//           style={[
//             styles.cta,
//             { backgroundColor: d.surface, borderTopColor: d.borderSoft },
//           ]}
//         >
//           <LargeButton
//             label={t("heroContactNow")}
//             onPress={callNow}
//             icon={<Icon symbol="phone" size="medium" color="#FFFFFF" />}
//           />
//         </View>
//       )} */}
//     </View>
//   );
// }

// const styles = StyleSheet.create({
//   bannerFallback: { flex: 1, alignItems: "center", justifyContent: "center" },
//   name: { ...textStyle("h2") },
//   meta: { ...textStyle("bodyLarge", "regular") },
//   body: { ...textStyle("bodyLarge", "regular") },
//   chip: {
//     borderRadius: 999,
//     borderWidth: 1,
//     paddingHorizontal: 14,
//     paddingVertical: 8,
//     marginBottom: 8,
//   },
//   chipText: { ...textStyle("label", "semibold") },
//   dot: { width: 7, height: 7, borderRadius: 4, marginTop: 9 },
//   cta: {
//     marginTop: 24,
//     paddingHorizontal: 16,
//     paddingTop: 12,
//     paddingBottom: 24,
//   },
//   //   cta: {
//   //   position: "absolute",
//   //   left: 0,
//   //   right: 0,
//   //   bottom: 0,
//   //   paddingHorizontal: 16,
//   //   paddingTop: 12,
//   //   paddingBottom: 24,
//   //   borderTopWidth: 1,
//   // },
//   center: {
//     flex: 1,
//     alignItems: "center",
//     justifyContent: "center",
//     paddingHorizontal: 32,
//   },
//   centerTitle: {
//     ...textStyle("bodyLarge", "semibold"),
//     marginTop: 12,
//     textAlign: "center",
//   },
//   centerSub: {
//     ...textStyle("label", "regular"),
//     marginTop: 6,
//     textAlign: "center",
//   },
// });

import React, { useCallback, useEffect, useState, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  Image,
  Linking,
  Share,
  useWindowDimensions,
  Animated,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  DetailHeader,
  LargeButton,
  SectionLabel,
  Card,
  SmallButton,
} from "../src/components/DesignKit";
import ScreenLoader from "../src/components/ScreenLoader";
import Icon from "../src/components/Icon";
import { heroesApi, Hero } from "../src/api/heroes";
import { apiError } from "../src/api/client";
import { useLanguage } from "../src/context/LanguageContext";
import { useAlert } from "../src/context/AlertContext";
import { useDesign } from "../src/theme/redesign";
import { textStyle } from "../src/theme/typography";

const BANNER_HEIGHT = 280; // spec: 250-300 px

// A dialable number: optional leading +, 7-15 digits. Mirrors the server's check.
function dialable(raw?: string | null): string | null {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const digits = s.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  return (s.startsWith("+") ? "+" : "") + digits;
}

export default function HeroDetail() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { heroId } = useLocalSearchParams<{ heroId?: string }>();
  const id = Array.isArray(heroId) ? heroId[0] : heroId;

  const [hero, setHero] = useState<Hero | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{
    message: string;
    notFound: boolean;
  } | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";

  const load = useCallback(async () => {
    if (!id) {
      setError({ message: t("heroNotFound"), notFound: true });
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await heroesApi.get(id);
      setHero(res.data.hero);
      setImgFailed(false);
    } catch (err: any) {
      const status = err?.response?.status;
      setError({
        message:
          status === 404 || status === 400
            ? t("heroNotFound")
            : apiError(err).message || t("heroLoadError"),
        notFound: status === 404 || status === 400,
      });
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Keep every hook above the loading/error returns. Calling hooks only
  // after those returns changes the hook count when the request completes.
  const entrance = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!loading && hero) {
      entrance.setValue(0);
      Animated.spring(entrance, {
        toValue: 1,
        useNativeDriver: true,
        damping: 18,
        stiffness: 115,
        mass: 0.85,
      }).start();
    }
  }, [loading, hero, entrance]);

  const phone = dialable(hero?.contact);

  const callNow = async () => {
    if (!phone) return;
    try {
      await Linking.openURL(`tel:${phone}`);
    } catch {
      alert(t("errorTitle"), t("heroCallFailed"));
    }
  };

  const share = () => {
    if (!hero) return;
    Share.share({
      title: hero.name,
      message: `${hero.name}\n${hero.address}\n\n${hero.shortDescription}`,
    }).catch(() => {});
  };

  const header = (
    <DetailHeader
      title={hero?.name ?? t("ourHeroes")}
      onBack={() => router.back()}
      right={
        hero ? (
          <Pressable
            onPress={share}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t("heroShare")}
          >
            <Icon name="share-outline" size="medium" tone="primary" />
          </Pressable>
        ) : undefined
      }
    />
  );

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        {header}
        <ScreenLoader />
      </View>
    );
  }

  if (error || !hero) {
    return (
      <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
        {header}
        <View style={styles.center}>
          <Icon symbol="error" size="large" tone="secondary" />
          <Text style={[styles.centerTitle, { color: d.ink }]}>
            {error?.notFound ? t("heroNotFound") : t("heroLoadError")}
          </Text>
          {!error?.notFound && !!error?.message && (
            <Text style={[styles.centerSub, { color: d.text2 }]}>
              {error.message}
            </Text>
          )}
          {!error?.notFound && (
            <SmallButton
              label={t("heroesRetry")}
              variant="outline"
              ink
              height={45}
              style={{ marginTop: 16, borderRadius: 14 }}
              onPress={load}
            />
          )}
          <SmallButton
            label={t("heroBackToList")}
            variant="outline"
            ink
            height={45}
            style={{ marginTop: 10, borderRadius: 14 }}
            onPress={() => router.back()}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      {header}
      <ScrollView
        contentContainerStyle={{ paddingBottom: phone ? 34 : 28 }}
        showsVerticalScrollIndicator={false}
      >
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
          }}
        >
          {/* Hero cover */}
          <View style={styles.coverWrap}>
            <View style={[styles.cover, { backgroundColor: d.surface }]}>
              {hero.imageUrl && !imgFailed ? (
                <Image
                  source={{ uri: hero.imageUrl }}
                  style={StyleSheet.absoluteFillObject}
                  resizeMode="cover"
                  onError={() => setImgFailed(true)}
                  accessibilityLabel={hero.name}
                />
              ) : (
                <View style={styles.bannerFallback}>
                  <Icon symbol="groups" size="large" color={d.teal} />
                  <Text style={[styles.coverFallbackText, { color: d.text2 }]}>
                    {t("ourHeroes")}
                  </Text>
                </View>
              )}
              <View style={styles.coverShade} />
              <View
                style={[
                  styles.coverBadge,
                  isRTL
                    ? { right: 16, left: undefined }
                    : { left: 16, right: undefined },
                ]}
              >
                <Icon symbol="verified" size="small" color="#FFFFFF" />
                <Text style={styles.coverBadgeText}>{t("ourHeroes")}</Text>
              </View>
            </View>
          </View>

          <View style={{ paddingHorizontal: 17, paddingTop: 19 }}>
            {/* Identity */}
            <View
              style={[
                styles.identityPanel,
                { backgroundColor: d.surface, borderColor: d.borderSoft },
              ]}
            >
              <Text style={[styles.name, { color: d.ink, textAlign: align }]}>
                {hero.name}
              </Text>
              <View style={[styles.metaLine, { flexDirection: rowDir }]}>
                <View style={styles.metaIcon}>
                  <Icon symbol="locationOn" size="small" color={d.teal} />
                </View>
                <Text
                  style={[
                    styles.meta,
                    { color: d.text2, textAlign: align, flex: 1 },
                    isRTL ? { marginRight: 9 } : { marginLeft: 9 },
                  ]}
                >
                  {hero.address}
                </Text>
              </View>
              {!!phone && (
                <Pressable
                  onPress={callNow}
                  accessibilityRole="button"
                  accessibilityLabel={`${t("heroContactNow")} ${hero.contact}`}
                  style={({ pressed }) => [
                    styles.phoneRow,
                    { flexDirection: rowDir, opacity: pressed ? 0.78 : 1 },
                  ]}
                >
                  <View style={styles.phoneIcon}>
                    <Icon symbol="phone" size="small" color="#B91C32" />
                  </View>
                  <Text
                    style={[
                      styles.phoneText,
                      { textAlign: align, marginHorizontal: 9 },
                    ]}
                  >
                    {hero.contact}
                  </Text>
                  <View style={{ flex: 1 }} />
                  <Icon name="arrow-up-right" size="small" color="#B91C32" />
                </Pressable>
              )}
            </View>

            {/* About */}
            <View style={styles.sectionHeading}>
              <View
                style={[
                  styles.sectionAccent,
                  isRTL ? { marginLeft: 10 } : { marginRight: 10 },
                ]}
              />
              <View style={{ flex: 1 }}>
                <SectionLabel>{t("heroAbout")}</SectionLabel>
              </View>
            </View>
            <Card style={styles.contentCard}>
              <Text style={[styles.body, { color: d.ink, textAlign: align }]}>
                {hero.fullDescription}
              </Text>
            </Card>

            {/* Specialties */}
            {hero.specialties?.length > 0 && (
              <>
                <View style={styles.sectionHeading}>
                  <View
                    style={[
                      styles.sectionAccent,
                      isRTL ? { marginLeft: 10 } : { marginRight: 10 },
                    ]}
                  />
                  <View style={{ flex: 1 }}>
                    <SectionLabel>{t("heroSpecialties")}</SectionLabel>
                  </View>
                </View>
                <View style={[styles.chipWrap, { flexDirection: rowDir }]}>
                  {hero.specialties.map((s) => (
                    <View
                      key={s}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: d.surface,
                          borderColor: d.borderSoft,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.chipDot,
                          isRTL
                            ? { marginLeft: 8, marginRight: 0 }
                            : { marginRight: 8, marginLeft: 0 },
                        ]}
                      />
                      <Text style={[styles.chipText, { color: d.ink }]}>
                        {s}
                      </Text>
                    </View>
                  ))}
                </View>
              </>
            )}

            {/* Activities */}
            {hero.activities?.length > 0 && (
              <>
                <View style={styles.sectionHeading}>
                  <View
                    style={[
                      styles.sectionAccent,
                      isRTL ? { marginLeft: 10 } : { marginRight: 10 },
                    ]}
                  />
                  <View style={{ flex: 1 }}>
                    <SectionLabel>{t("heroActivities")}</SectionLabel>
                  </View>
                </View>
                <Card style={styles.contentCard}>
                  {hero.activities.map((activity, index) => (
                    <View
                      key={`${index}-${activity}`}
                      style={[
                        styles.activityRow,
                        { flexDirection: rowDir },
                        index > 0 && styles.activityDivider,
                      ]}
                    >
                      <View
                        style={[
                          styles.activityIcon,
                          isRTL
                            ? { marginLeft: 11, marginRight: 0 }
                            : { marginRight: 11, marginLeft: 0 },
                        ]}
                      >
                        <Icon symbol="check" size="small" color={d.teal} />
                      </View>
                      <Text
                        style={[
                          styles.body,
                          { color: d.ink, textAlign: align, flex: 1 },
                        ]}
                      >
                        {activity}
                      </Text>
                    </View>
                  ))}
                </Card>
              </>
            )}

            {!!phone && (
              <View
                style={[
                  styles.cta,
                  { backgroundColor: d.surface, borderColor: d.borderSoft },
                ]}
              >
                <LargeButton
                  label={t("heroContactNow")}
                  onPress={callNow}
                  icon={<Icon symbol="phone" size="medium" color="#FFFFFF" />}
                />
                <Text style={[styles.ctaCaption, { color: d.text2 }]}>
                  {hero.contact}
                </Text>
              </View>
            )}
          </View>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  coverWrap: {
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  cover: {
    width: "100%",
    height: BANNER_HEIGHT,
    borderRadius: 26,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
  },
  coverShade: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(12, 20, 34, 0.12)",
  },
  coverBadge: {
    position: "absolute",
    bottom: 15,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 30,
    backgroundColor: "rgba(145, 17, 39, 0.88)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.24)",
  },
  coverBadgeText: {
    ...textStyle("caption", "semibold"),
    color: "#FFFFFF",
    marginLeft: 6,
  },
  bannerFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  coverFallbackText: {
    ...textStyle("label", "semibold"),
    marginTop: 10,
  },
  identityPanel: {
    padding: 17,
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(120, 130, 150, 0.18)",
    shadowColor: "#172033",
    shadowOpacity: 0.045,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  name: {
    ...textStyle("h2", "bold"),
    lineHeight: 32,
  },
  metaLine: {
    alignItems: "center",
    marginTop: 12,
  },
  metaIcon: {
    width: 31,
    height: 31,
    borderRadius: 10,
    backgroundColor: "#B91C3210",
    alignItems: "center",
    justifyContent: "center",
  },
  meta: {
    ...textStyle("body", "regular"),
    lineHeight: 21,
  },
  phoneRow: {
    marginTop: 13,
    padding: 11,
    borderRadius: 14,
    backgroundColor: "#B91C3208",
    borderWidth: 1,
    borderColor: "#B91C3220",
    alignItems: "center",
  },
  phoneIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "#B91C3215",
    alignItems: "center",
    justifyContent: "center",
  },
  phoneText: {
    ...textStyle("label", "semibold"),
    color: "#B91C32",
  },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 24,
    marginBottom: 10,
  },
  sectionAccent: {
    width: 4,
    height: 22,
    borderRadius: 4,
    backgroundColor: "#B91C32",
  },
  contentCard: {
    padding: 17,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: "rgba(120, 130, 150, 0.18)",
  },
  body: {
    ...textStyle("body", "regular"),
    lineHeight: 25,
  },
  chipWrap: {
    flexWrap: "wrap",
    marginTop: 1,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 9,
    marginRight: 8,
  },
  chipDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#B91C32",
    marginRight: 8,
  },
  chipText: {
    ...textStyle("label", "semibold"),
  },
  activityRow: {
    alignItems: "flex-start",
    paddingVertical: 12,
  },
  activityDivider: {
    borderTopWidth: 1,
    borderTopColor: "rgba(120, 130, 150, 0.16)",
  },
  activityIcon: {
    width: 27,
    height: 27,
    borderRadius: 9,
    backgroundColor: "#B91C3210",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 11,
  },
  cta: {
    marginTop: 25,
    marginBottom: 12,
    padding: 14,
    borderRadius: 21,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(120, 130, 150, 0.18)",
  },
  ctaCaption: {
    ...textStyle("caption", "medium"),
    textAlign: "center",
    marginTop: 9,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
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
