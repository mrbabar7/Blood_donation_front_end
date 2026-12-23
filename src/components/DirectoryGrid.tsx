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

export type DirType = "bloodbanks" | "hospitals" | "ambulances";

export const DIRECTORY_TYPES: DirType[] = [
  "bloodbanks",
  "hospitals",
  "ambulances",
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
  wide = false,
}: {
  type: DirType;
  onPress: () => void;
  index?: number;
  wide?: boolean;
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
  }[type];

  const align = isRTL ? "right" : "left";

  return (
    <FadeUp delay={index * 65} style={wide ? styles.dirWide : styles.dirWrap}>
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
            // An odd last tile spans the full row so the grid never shows an empty slot.
            wide={DIRECTORY_TYPES.length % 2 === 1 && index === DIRECTORY_TYPES.length - 1}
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

  dirWide: {
    width: "100%",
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
