// import React from "react";
// import { View, Text, ScrollView } from "react-native";
// import { useRouter } from "expo-router";
// import { useAppTheme } from "../src/theme/ThemeContext";
// import { typography, radii } from "../src/theme/tokens";
// import Card from "../src/components/Card";
// import { useLanguage } from "../src/context/LanguageContext";
// import ScreenHeader from "../src/components/ScreenHeader";
// import { textScale, sansWeight } from "../src/theme/typography";
// import type { TranslationKey } from "../src/i18n/translations";

// type Member = { name: string; roleKey: TranslationKey };

// const LEADERSHIP_TEAM: Member[] = [
//   { name: "Mubashir Jamil", roleKey: "teamRoleFounder" },
//   { name: "Arman Khalil", roleKey: "teamRoleCoFounder" },
//   { name: "Musayyab Atta Muhammad", roleKey: "teamRoleDirector" },
//   { name: "Muhammad Asif Sharif", roleKey: "teamRoleCoo" },
//   { name: "Muhammad Abu Bakar Khan Babar", roleKey: "headOfEngineering" },
//   { name: "Muhammad Fazeel Khan", roleKey: "teamRoleHeadOfProduct" },
//   { name: "Salman Ahmad", roleKey: "teamRoleMarketingHead" },
//   { name: "Saqlain Irshad", roleKey: "teamRoleDigitalMarketingLead" },
// ];

// const SUPPORT_TEAM: Member[] = [
//   { name: "Jamal Khalil", roleKey: "teamRoleSupportManager" },
//   { name: "Noman Jamil", roleKey: "teamRoleSupportSpecialist" },
//   { name: "Faizan Arshad", roleKey: "teamRoleSupportSpecialist" },
// ];

// // First + last initial (e.g. "Musayyab Atta Muhammad" -> "MM").
// const initials = (name: string) => {
//   const parts = name.trim().split(/\s+/);
//   const first = parts[0]?.charAt(0) ?? "";
//   const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : "";
//   return (first + last).toUpperCase();
// };

// export default function Team() {
//   const { theme } = useAppTheme();
//   const { t, isRTL } = useLanguage();
//   const router = useRouter();
//   const align = isRTL ? "right" : "left";

//   const renderSection = (
//     titleKey: TranslationKey,
//     members: Member[],
//     avatarColor: string,
//   ) => (
//     <View style={{ marginBottom: 12 }}>
//       <Text
//         accessibilityRole="header"
//         style={[
//           typography.bodyBold,
//           {
//             color: theme.textPrimary,
//             ...textScale("h3"),
//             fontFamily: sansWeight("semibold"),
//             marginBottom: 12,
//             textAlign: align,
//           },
//         ]}
//       >
//         {t(titleKey)}
//       </Text>
//       {members.map((member) => (
//         <Card
//           key={member.name}
//           style={{
//             flexDirection: isRTL ? "row-reverse" : "row",
//             alignItems: "center",
//             marginBottom: 10,
//           }}
//         >
//           <View
//             style={{
//               width: 44,
//               height: 44,
//               borderRadius: radii.pill,
//               backgroundColor: avatarColor,
//               alignItems: "center",
//               justifyContent: "center",
//               marginLeft: isRTL ? 12 : 0,
//               marginRight: isRTL ? 0 : 12,
//             }}
//           >
//             <Text style={{ color: "#fff", fontFamily: sansWeight("bold") }}>
//               {initials(member.name)}
//             </Text>
//           </View>
//           <View style={{ flex: 1 }}>
//             <Text
//               style={[
//                 typography.bodyBold,
//                 { color: theme.textPrimary, flexShrink: 1, textAlign: align },
//               ]}
//             >
//               {member.name}
//             </Text>
//             <Text
//               style={{
//                 color: theme.textSecondary,
//                 ...textScale("bodySmall"),
//                 lineHeight: isRTL ? 22 : 16,
//                 flexShrink: 1,
//                 textAlign: align,
//               }}
//             >
//               {t(member.roleKey)}
//             </Text>
//           </View>
//         </Card>
//       ))}
//     </View>
//   );

//   return (
//     <View style={{ flex: 1, backgroundColor: theme.bg }}>
//       <ScreenHeader title={t("ourTeamTitle")} onBack={() => router.back()} />
//       <ScrollView
//         style={{ flex: 1, backgroundColor: theme.bg }}
//         contentContainerStyle={{
//           padding: 20,
//           paddingTop: 16,
//           paddingBottom: 100,
//         }}
//       >
//         <Text
//           style={{
//             color: theme.textSecondary,
//             marginBottom: 20,
//             lineHeight: isRTL ? 24 : undefined,
//             textAlign: align,
//           }}
//         >
//           {t("teamTagline")}
//         </Text>

//         {renderSection("teamLeadershipTitle", LEADERSHIP_TEAM, theme.secondary)}
//         {renderSection("teamSupportTitle", SUPPORT_TEAM, theme.buttonBottom)}
//       </ScrollView>
//     </View>
//   );
// }

import React, { useEffect, useRef } from "react";
import { View, Text, ScrollView, StyleSheet, Animated } from "react-native";
import { useRouter } from "expo-router";

import { useAppTheme } from "../src/theme/ThemeContext";
import { typography, radii } from "../src/theme/tokens";
import Card from "../src/components/Card";
import { useLanguage } from "../src/context/LanguageContext";
import ScreenHeader from "../src/components/ScreenHeader";
import { textScale, sansWeight } from "../src/theme/typography";
import type { TranslationKey } from "../src/i18n/translations";

type Member = {
  name: string;
  roleKey: TranslationKey;
};

const LEADERSHIP_TEAM: Member[] = [
  { name: "Mubashir Jamil", roleKey: "teamRoleFounder" },
  { name: "Arman Khalil", roleKey: "teamRoleCoFounder" },
  { name: "Musayyab Atta Muhammad", roleKey: "teamRoleDirector" },
  { name: "Muhammad Asif Sharif", roleKey: "teamRoleCoo" },
  { name: "Muhammad Abu Bakar Khan Babar", roleKey: "headOfEngineering" },
  { name: "Muhammad Fazeel Khan", roleKey: "teamRoleHeadOfProduct" },
  { name: "Salman Ahmad", roleKey: "teamRoleMarketingHead" },
  { name: "Saqlain Irshad", roleKey: "teamRoleDigitalMarketingLead" },
];

const SUPPORT_TEAM: Member[] = [
  { name: "Jamal Khalil", roleKey: "teamRoleSupportManager" },
  { name: "Noman Jamil", roleKey: "teamRoleSupportSpecialist" },
  { name: "Faizan Arshad", roleKey: "teamRoleSupportSpecialist" },
];

const initials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.charAt(0) ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : "";

  return (first + last).toUpperCase();
};

/* -------------------------------------------------------
   DECORATIVE SECTION HEADING
------------------------------------------------------- */

function TeamSectionHeading({
  title,
  subtitle,
  accent,
}: {
  title: string;
  subtitle?: string;
  accent: string;
}) {
  return (
    <View style={styles.sectionHeading}>
      <View style={styles.headingRow}>
        <View style={[styles.headingLine, { backgroundColor: accent }]} />

        <View style={[styles.headingOrnament, { borderColor: accent }]}>
          <View
            style={[styles.headingOrnamentDot, { backgroundColor: accent }]}
          />
        </View>

        <Text style={[styles.sectionTitle, { color: accent }]}>{title}</Text>

        <View style={[styles.headingOrnament, { borderColor: accent }]}>
          <View
            style={[styles.headingOrnamentDot, { backgroundColor: accent }]}
          />
        </View>

        <View style={[styles.headingLine, { backgroundColor: accent }]} />
      </View>

      {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

/* -------------------------------------------------------
   MEMBER CARD
------------------------------------------------------- */

function TeamMemberCard({
  member,
  index,
  accent,
  animatedValue,
  isRTL,
  theme,
  t,
}: {
  member: Member;
  index: number;
  accent: string;
  animatedValue: Animated.Value;
  isRTL: boolean;
  theme: any;
  t: (key: TranslationKey) => string;
}) {
  const animatedStyle = {
    opacity: animatedValue,
    transform: [
      {
        translateY: animatedValue.interpolate({
          inputRange: [0, 1],
          outputRange: [18, 0],
        }),
      },
      {
        scale: animatedValue.interpolate({
          inputRange: [0, 1],
          outputRange: [0.97, 1],
        }),
      },
    ],
  };

  return (
    <Animated.View style={animatedStyle}>
      <Card
        style={[
          styles.memberCard,
          {
            flexDirection: isRTL ? "row-reverse" : "row",
            borderColor: "#E3ECE9",
          },
        ]}
      >
        {/* AVATAR */}

        <View
          style={[
            styles.avatarOuter,
            {
              borderColor: accent + "55",
              marginLeft: isRTL ? 0 : 13,
              marginRight: isRTL ? 13 : 0,
            },
          ]}
        >
          <View style={[styles.avatar, { backgroundColor: accent }]}>
            <Text style={styles.avatarInitials}>{initials(member.name)}</Text>
          </View>

          <View style={[styles.avatarStatus, { backgroundColor: accent }]} />
        </View>

        {/* MEMBER INFORMATION */}

        <View style={styles.memberInfo}>
          <Text
            style={[
              styles.memberName,
              {
                color: theme.textPrimary,
                textAlign: isRTL ? "right" : "left",
              },
            ]}
          >
            {member.name}
          </Text>

          <View
            style={[
              styles.roleContainer,
              {
                flexDirection: isRTL ? "row-reverse" : "row",
                alignSelf: isRTL ? "flex-end" : "flex-start",
              },
            ]}
          >
            <View style={[styles.roleDot, { backgroundColor: accent }]} />

            <Text
              style={[
                styles.memberRole,
                {
                  color: theme.textSecondary,
                  textAlign: isRTL ? "right" : "left",
                },
              ]}
            >
              {t(member.roleKey)}
            </Text>
          </View>
        </View>

        {/* MEMBER NUMBER */}

        <View
          style={[
            styles.memberNumber,
            {
              backgroundColor: accent + "12",
              marginLeft: isRTL ? 0 : 7,
              marginRight: isRTL ? 7 : 0,
            },
          ]}
        >
          <Text style={[styles.memberNumberText, { color: accent }]}>
            {String(index + 1).padStart(2, "0")}
          </Text>
        </View>
      </Card>
    </Animated.View>
  );
}

/* -------------------------------------------------------
   TEAM SCREEN
------------------------------------------------------- */

export default function Team() {
  const { theme } = useAppTheme();
  const { t, isRTL } = useLanguage();
  const router = useRouter();

  const totalMembers = LEADERSHIP_TEAM.length + SUPPORT_TEAM.length;

  const animations = useRef<Animated.Value[]>([]);

  if (animations.current.length !== totalMembers) {
    animations.current = Array.from(
      { length: totalMembers },
      () => new Animated.Value(0),
    );
  }

  useEffect(() => {
    const animation = Animated.stagger(
      65,
      animations.current.map((value) =>
        Animated.timing(value, {
          toValue: 1,
          duration: 430,
          useNativeDriver: true,
        }),
      ),
    );

    animation.start();

    return () => {
      animation.stop();
    };
  }, []);

  const leadershipAccent = theme.secondary;
  const supportAccent = theme.buttonBottom;

  /* -----------------------------------------------------
     TEAM SECTION
  ----------------------------------------------------- */

  const renderSection = (
    titleKey: TranslationKey,
    members: Member[],
    accent: string,
    startIndex: number,
  ) => {
    return (
      <View style={styles.teamSection}>
        <TeamSectionHeading title={t(titleKey)} accent={accent} />

        <View style={styles.membersList}>
          {members.map((member, index) => (
            <TeamMemberCard
              key={member.name}
              member={member}
              index={index}
              accent={accent}
              animatedValue={animations.current[startIndex + index]}
              isRTL={isRTL}
              theme={theme}
              t={t}
            />
          ))}
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.bg }]}>
      <ScreenHeader title={t("ourTeamTitle")} onBack={() => router.back()} />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* INTRODUCTION */}

        <View
          style={[
            styles.introCard,
            {
              flexDirection: isRTL ? "row-reverse" : "row",
              borderColor: leadershipAccent + "40",
            },
          ]}
        >
          <View style={styles.introContent}>
            <Text
              style={[
                styles.introEyebrow,
                {
                  color: leadershipAccent,
                  textAlign: isRTL ? "right" : "left",
                },
              ]}
            >
              {t("ourTeamTitle").toUpperCase()}
            </Text>

            <Text
              style={[
                styles.introTitle,
                {
                  color: theme.textPrimary,
                  textAlign: isRTL ? "right" : "left",
                },
              ]}
            >
              {t("teamTagline")}
            </Text>

            <View
              style={[
                styles.introAccent,
                {
                  backgroundColor: leadershipAccent,
                  alignSelf: isRTL ? "flex-end" : "flex-start",
                },
              ]}
            />
          </View>

          <View
            style={[
              styles.introDecoration,
              {
                borderColor: leadershipAccent + "35",
              },
            ]}
          >
            <View
              style={[
                styles.introDecorationInner,
                { backgroundColor: leadershipAccent },
              ]}
            >
              <Text style={styles.introDecorationText}>{totalMembers}</Text>
            </View>
          </View>
        </View>

        {/* LEADERSHIP */}

        {renderSection(
          "teamLeadershipTitle",
          LEADERSHIP_TEAM,
          leadershipAccent,
          0,
        )}

        {/* SUPPORT */}

        {renderSection(
          "teamSupportTitle",
          SUPPORT_TEAM,
          supportAccent,
          LEADERSHIP_TEAM.length,
        )}

        {/* FOOTER */}

        <View style={[styles.footer, { borderTopColor: "#E3ECE9" }]}>
          <View
            style={[styles.footerAccent, { backgroundColor: leadershipAccent }]}
          />

          <Text
            style={[
              styles.footerText,
              {
                color: theme.textSecondary,
                textAlign: "center",
              },
            ]}
          >
            {t("teamTagline")}
          </Text>
        </View>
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
    paddingHorizontal: 17,
    paddingTop: 17,
    paddingBottom: 100,
  },

  /* INTRODUCTION */

  introCard: {
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderRadius: 24,
    padding: 18,
    marginBottom: 29,
    backgroundColor: "rgba(255,255,255,0.55)",
    overflow: "hidden",
  },

  introContent: {
    flex: 1,
    paddingRight: 8,
  },

  introEyebrow: {
    ...textScale("label"),
    fontFamily: sansWeight("bold"),
    letterSpacing: 1.5,
    marginBottom: 8,
  },

  introTitle: {
    ...typography.bodyBold,
    ...textScale("h3"),
    fontFamily: sansWeight("semibold"),
    lineHeight: 25,
  },

  introAccent: {
    width: 43,
    height: 3,
    borderRadius: 5,
    marginTop: 12,
  },

  introDecoration: {
    width: 67,
    height: 67,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },

  introDecorationInner: {
    width: 51,
    height: 51,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },

  introDecorationText: {
    color: "#FFFFFF",
    fontSize: 18,
    fontFamily: sansWeight("bold"),
  },

  /* SECTION */

  teamSection: {
    marginBottom: 25,
  },

  sectionHeading: {
    alignItems: "center",
    marginBottom: 17,
  },

  headingRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },

  headingLine: {
    flex: 1,
    height: 1.3,
    maxWidth: 65,
    borderRadius: 5,
    opacity: 0.5,
  },

  headingOrnament: {
    width: 9,
    height: 9,
    borderWidth: 1.5,
    borderRadius: 3,
    transform: [{ rotate: "45deg" }],
    alignItems: "center",
    justifyContent: "center",
  },

  headingOrnamentDot: {
    width: 3,
    height: 3,
    borderRadius: 3,
  },

  sectionTitle: {
    ...textScale("h3"),
    fontFamily: sansWeight("bold"),
    textAlign: "center",
  },

  sectionSubtitle: {
    ...textScale("bodySmall"),
    marginTop: 7,
    color: "#84938F",
    textAlign: "center",
  },

  /* MEMBER LIST */

  membersList: {
    gap: 11,
  },

  memberCard: {
    alignItems: "center",
    paddingHorizontal: 13,
    paddingVertical: 14,
    borderRadius: 19,
    borderWidth: 1,
    backgroundColor: "#FFFFFF",
    minHeight: 82,

    shadowColor: "#173B34",
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.055,
    shadowRadius: 9,
    elevation: 2,
  },

  /* AVATAR */

  avatarOuter: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1.5,
    padding: 3,
    position: "relative",
  },

  avatar: {
    flex: 1,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },

  avatarInitials: {
    color: "#FFFFFF",
    fontSize: 15,
    fontFamily: sansWeight("bold"),
    letterSpacing: 0.3,
  },

  avatarStatus: {
    position: "absolute",
    width: 10,
    height: 10,
    borderRadius: 5,
    right: 0,
    bottom: 1,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },

  /* MEMBER DETAILS */

  memberInfo: {
    flex: 1,
    marginLeft: 10,
    minWidth: 0,
  },

  memberName: {
    ...typography.bodyBold,
    ...textScale("body"),
    fontFamily: sansWeight("semibold"),
    lineHeight: 21,
    flexShrink: 1,
  },

  roleContainer: {
    alignItems: "center",
    marginTop: 5,
    gap: 6,
  },

  roleDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },

  memberRole: {
    ...textScale("bodySmall"),
    fontSize: 11,
    lineHeight: 17,
    flexShrink: 1,
  },

  /* NUMBER */

  memberNumber: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },

  memberNumberText: {
    fontSize: 10,
    fontFamily: sansWeight("bold"),
    letterSpacing: 0.5,
  },

  /* FOOTER */

  footer: {
    borderTopWidth: 1,
    alignItems: "center",
    paddingTop: 19,
    marginTop: 2,
  },

  footerAccent: {
    width: 32,
    height: 3,
    borderRadius: 5,
    marginBottom: 11,
  },

  footerText: {
    ...textScale("bodySmall"),
    lineHeight: 21,
  },
});
