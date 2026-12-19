// import React from "react";
// import { View, Text, Pressable, StyleSheet } from "react-native";
// import { useRouter } from "expo-router";
// import { Card as DCard, SectionLabel } from "./DesignKit";
// import { useDesign } from "../theme/redesign";
// import { useLanguage } from "../context/LanguageContext";
// import { textStyle } from "../theme/typography";
// import Icon from "./Icon";
// import FadeUp from "./FadeUp";
// import GradientTile from "./GradientTile";

// export type DirType = "bloodbanks" | "hospitals" | "ambulances" | "ngos";
// export const DIRECTORY_TYPES: DirType[] = ["bloodbanks", "hospitals", "ambulances", "ngos"];

// function DirectoryTile({ type, onPress, index = 0 }: { type: DirType; onPress: () => void; index?: number }) {
//   const d = useDesign();
//   const { t, isRTL } = useLanguage();
//   const meta = {
//     bloodbanks: { title: t("orgTypeBloodbanks"), sub: t("orgDescBloodbanks"), kind: "red" as const, icon: <Icon symbol="bloodtype" size={24} color="#FFFFFF" /> },
//     hospitals: { title: t("orgTypeHospitals"), sub: t("orgDescHospitals"), kind: "teal" as const, icon: <Icon name="medkit-outline" size="medium" color="#FFFFFF" /> },
//     ambulances: { title: t("orgTypeAmbulances"), sub: t("orgDescAmbulances"), kind: "amber" as const, icon: <Icon name="location-outline" size="medium" color="#FFFFFF" /> },
//     ngos: { title: t("orgTypeNgos"), sub: t("orgDescNgos"), kind: "indigo" as const, icon: <Icon symbol="groups" size={24} color="#FFFFFF" /> },
//   }[type];
//   const align = isRTL ? "right" : "left";
//   const wide = type === "bloodbanks";
//   const bars = [["#2EC4AA", 22], ["#EA5D72", 34], ["#F6A94F", 16], ["#717DEB", 28]] as const;
//   return (
//     <FadeUp delay={index * 70} style={wide ? styles.dirWide : styles.dirWrap}>
//       <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={meta.title}>
//         {({ pressed }) =>
//           wide ? (
//             <DCard style={[styles.wideCard, { flexDirection: isRTL ? "row-reverse" : "row" }, pressed && { transform: [{ translateY: 2 }], opacity: 0.92 }]}>
//               <GradientTile kind={meta.kind} size={48}>{meta.icon}</GradientTile>
//               <View style={[{ flex: 1 }, isRTL ? { marginRight: 14 } : { marginLeft: 14 }]}>
//                 <Text numberOfLines={1} style={[styles.dirTitle, { color: d.ink, textAlign: align }]}>{meta.title}</Text>
//                 <Text numberOfLines={3} style={[styles.dirSub, { color: d.text2, textAlign: align }]}>{meta.sub}</Text>
//               </View>
//               <View style={{ flexDirection: "row", alignItems: "flex-end", height: 40, marginHorizontal: 6 }}>
//                 {bars.map(([c, h], i) => (
//                   <View key={i} style={{ width: 5, height: h, borderRadius: 3, backgroundColor: c, marginHorizontal: 2 }} />
//                 ))}
//               </View>
//             </DCard>
//           ) : (
//             <DCard style={[styles.dirTile, pressed && { transform: [{ translateY: 2 }], opacity: 0.92 }]}>
//               <View style={{ alignSelf: isRTL ? "flex-end" : "flex-start", marginBottom: 10 }}>
//                 <GradientTile kind={meta.kind} size={44}>{meta.icon}</GradientTile>
//               </View>
//               <Text numberOfLines={1} style={[styles.dirTitle, { color: d.ink, textAlign: align }]}>{meta.title}</Text>
//               <Text numberOfLines={3} style={[styles.dirSub, { color: d.text2, textAlign: align }]}>{meta.sub}</Text>
//             </DCard>
//           )
//         }
//       </Pressable>
//     </FadeUp>
//   );
// }

// /** "Directories" label + the 2x2 grid of Blood Banks / Hospitals / Ambulances / NGOs. */
// export default function DirectoryGrid() {
//   const { t } = useLanguage();
//   const router = useRouter();
//   return (
//     <>
//       <SectionLabel style={{ marginBottom: 10 }}>{t("directoriesLabel")}</SectionLabel>
//       <View style={styles.grid}>
//         {DIRECTORY_TYPES.map((ty, i) => (
//           <DirectoryTile key={ty} type={ty} index={i} onPress={() => router.push({ pathname: "/directory/[type]", params: { type: ty } })} />
//         ))}
//       </View>
//     </>
//   );
// }

// const styles = StyleSheet.create({
//   grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", marginBottom: 6 },
//   dirWide: { width: "100%", marginBottom: 10 },
//   dirWrap: { width: "31.8%", marginBottom: 10 },
//   wideCard: { padding: 14, alignItems: "center" },
//   dirTile: { padding: 12, minHeight: 150 },
//   dirIcon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", marginBottom: 10 },
//   dirTitle: { ...textStyle("body", "semibold") },
//   dirSub: { ...textStyle("bodySmall"), marginTop: 2 },
// });

import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { useRouter } from "expo-router";

import { Card as DCard } from "./DesignKit";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { textStyle } from "../theme/typography";
import Icon from "./Icon";
import FadeUp from "./FadeUp";
import GradientTile from "./GradientTile";

export type DirType = "bloodbanks" | "hospitals" | "ambulances" | "ngos";

export const DIRECTORY_TYPES: DirType[] = [
  "bloodbanks",
  "hospitals",
  "ambulances",
  "ngos",
];

/* -------------------------------------------------------
   DIRECTORY SECTION HEADING
------------------------------------------------------- */

function DirectoryHeading() {
  const d = useDesign();
  const { t } = useLanguage();

  return (
    <View style={styles.headingContainer}>
      <View style={styles.headingDecoration}>
        <View
          style={[styles.headingLine, { backgroundColor: d.teal || "#148B79" }]}
        />

        <View
          style={[styles.headingDot, { borderColor: d.teal || "#148B79" }]}
        />

        <Text style={[styles.headingStar, { color: d.teal || "#148B79" }]}>
          ✦
        </Text>
      </View>

      <Text numberOfLines={1} style={[styles.headingText, { color: d.ink }]}>
        {t("directoriesLabel")}
      </Text>

      <View style={[styles.headingDecoration, styles.rightDecoration]}>
        <Text style={[styles.headingStar, { color: d.teal || "#148B79" }]}>
          ✦
        </Text>

        <View
          style={[styles.headingDot, { borderColor: d.teal || "#148B79" }]}
        />

        <View
          style={[styles.headingLine, { backgroundColor: d.teal || "#148B79" }]}
        />
      </View>
    </View>
  );
}

/* -------------------------------------------------------
   DIRECTORY CARD
------------------------------------------------------- */

function DirectoryTile({
  type,
  onPress,
  index = 0,
}: {
  type: DirType;
  onPress: () => void;
  index?: number;
}) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();

  const meta = {
    bloodbanks: {
      title: t("orgTypeBloodbanks"),
      sub: t("orgDescBloodbanks"),
      kind: "red" as const,
      icon: <Icon symbol="bloodtype" size={25} color="#FFFFFF" />,
    },

    hospitals: {
      title: t("orgTypeHospitals"),
      sub: t("orgDescHospitals"),
      kind: "teal" as const,
      icon: <Icon name="medkit-outline" size="medium" color="#FFFFFF" />,
    },

    ambulances: {
      title: t("orgTypeAmbulances"),
      sub: t("orgDescAmbulances"),
      kind: "amber" as const,
      icon: <Icon name="location-outline" size="medium" color="#FFFFFF" />,
    },

    ngos: {
      title: t("orgTypeNgos"),
      sub: t("orgDescNgos"),
      kind: "indigo" as const,
      icon: <Icon symbol="groups" size={25} color="#FFFFFF" />,
    },
  }[type];

  const align = isRTL ? "right" : "left";

  return (
    <FadeUp delay={index * 65} style={styles.dirWrap}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={meta.title}
        style={styles.pressable}
      >
        {({ pressed }) => (
          <DCard style={[styles.dirCard, pressed && styles.cardPressed]}>
            {/* Icon */}
            <View
              style={[
                styles.iconContainer,
                isRTL ? styles.iconRTL : styles.iconLTR,
              ]}
            >
              <GradientTile kind={meta.kind} size={49}>
                {meta.icon}
              </GradientTile>
            </View>

            {/* Directory title */}
            <Text
              numberOfLines={2}
              ellipsizeMode="tail"
              style={[
                styles.dirTitle,
                {
                  color: d.ink,
                  textAlign: align,
                },
              ]}
            >
              {meta.title}
            </Text>

            {/* Directory description */}
            <Text
              numberOfLines={3}
              ellipsizeMode="tail"
              style={[
                styles.dirSub,
                {
                  color: d.text2,
                  textAlign: align,
                },
              ]}
            >
              {meta.sub}
            </Text>

            {/* Bottom decorative indicator */}
            <View
              style={[
                styles.cardIndicator,
                {
                  backgroundColor: d.teal || "#148B79",
                },
                isRTL ? { alignSelf: "flex-end" } : { alignSelf: "flex-start" },
              ]}
            />
          </DCard>
        )}
      </Pressable>
    </FadeUp>
  );
}

/* -------------------------------------------------------
   DIRECTORY GRID
------------------------------------------------------- */

export default function DirectoryGrid() {
  const router = useRouter();

  return (
    <View style={styles.container}>
      <DirectoryHeading />

      <View style={styles.grid}>
        {DIRECTORY_TYPES.map((type, index) => (
          <DirectoryTile
            key={type}
            type={type}
            index={index}
            onPress={() =>
              router.push({
                pathname: "/directory/[type]",
                params: { type },
              })
            }
          />
        ))}
      </View>
    </View>
  );
}

/* -------------------------------------------------------
   STYLES
------------------------------------------------------- */

const styles = StyleSheet.create({
  container: {
    width: "100%",
    marginBottom: 8,
  },

  /* Heading */

  headingContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 17,
    paddingHorizontal: 4,
  },

  headingDecoration: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 7,
  },

  rightDecoration: {
    justifyContent: "flex-start",
  },

  headingLine: {
    flex: 1,
    height: 2,
    maxWidth: 48,
    borderRadius: 10,
    opacity: 0.48,
  },

  headingDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    borderWidth: 1.5,
    opacity: 0.75,
  },

  headingStar: {
    fontSize: 13,
    fontWeight: "700",
  },

  headingText: {
    ...textStyle("body", "bold"),
    fontSize: 16,
    letterSpacing: 1.1,
    textAlign: "center",
    marginHorizontal: 11,
  },

  /* Grid */

  grid: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 12,
  },

  dirWrap: {
    width: "48.3%",
  },

  pressable: {
    width: "100%",
  },

  /* Cards */

  dirCard: {
    width: "100%",
    height: 190,
    padding: 14,
    overflow: "hidden",
  },

  cardPressed: {
    transform: [{ scale: 0.98 }],
    opacity: 0.92,
  },

  iconContainer: {
    width: "100%",
    marginBottom: 12,
  },

  iconLTR: {
    alignItems: "flex-start",
  },

  iconRTL: {
    alignItems: "flex-end",
  },

  dirTitle: {
    ...textStyle("body", "semibold"),
    fontSize: 15,
    lineHeight: 21,
    minHeight: 21,
  },

  dirSub: {
    ...textStyle("bodySmall"),
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 5,
  },

  cardIndicator: {
    width: 25,
    height: 3,
    borderRadius: 5,
    opacity: 0.65,
    marginTop: "auto",
  },
});
