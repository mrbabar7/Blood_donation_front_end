// import React, { useEffect, useState } from "react";
// import { View, Text, ScrollView, StyleSheet, Pressable } from "react-native";
// import Constants from "expo-constants";
// import { useRouter } from "expo-router";
// import { APP_NAME } from "../src/constants/brand";
// import { miscApi } from "../src/api/misc";
// import { useLanguage } from "../src/context/LanguageContext";
// import { Card, DetailHeader, SectionLabel } from "../src/components/DesignKit";
// import { useDesign } from "../src/theme/redesign";
// import { textStyle } from "../src/theme/typography";
// import GradientTile from "../src/components/GradientTile";
// import Icon from "../src/components/Icon";

// // 18200 -> "18.2k", 18000 -> "18k", 264 -> "264".
// const compact = (n: number) =>
//   n >= 1000
//     ? `${(Math.round(n / 100) / 10).toString().replace(/\.0$/, "")}k`
//     : String(n);

// // About us (screen 42): headline, mission copy, three live platform numbers,
// // "how we work" promises, and links to Contact, Team and Terms & privacy.
// export default function About() {
//   const d = useDesign();
//   const { t, isRTL, language } = useLanguage();
//   const router = useRouter();
//   const [stats, setStats] = useState({
//     totalDonors: 0,
//     partnerFacilities: 0,
//     citiesCovered: 0,
//   });
//   const [cms, setCms] = useState<{ en: string | null; ur: string | null }>({
//     en: null,
//     ur: null,
//   });
//   const align = isRTL ? "right" : "left";
//   const rowDir = isRTL ? "row-reverse" : "row";

//   useEffect(() => {
//     miscApi
//       .getStats()
//       .then((res) =>
//         setStats({
//           totalDonors: res.data.totalDonors ?? 0,
//           partnerFacilities: res.data.partnerFacilities ?? 0,
//           citiesCovered: res.data.citiesCovered ?? 0,
//         }),
//       )
//       .catch(() => {});
//     miscApi
//       .getPage("about")
//       .then((res) => {
//         if (res.data.page?.contentEn)
//           setCms({
//             en: res.data.page.contentEn,
//             ur: res.data.page.contentUr || null,
//           });
//       })
//       .catch(() => {});
//   }, []);

//   // Admin's CMS text wins (Urdu version when Urdu is selected); otherwise the bundled copy.
//   const body =
//     (language === "ur" && cms.ur) ||
//     cms.en ||
//     t("abBody").replace("{app}", APP_NAME);
//   const version = Constants.expoConfig?.version ?? "1.0";
  const serverHost = (() => {
    try {
      return new URL(API_URL).host;
    } catch {
      return String(API_URL || "not set");
    }
  })();

//   const how = [
//     {
//       icon: (
//         <GradientTile kind="teal" size={44}>
//           <Icon name="shield-checkmark-outline" size="large" color="#FFFFFF" />
//         </GradientTile>
//       ),
//       title: t("abIdVerified"),
//       sub: t("abIdVerifiedSub"),
//     },
//     {
//       icon: (
//         <GradientTile kind="indigo" size={44}>
//           <Icon symbol="lock" size="large" color="#FFFFFF" />
//         </GradientTile>
//       ),
//       title: t("abPrivate"),
//       sub: t("abPrivateSub"),
//     },
//     {
//       icon: (
//         <GradientTile kind="red" size={44}>
//           <Icon name="cash-outline" size="large" color="#FFFFFF" />
//         </GradientTile>
//       ),
//       title: t("abNeverSold"),
//       sub: t("abNeverSoldSub"),
//     },
//   ];
//   const links = [
//     { label: t("abLinkContact"), onPress: () => router.push("/contact") },
//     { label: t("abLinkTeam"), onPress: () => router.push("/team") },
//     { label: t("abLinkTerms"), onPress: () => router.push("/legal/terms") },
//   ];
//   const chevron = (
//     <View style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}>
//       <Icon symbol="chevronRight" size="medium" tone="secondary" />
//     </View>
//   );

//   return (
//     <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
//       <DetailHeader title={t("aboutUsTitle")} onBack={() => router.back()} />
//       <ScrollView
//         contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
//         showsVerticalScrollIndicator={false}
//       >
//         {/* <View
//           style={[
//             styles.logo,
//             { backgroundColor: d.buttonBottom },
//             isRTL ? { alignSelf: "flex-end" } : { alignSelf: "flex-start" },
//           ]}
//         >
//           <Icon symbol="bloodtype" size={36} tone="white" />
//         </View> */}
//         <Text style={[styles.headline, { color: d.ink, textAlign: align }]}>
//           {t("abHeadline")}
//         </Text>
//         <Text style={[styles.body, { color: d.text2, textAlign: align }]}>
//           {body}
//         </Text>

//         <Card style={[styles.stats, { flexDirection: rowDir }]}>
//           {[
//             { v: compact(stats.totalDonors), l: t("verifiedDonors") },
//             { v: compact(stats.partnerFacilities), l: t("partnerFacilities") },
//             { v: compact(stats.citiesCovered), l: t("abCities") },
//           ].map((s, i) => (
//             <View
//               key={s.l}
//               style={[
//                 styles.statCell,
//                 i > 0 &&
//                   (isRTL
//                     ? { borderRightWidth: 1, borderRightColor: d.divider }
//                     : { borderLeftWidth: 1, borderLeftColor: d.divider }),
//               ]}
//             >
//               <Text
//                 style={[styles.statValue, { color: d.ink, textAlign: align }]}
//               >
//                 {s.v}
//               </Text>
//               <Text
//                 numberOfLines={2}
//                 style={[styles.statLabel, { color: d.muted, textAlign: align }]}
//               >
//                 {s.l}
//               </Text>
//             </View>
//           ))}
//         </Card>

//         <SectionLabel style={{ marginTop: 22, marginBottom: 10 }}>
//           {t("abHowWeWork")}
//         </SectionLabel>
//         <Card style={{ overflow: "hidden" }}>
//           {how.map((h, i) => (
//             <View
//               key={h.title}
//               style={[
//                 styles.howRow,
//                 { flexDirection: rowDir },
//                 i > 0 && { borderTopWidth: 1, borderTopColor: d.divider },
//               ]}
//             >
//               <View style={{ marginTop: 2 }}>{h.icon}</View>
//               <View
//                 style={[
//                   { flex: 1 },
//                   isRTL ? { marginRight: 16 } : { marginLeft: 16 },
//                 ]}
//               >
//                 <Text
//                   style={[styles.howTitle, { color: d.ink, textAlign: align }]}
//                 >
//                   {h.title}
//                 </Text>
//                 <Text
//                   style={[styles.howSub, { color: d.text2, textAlign: align }]}
//                 >
//                   {h.sub}
//                 </Text>
//               </View>
//             </View>
//           ))}
//         </Card>

//         <Card style={{ overflow: "hidden", marginTop: 20 }}>
//           {links.map((l, i) => (
//             <Pressable
//               key={l.label}
//               onPress={l.onPress}
//               accessibilityRole="button"
//               style={[
//                 styles.linkRow,
//                 { flexDirection: rowDir },
//                 i > 0 && { borderTopWidth: 1, borderTopColor: d.divider },
//               ]}
//             >
//               <Text
//                 style={[styles.linkText, { color: d.ink, textAlign: align }]}
//               >
//                 {l.label}
//               </Text>
//               {chevron}
//             </Pressable>
//           ))}
//         </Card>

//         <Text style={[styles.version, { color: d.muted, textAlign: align }]}>
//           {t("abVersion").replace("{v}", version).toUpperCase()}
//         </Text>
//       </ScrollView>
//     </View>
//   );
// }

// const styles = StyleSheet.create({
//   logo: {
//     width: 60,
//     height: 60,
//     borderRadius: 14,
//     alignItems: "center",
//     justifyContent: "center",
//     marginTop: 4,
//   },
//   headline: {
//     ...textStyle("h2"),
//     marginTop: 20,
//   },
//   body: { ...textStyle("h4"), marginTop: 14 },
//   stats: { marginTop: 20, overflow: "hidden" },
//   statCell: { flex: 1, paddingHorizontal: 14, paddingVertical: 14 },
//   statValue: { ...textStyle("h1") },
//   statLabel: { ...textStyle("body"), marginTop: 2 },
//   howRow: { paddingHorizontal: 16, paddingVertical: 16 },
//   howTitle: { ...textStyle("h3") },
//   howSub: { ...textStyle("bodyLarge", "regular"), marginTop: 2 },
//   linkRow: {
//     alignItems: "center",
//     justifyContent: "space-between",
//     paddingHorizontal: 16,
//     height: 56,
//   },
//   linkText: { flex: 1, ...textStyle("h3") },
//   version: {
//     ...textStyle("label", "medium", "mono"),
//     marginTop: 22,
//   },
// });

import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, StyleSheet, Pressable } from "react-native";
import { API_URL } from "../src/config";
import Constants from "expo-constants";
import { useRouter } from "expo-router";

import { APP_NAME } from "../src/constants/brand";
import { miscApi } from "../src/api/misc";
import { useLanguage } from "../src/context/LanguageContext";
import { Card, DetailHeader } from "../src/components/DesignKit";
import { useDesign } from "../src/theme/redesign";
import { textStyle } from "../src/theme/typography";
import GradientTile from "../src/components/GradientTile";
import Icon from "../src/components/Icon";
import FadeUp from "../src/components/FadeUp";

/* -------------------------------------------------------
   HELPERS
------------------------------------------------------- */

const compact = (n: number) =>
  n >= 1000
    ? `${(Math.round(n / 100) / 10).toString().replace(/\.0$/, "")}k`
    : String(n);

/* -------------------------------------------------------
   SECTION HEADING
------------------------------------------------------- */

function AboutSectionHeading({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  const d = useDesign();

  return (
    <View style={styles.sectionHeading}>
      <View style={styles.sectionHeadingTop}>
        <View
          style={[styles.headingLine, { backgroundColor: d.teal || "#148B79" }]}
        />

        <Text style={[styles.headingStar, { color: d.teal || "#148B79" }]}>
          ✦
        </Text>

        <Text style={[styles.sectionTitle, { color: d.ink }]}>{title}</Text>

        <Text style={[styles.headingStar, { color: d.teal || "#148B79" }]}>
          ✦
        </Text>

        <View
          style={[styles.headingLine, { backgroundColor: d.teal || "#148B79" }]}
        />
      </View>

      {subtitle ? (
        <Text style={[styles.sectionSubtitle, { color: d.muted }]}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

/* -------------------------------------------------------
   STATISTIC CARD
------------------------------------------------------- */

function StatCard({
  value,
  label,
  color,
  index,
}: {
  value: string;
  label: string;
  color: string;
  index: number;
}) {
  const d = useDesign();

  return (
    <FadeUp delay={index * 80} style={styles.statWrapper}>
      <Card
        style={[
          styles.statCard,
          {
            borderColor: `${color}35`,
          },
        ]}
      >
        <View style={[styles.statAccent, { backgroundColor: color }]} />

        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.statValue, { color }]}
        >
          {value}
        </Text>

        <Text numberOfLines={2} style={[styles.statLabel, { color: d.text2 }]}>
          {label}
        </Text>
      </Card>
    </FadeUp>
  );
}

/* -------------------------------------------------------
   COMMITMENT CARD
------------------------------------------------------- */

function CommitmentCard({
  icon,
  title,
  description,
  color,
  index,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  color: string;
  index: number;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();

  return (
    <FadeUp delay={index * 85} style={styles.commitmentWrapper}>
      <Card
        style={[
          styles.commitmentCard,
          {
            borderColor: `${color}35`,
          },
        ]}
      >
        <View
          style={[
            styles.commitmentHeader,
            {
              flexDirection: isRTL ? "row-reverse" : "row",
            },
          ]}
        >
          <View
            style={[styles.commitmentIcon, { backgroundColor: `${color}13` }]}
          >
            {icon}
          </View>

          <View
            style={[styles.commitmentBadge, { backgroundColor: `${color}16` }]}
          >
            <View
              style={[styles.commitmentBadgeDot, { backgroundColor: color }]}
            />
            <Text style={[styles.commitmentBadgeText, { color }]}>{title}</Text>
          </View>
        </View>

        <Text
          style={[
            styles.commitmentTitle,
            {
              color: d.ink,
              textAlign: isRTL ? "right" : "left",
            },
          ]}
        >
          {title}
        </Text>

        <Text
          style={[
            styles.commitmentDescription,
            {
              color: d.text2,
              textAlign: isRTL ? "right" : "left",
            },
          ]}
        >
          {description}
        </Text>

        <View
          style={[
            styles.commitmentBottomLine,
            {
              backgroundColor: color,
              alignSelf: isRTL ? "flex-end" : "flex-start",
            },
          ]}
        />
      </Card>
    </FadeUp>
  );
}

/* -------------------------------------------------------
   NAVIGATION CARD
------------------------------------------------------- */

function AboutLinkCard({
  title,
  description,
  icon,
  color,
  onPress,
  index,
}: {
  title: string;
  description: string;
  icon: React.ReactNode;
  color: string;
  onPress: () => void;
  index: number;
}) {
  const d = useDesign();
  const { isRTL } = useLanguage();

  return (
    <FadeUp delay={index * 70} style={styles.linkWrapper}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={title}
        style={styles.linkPressable}
      >
        {({ pressed }) => (
          <Card style={[styles.linkCard, pressed && styles.pressedCard]}>
            <View
              style={[
                styles.linkCardContent,
                {
                  flexDirection: isRTL ? "row-reverse" : "row",
                },
              ]}
            >
              <View
                style={[styles.linkIcon, { backgroundColor: `${color}15` }]}
              >
                {icon}
              </View>

              <View style={styles.linkTextContainer}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.linkTitle,
                    {
                      color: d.ink,
                      textAlign: isRTL ? "right" : "left",
                    },
                  ]}
                >
                  {title}
                </Text>

                {/* <Text
                  numberOfLines={2}
                  style={[
                    styles.linkDescription,
                    {
                      color: d.muted,
                      textAlign: isRTL ? "right" : "left",
                    },
                  ]}
                >
                  {description}
                </Text> */}
              </View>

              <View style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}>
                <Icon symbol="chevronRight" size="medium" tone="secondary" />
              </View>
            </View>
          </Card>
        )}
      </Pressable>
    </FadeUp>
  );
}

/* -------------------------------------------------------
   ABOUT SCREEN
------------------------------------------------------- */

export default function About() {
  const d = useDesign();
  const { t, isRTL, language } = useLanguage();
  const router = useRouter();

  const [stats, setStats] = useState({
    totalDonors: 0,
    partnerFacilities: 0,
    citiesCovered: 0,
  });

  const [cms, setCms] = useState<{
    en: string | null;
    ur: string | null;
  }>({
    en: null,
    ur: null,
  });

  const align = isRTL ? "right" : "left";
  const version = Constants.expoConfig?.version ?? "1.0";

  /* -----------------------------------------------------
     LOAD PLATFORM DATA
  ----------------------------------------------------- */

  useEffect(() => {
    let mounted = true;

    miscApi
      .getStats()
      .then((res) => {
        if (!mounted) return;

        setStats({
          totalDonors: res.data.totalDonors ?? 0,
          partnerFacilities: res.data.partnerFacilities ?? 0,
          citiesCovered: res.data.citiesCovered ?? 0,
        });
      })
      .catch(() => {});

    miscApi
      .getPage("about")
      .then((res) => {
        if (!mounted) return;

        const page = res.data.page;

        if (page?.contentEn || page?.contentUr) {
          setCms({
            en: page.contentEn || null,
            ur: page.contentUr || null,
          });
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, []);

  /* -----------------------------------------------------
     ABOUT CONTENT
  ----------------------------------------------------- */

  const body =
    (language === "ur" && cms.ur) ||
    cms.en ||
    t("abBody").replace("{app}", APP_NAME);

  /* -----------------------------------------------------
     STATISTICS
  ----------------------------------------------------- */

  const statItems = [
    {
      value: compact(stats.totalDonors),
      label: t("verifiedDonors"),
      color: "#168C79",
    },
    {
      value: compact(stats.partnerFacilities),
      label: t("partnerFacilities"),
      color: "#6473DB",
    },
    {
      value: compact(stats.citiesCovered),
      label: t("abCities"),
      color: "#E99A39",
    },
  ];

  /* -----------------------------------------------------
     COMMITMENTS
  ----------------------------------------------------- */

  const commitments = [
    {
      title: t("abIdVerified"),
      description: t("abIdVerifiedSub"),
      color: "#20A58D",
      icon: (
        <Icon name="shield-checkmark-outline" size="large" color="#20A58D" />
      ),
    },
    {
      title: t("abPrivate"),
      description: t("abPrivateSub"),
      color: "#6876DD",
      icon: <Icon symbol="lock" size="large" color="#6876DD" />,
    },
    {
      title: t("abNeverSold"),
      description: t("abNeverSoldSub"),
      color: "#E45A70",
      icon: <Icon name="cash-outline" size="large" color="#E45A70" />,
    },
  ];

  /* -----------------------------------------------------
     NAVIGATION
  ----------------------------------------------------- */

  const links = [
    {
      title: t("abLinkContact"),
      description: t("contactUs"),
      color: "#168C79",
      icon: (
        <Icon name="chatbubble-ellipses-outline" size="large" color="#168C79" />
      ),
      onPress: () => router.push("/contact"),
    },
    {
      title: t("abLinkTeam"),
      description: t("abLinkTeam"),
      color: "#6876DD",
      icon: <Icon name="people-outline" size="large" color="#6876DD" />,
      onPress: () => router.push("/team"),
    },
    {
      title: t("abLinkTerms"),
      description: t("abLinkTerms"),
      color: "#E99A39",
      icon: <Icon name="document-text-outline" size="large" color="#E99A39" />,
      onPress: () => router.push("/legal/terms"),
    },
  ];

  /* -----------------------------------------------------
     RENDER
  ----------------------------------------------------- */

  return (
    <View style={[styles.screen, { backgroundColor: d.canvasAlt }]}>
      <DetailHeader title={t("aboutUsTitle")} onBack={() => router.back()} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* HERO INTRODUCTION */}

        <FadeUp delay={0}>
          <Card
            style={[
              styles.heroCard,
              {
                borderColor: `${d.teal || "#168C79"}35`,
              },
            ]}
          >
            <View
              style={[
                styles.heroTop,
                {
                  flexDirection: isRTL ? "row-reverse" : "row",
                },
              ]}
            >
              <GradientTile kind="red" size={58}>
                <Icon symbol="bloodtype" size={32} color="#FFFFFF" />
              </GradientTile>

              <View
                style={[
                  styles.heroBadge,
                  {
                    backgroundColor: d.tealTint || "#E5F5F0",
                  },
                ]}
              >
                <View
                  style={[
                    styles.heroBadgeDot,
                    {
                      backgroundColor: d.teal || "#168C79",
                    },
                  ]}
                />
                <Text
                  style={[styles.heroBadgeText, { color: d.teal || "#168C79" }]}
                >
                  {t("aboutUsTitle")}
                </Text>
              </View>
            </View>

            <Text
              style={[
                styles.headline,
                {
                  color: d.ink,
                  textAlign: align,
                },
              ]}
            >
              {t("abHeadline")}
            </Text>

            <Text
              style={[
                styles.body,
                {
                  color: d.text2,
                  textAlign: align,
                },
              ]}
            >
              {body}
            </Text>

            <View
              style={[
                styles.heroFooter,
                {
                  borderTopColor: d.divider,
                  flexDirection: isRTL ? "row-reverse" : "row",
                },
              ]}
            >
              <Icon
                name="heart-outline"
                size="small"
                color={d.teal || "#168C79"}
              />

              <Text style={[styles.heroFooterText, { color: d.muted }]}>
                {t("appTagline")}
              </Text>
            </View>
          </Card>
        </FadeUp>

        {/* PLATFORM STATISTICS */}

        <View style={styles.section}>
          <AboutSectionHeading title={t("verifiedDonors")} />

          <View
            style={[
              styles.statsGrid,
              {
                flexDirection: isRTL ? "row-reverse" : "row",
              },
            ]}
          >
            {statItems.map((item, index) => (
              <StatCard
                key={item.label}
                value={item.value}
                label={item.label}
                color={item.color}
                index={index}
              />
            ))}
          </View>
        </View>

        {/* HOW WE WORK */}

        <View style={styles.section}>
          <AboutSectionHeading title={t("abHowWeWork")} />

          <View style={styles.commitmentsList}>
            {commitments.map((item, index) => (
              <CommitmentCard
                key={item.title}
                title={item.title}
                description={item.description}
                color={item.color}
                icon={item.icon}
                index={index}
              />
            ))}
          </View>
        </View>

        {/* EXPLORE MORE */}

        <View style={styles.section}>
          <AboutSectionHeading title={t("aboutUsTitle")} />

          <View style={styles.linksList}>
            {links.map((item, index) => (
              <AboutLinkCard
                key={item.title}
                title={item.title}
                description={item.description}
                icon={item.icon}
                color={item.color}
                onPress={item.onPress}
                index={index}
              />
            ))}
          </View>
        </View>

        {/* FOOTER */}

        <FadeUp delay={250}>
          <View style={[styles.footer, { borderTopColor: d.divider }]}>
            <Text style={[styles.version, { color: d.muted }]}>
              {t("abVersion").replace("{v}", version).toUpperCase()}
            </Text>
            {/* Which server this build talks to, so testers can confirm staging. Hidden on
                the production server. */}
            {!/(^|\.)blooddonation\.pk$/i.test(serverHost) && (
              <Text style={[styles.version, { color: d.muted, textTransform: "none" }]} accessibilityLabel={`Server ${serverHost}`}>
                Server: {serverHost}
              </Text>
            )}

            <Text style={[styles.footerBrand, { color: d.ink }]}>
              {APP_NAME}
            </Text>
          </View>
        </FadeUp>
      </ScrollView>
    </View>
  );
}

/* -------------------------------------------------------
   STYLES
------------------------------------------------------- */

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },

  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 100,
  },

  /* HERO */

  heroCard: {
    padding: 18,
    borderWidth: 1,
    borderRadius: 25,
    overflow: "hidden",
  },

  heroTop: {
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },

  heroBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 30,
  },

  heroBadgeDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    marginRight: 7,
  },

  heroBadgeText: {
    ...textStyle("label", "semibold"),
    fontSize: 11,
    letterSpacing: 0.5,
  },

  headline: {
    ...textStyle("h2"),
    fontSize: 23,
    lineHeight: 32,
  },

  body: {
    ...textStyle("bodyLarge", "regular"),
    lineHeight: 25,
    marginTop: 11,
  },

  heroFooter: {
    alignItems: "center",
    gap: 8,
    borderTopWidth: 1,
    marginTop: 18,
    paddingTop: 13,
  },

  heroFooterText: {
    ...textStyle("label", "medium"),
    fontSize: 10,
    letterSpacing: 0.7,
  },

  /* SECTIONS */

  section: {
    marginTop: 38,
  },

  sectionHeading: {
    marginBottom: 20,
    alignItems: "center",
  },

  sectionHeadingTop: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
  },

  headingLine: {
    flex: 1,
    height: 1.5,
    maxWidth: 65,
    borderRadius: 10,
    opacity: 0.45,
  },

  headingStar: {
    fontSize: 11,
    fontWeight: "700",
  },

  sectionTitle: {
    ...textStyle("h3", "bold"),
    fontSize: 16,
    textAlign: "center",
  },

  sectionSubtitle: {
    ...textStyle("bodySmall"),
    marginTop: 6,
    textAlign: "center",
  },

  /* STATISTICS */

  statsGrid: {
    gap: 9,
    justifyContent: "space-between",
  },

  statWrapper: {
    flex: 1,
  },

  statCard: {
    minHeight: 115,
    paddingHorizontal: 10,
    paddingVertical: 14,
    borderRadius: 19,
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },

  statAccent: {
    width: 27,
    height: 4,
    borderRadius: 5,
    marginBottom: 10,
  },

  statValue: {
    ...textStyle("h1", "bold"),
    fontSize: 25,
    textAlign: "center",
  },

  statLabel: {
    ...textStyle("bodySmall", "medium"),
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
    marginTop: 5,
  },

  /* COMMITMENTS */

  commitmentsList: {
    gap: 12,
  },

  commitmentWrapper: {
    width: "100%",
  },

  commitmentCard: {
    padding: 16,
    borderRadius: 21,
    borderWidth: 1,
    overflow: "hidden",
  },

  commitmentHeader: {
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },

  commitmentIcon: {
    width: 49,
    height: 49,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },

  commitmentBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },

  commitmentBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 4,
    marginRight: 6,
  },

  commitmentBadgeText: {
    ...textStyle("label", "semibold"),
    fontSize: 10,
  },

  commitmentTitle: {
    ...textStyle("h3", "semibold"),
    fontSize: 16,
  },

  commitmentDescription: {
    ...textStyle("bodyLarge", "regular"),
    fontSize: 13,
    lineHeight: 21,
    marginTop: 5,
  },

  commitmentBottomLine: {
    width: 32,
    height: 3,
    borderRadius: 5,
    marginTop: 15,
  },

  /* NAVIGATION LINKS */

  linksList: {
    gap: 10,
  },

  linkWrapper: {
    width: "100%",
  },

  linkPressable: {
    width: "100%",
  },

  linkCard: {
    padding: 14,
    borderRadius: 19,
  },

  linkCardContent: {
    alignItems: "center",
    gap: 12,
  },

  linkIcon: {
    width: 47,
    height: 47,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },

  linkTextContainer: {
    flex: 1,
  },

  linkTitle: {
    ...textStyle("h3", "semibold"),
    fontSize: 15,
  },

  linkDescription: {
    ...textStyle("bodySmall"),
    fontSize: 11,
    marginTop: 3,
  },

  pressedCard: {
    transform: [{ scale: 0.985 }],
    opacity: 0.9,
  },

  /* FOOTER */

  footer: {
    alignItems: "center",
    borderTopWidth: 1,
    marginTop: 30,
    paddingTop: 20,
  },

  version: {
    ...textStyle("label", "medium", "mono"),
    fontSize: 10,
    letterSpacing: 1,
  },

  footerBrand: {
    ...textStyle("body", "semibold"),
    fontSize: 12,
    marginTop: 5,
  },
});
