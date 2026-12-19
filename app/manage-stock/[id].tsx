// import React, { useEffect, useState } from "react";
// import RequireAuth from "../../src/components/RequireAuth";
// import { View, Text, ScrollView, Pressable, StyleSheet } from "react-native";
// import { useLocalSearchParams, useRouter } from "expo-router";
// import { useAppTheme } from "../../src/theme/ThemeContext";
// import { typography, radii, bloodGroups } from "../../src/theme/tokens";
// import Button from "../../src/components/Button";
// import StatTile from "../../src/components/StatTile";
// import { directoryApi } from "../../src/api/directory";
// import { apiError } from "../../src/api/client";
// import { useLanguage } from "../../src/context/LanguageContext";
// import { useAlert } from "../../src/context/AlertContext";
// import { textStyle, textScale } from "../../src/theme/typography";

// function ManageStockScreen() {
//   const { theme } = useAppTheme();
//   const { t, isRTL } = useLanguage();
//   const alert = useAlert();
//   const router = useRouter();
//   const { id } = useLocalSearchParams<{ id: string }>();

//   const levels: { key: "high" | "medium" | "low" | "none"; label: string; color: (t: any) => string }[] = [
//     { key: "high", label: t("levelHigh"), color: (th) => th.success },
//     { key: "medium", label: t("levelMedium"), color: (th) => th.attention },
//     { key: "low", label: t("levelLow"), color: (th) => th.accent },
//     { key: "none", label: t("levelNone"), color: (th) => th.border },
//   ];

//   const [stock, setStock] = useState<Record<string, "high" | "medium" | "low" | "none">>(
//     Object.fromEntries(bloodGroups.map((g) => [g, "none"]))
//   );
//   // Last-saved snapshot, purely so the "Discard" button below can revert
//   // unsaved local edits — same data already fetched, no extra request.
//   const [savedStock, setSavedStock] = useState(stock);
//   const [saving, setSaving] = useState(false);

//   useEffect(() => {
//     directoryApi.list("bloodbanks").then((res) => {
//       const bank = (res.data.data ?? []).find((b: any) => b._id === id);
//       if (bank?.stock?.length) {
//         setStock((prev) => {
//           const next = { ...prev };
//           bank.stock.forEach((s: any) => { next[s.bloodGroup] = s.level; });
//           setSavedStock(next);
//           return next;
//         });
//       }
//     }).catch(() => {});
//   }, [id]);

//   const save = async () => {
//     setSaving(true);
//     try {
//       const payload = bloodGroups.map((g) => ({ bloodGroup: g, level: stock[g] }));
//       await directoryApi.updateStock(id, payload);
//       setSavedStock(stock);
//       alert(t("savedTitle"), t("stockUpdatedBody"));
//       router.back();
//     } catch (err: any) {
//       alert(t("couldntSave"), apiError(err).message);
//     } finally {
//       setSaving(false);
//     }
//   };

//   const discard = () => setStock(savedStock);

//   return (
//     <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: 20, paddingTop: 60, paddingBottom: 60 }}>
//       <Pressable onPress={() => router.back()} style={{ marginBottom: 16 }}>
//         <Text style={{ color: theme.textPrimary, ...textScale("h3") }}>←</Text>
//       </Pressable>
//       <Text style={[typography.h1, { color: theme.textPrimary, marginBottom: 6, textAlign: isRTL ? "right" : "left" }]}>{t("liveBloodStockTitle")}</Text>
//       <Text style={{ color: theme.textSecondary, marginBottom: 20, textAlign: isRTL ? "right" : "left" }}>
//         {t("stockLevelDesc")}
//       </Text>

//       {/* Summary row — computed from the same stock state below, not a
//           separate data source, so it can never drift out of sync. */}
//       <View style={{ flexDirection: "row", marginBottom: 20 }}>
//         <StatTile label={t("lowGroupsLabel")} value={Object.values(stock).filter((v) => v === "low").length} color={theme.accent} icon="alert-circle-outline" />
//         <StatTile label={t("groupsStockedLabel")} value={Object.values(stock).filter((v) => v !== "none").length} color={theme.success} icon="water-outline" />
//         <StatTile label={t("totalGroupsLabel")} value={bloodGroups.length} color={theme.secondary} icon="grid-outline" />
//       </View>

//       {bloodGroups.map((g) => (
//         <View key={g} style={{ marginBottom: 18 }}>
//           <Text style={[typography.bodyBold, { color: theme.textPrimary, marginBottom: 8 }]}>{g}</Text>
//           <View style={{ flexDirection: "row", gap: 8 }}>
//             {levels.map((l) => (
//               <Pressable
//                 key={l.key}
//                 onPress={() => setStock((s) => ({ ...s, [g]: l.key }))}
//                 style={[
//                   styles.levelBtn,
//                   { borderColor: stock[g] === l.key ? l.color(theme) : theme.border, backgroundColor: stock[g] === l.key ? l.color(theme) + "22" : theme.surface },
//                 ]}
//               >
//                 <Text style={{ color: stock[g] === l.key ? l.color(theme) : theme.textSecondary, ...textStyle("bodySmall", "bold") }}>{l.label}</Text>
//               </Pressable>
//             ))}
//           </View>
//         </View>
//       ))}

//       <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
//         <Button label={t("discardLabel")} variant="outline" onPress={discard} style={{ flex: 1 }} />
//         <Button label={t("saveStockLevels")} onPress={save} loading={saving} style={{ flex: 1 }} />
//       </View>
//     </ScrollView>
//   );
// }

// const styles = StyleSheet.create({
//   levelBtn: { flex: 1, height: 40, borderRadius: radii.md, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
// });

// // Authenticated-only route: signed-out visitors are redirected, never shown it.
// export default function ManageStock() {
//   return (
//     <RequireAuth redirectTo="/login">
//       <ManageStockScreen />
//     </RequireAuth>
//   );
// }

import React, { useEffect, useRef, useState } from "react";
import RequireAuth from "../../src/components/RequireAuth";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  Animated,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAppTheme } from "../../src/theme/ThemeContext";
import { bloodGroups } from "../../src/theme/tokens";
import Button from "../../src/components/Button";
import { DetailHeader } from "../../src/components/DesignKit";
import { directoryApi } from "../../src/api/directory";
import { apiError } from "../../src/api/client";
import { useLanguage } from "../../src/context/LanguageContext";
import { useAlert } from "../../src/context/AlertContext";
import { textStyle } from "../../src/theme/typography";
import Icon from "../../src/components/Icon";

type StockLevel = "high" | "medium" | "low" | "none";

const LEVELS: {
  key: StockLevel;
  labelKey: string;
  colorKey: "success" | "attention" | "accent" | "border";
  icon: string;
}[] = [
  {
    key: "high",
    labelKey: "levelHigh",
    colorKey: "success",
    icon: "checkCircle",
  },
  {
    key: "medium",
    labelKey: "levelMedium",
    colorKey: "attention",
    icon: "waterDrop",
  },
  {
    key: "low",
    labelKey: "levelLow",
    colorKey: "accent",
    icon: "warning",
  },
  {
    key: "none",
    labelKey: "levelNone",
    colorKey: "border",
    icon: "removeCircle",
  },
];

function SectionDivider({ title }: { title: string }) {
  const { theme } = useAppTheme();

  return (
    <View style={styles.sectionDivider}>
      <View
        style={[styles.sectionLine, { backgroundColor: theme.primary + "75" }]}
      />
      <Text style={[styles.sectionStar, { color: theme.primary }]}>✦</Text>
      <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
        {title}
      </Text>
      <Text style={[styles.sectionStar, { color: theme.primary }]}>✦</Text>
      <View
        style={[styles.sectionLine, { backgroundColor: theme.primary + "75" }]}
      />
    </View>
  );
}

function ManageStockScreen() {
  const { theme } = useAppTheme();
  const { t, isRTL } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [stock, setStock] = useState<Record<string, StockLevel>>(
    Object.fromEntries(bloodGroups.map((g) => [g, "none"])) as Record<
      string,
      StockLevel
    >,
  );

  // Snapshot of the last successfully loaded/saved values.
  const [savedStock, setSavedStock] = useState(stock);
  const [saving, setSaving] = useState(false);

  const animations = useRef(
    bloodGroups.map(() => new Animated.Value(0)),
  ).current;

  useEffect(() => {
    Animated.stagger(
      65,
      animations.map((value) =>
        Animated.spring(value, {
          toValue: 1,
          useNativeDriver: true,
          damping: 18,
          stiffness: 125,
          mass: 0.85,
        }),
      ),
    ).start();
  }, [animations]);

  useEffect(() => {
    directoryApi
      .list("bloodbanks")
      .then((res) => {
        const bank = (res.data.data ?? []).find((b: any) => b._id === id);

        if (bank?.stock?.length) {
          setStock((prev) => {
            const next = { ...prev };

            bank.stock.forEach((s: any) => {
              next[s.bloodGroup] = s.level;
            });

            setSavedStock({ ...next });
            return next;
          });
        }
      })
      .catch(() => {});
  }, [id]);

  const save = async () => {
    setSaving(true);

    try {
      const payload = bloodGroups.map((g) => ({
        bloodGroup: g,
        level: stock[g],
      }));

      await directoryApi.updateStock(id, payload);

      setSavedStock({ ...stock });

      alert(t("savedTitle"), t("stockUpdatedBody"));
      router.back();
    } catch (err: any) {
      alert(t("couldntSave"), apiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    setStock({ ...savedStock });
  };

  const getLevelColor = (key: (typeof LEVELS)[number]["colorKey"]) => {
    return theme[key];
  };

  const lowCount = Object.values(stock).filter(
    (value) => value === "low",
  ).length;

  const stockedCount = Object.values(stock).filter(
    (value) => value !== "none",
  ).length;

  const hasChanges = bloodGroups.some(
    (group) => stock[group] !== savedStock[group],
  );

  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  const summaryItems = [
    {
      label: t("lowGroupsLabel"),
      value: lowCount,
      color: theme.accent,
      icon: "warning",
    },
    {
      label: t("groupsStockedLabel"),
      value: stockedCount,
      color: theme.success,
      icon: "waterDrop",
    },
    {
      label: t("totalGroupsLabel"),
      value: bloodGroups.length,
      color: theme.secondary,
      icon: "bloodtype",
    },
  ];

  return (
    <View style={[styles.screen, { backgroundColor: theme.bg }]}>
      <DetailHeader
        title={t("liveBloodStockTitle")}
        onBack={() => router.back()}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Intro */}
        <View
          style={[
            styles.hero,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
            },
          ]}
        >
          <View
            pointerEvents="none"
            style={[styles.heroOrb, { backgroundColor: theme.primary + "0C" }]}
          />

          <View style={styles.heroIcon}>
            <Icon symbol="bloodtype" size="large" color={theme.primary} />
          </View>

          <Text style={[styles.heroTitle, { color: theme.textPrimary }]}>
            {t("liveBloodStockTitle")}
          </Text>

          <Text
            style={[styles.heroDescription, { color: theme.textSecondary }]}
          >
            {t("stockLevelDesc")}
          </Text>

          <View
            style={[styles.heroAccent, { backgroundColor: theme.primary }]}
          />
        </View>

        {/* Summary */}
        <SectionDivider title={t("totalGroupsLabel")} />

        <View style={styles.summaryList}>
          {summaryItems.map((item, index) => (
            <View
              key={item.label}
              style={[
                styles.summaryCard,
                {
                  flexDirection: rowDir,
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                },
              ]}
            >
              <View
                style={[
                  styles.summaryIcon,
                  { backgroundColor: item.color + "16" },
                ]}
              >
                <Icon symbol={item.icon} size="medium" color={item.color} />
              </View>

              <View style={styles.summaryText}>
                <Text
                  style={[
                    styles.summaryLabel,
                    {
                      color: theme.textSecondary,
                      textAlign: align,
                    },
                  ]}
                >
                  {item.label}
                </Text>

                <Text
                  style={[
                    styles.summaryValue,
                    { color: item.color, textAlign: align },
                  ]}
                >
                  {item.value}
                </Text>
              </View>

              <View
                style={[styles.summaryAccent, { backgroundColor: item.color }]}
              />
            </View>
          ))}
        </View>

        {/* Blood groups */}
        <SectionDivider title={t("bloodGroupLabel2")} />

        <Text
          style={[
            styles.gridDescription,
            { color: theme.textSecondary, textAlign: align },
          ]}
        >
          {t("stockLevelDesc")}
        </Text>

        <View style={[styles.bloodGrid, { flexDirection: rowDir }]}>
          {bloodGroups.map((group, index) => {
            const animation = animations[index];

            return (
              <Animated.View
                key={group}
                style={[
                  styles.bloodCard,
                  {
                    backgroundColor: theme.surface,
                    borderColor:
                      stock[group] === "none"
                        ? theme.border
                        : getLevelColor(
                            LEVELS.find((level) => level.key === stock[group])!
                              .colorKey,
                          ) + "75",
                    opacity: animation,
                    transform: [
                      {
                        translateY: animation.interpolate({
                          inputRange: [0, 1],
                          outputRange: [18, 0],
                        }),
                      },
                      {
                        scale: animation.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.97, 1],
                        }),
                      },
                    ],
                  },
                ]}
              >
                <View style={[styles.bloodCardTop, { flexDirection: rowDir }]}>
                  <View
                    style={[
                      styles.bloodIcon,
                      {
                        backgroundColor: theme.primary + "12",
                      },
                    ]}
                  >
                    <Icon
                      symbol="bloodtype"
                      size="medium"
                      color={theme.primary}
                    />
                  </View>

                  <Text
                    style={[styles.bloodGroup, { color: theme.textPrimary }]}
                  >
                    {group}
                  </Text>
                </View>

                <View
                  style={[
                    styles.selectedStatus,
                    {
                      backgroundColor:
                        getLevelColor(
                          LEVELS.find((level) => level.key === stock[group])!
                            .colorKey,
                        ) + "14",
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.statusDot,
                      {
                        backgroundColor: getLevelColor(
                          LEVELS.find((level) => level.key === stock[group])!
                            .colorKey,
                        ),
                      },
                    ]}
                  />

                  <Text
                    numberOfLines={1}
                    style={[
                      styles.selectedStatusText,
                      {
                        color: getLevelColor(
                          LEVELS.find((level) => level.key === stock[group])!
                            .colorKey,
                        ),
                      },
                    ]}
                  >
                    {t(
                      LEVELS.find((level) => level.key === stock[group])!
                        .labelKey,
                    )}
                  </Text>
                </View>

                <View style={[styles.optionsGrid, { flexDirection: rowDir }]}>
                  {LEVELS.map((level) => {
                    const active = stock[group] === level.key;
                    const color = getLevelColor(level.colorKey);

                    return (
                      <Pressable
                        key={level.key}
                        onPress={() =>
                          setStock((previous) => ({
                            ...previous,
                            [group]: level.key,
                          }))
                        }
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={({ pressed }) => [
                          styles.levelButton,
                          {
                            backgroundColor: active ? color + "19" : theme.bg,
                            borderColor: active ? color : theme.border,
                            opacity: pressed ? 0.75 : 1,
                          },
                        ]}
                      >
                        <Text
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          style={[
                            styles.levelButtonText,
                            {
                              color: active ? color : theme.textSecondary,
                            },
                          ]}
                        >
                          {t(level.labelKey)}
                        </Text>

                        {active && (
                          <View
                            style={[
                              styles.activeIndicator,
                              { backgroundColor: color },
                            ]}
                          />
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              </Animated.View>
            );
          })}
        </View>

        {/* Actions */}
        <SectionDivider title={t("saveStockLevels")} />

        <View style={styles.actions}>
          <Button
            label={t("saveStockLevels")}
            onPress={save}
            loading={saving}
            style={styles.saveButton}
          />

          <Button
            label={t("discardLabel")}
            variant="outline"
            onPress={discard}
            style={styles.discardButton}
          />
        </View>
      </ScrollView>
    </View>
  );
}

export default function ManageStock() {
  return (
    <RequireAuth redirectTo="/login">
      <ManageStockScreen />
    </RequireAuth>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 17,
    paddingTop: 15,
    paddingBottom: 48,
  },

  hero: {
    borderWidth: 1,
    borderRadius: 28,
    padding: 21,
    alignItems: "center",
    overflow: "hidden",
    marginBottom: 9,
    shadowColor: "#172033",
    shadowOpacity: 0.065,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  heroOrb: {
    position: "absolute",
    width: 180,
    height: 180,
    borderRadius: 90,
    top: -115,
    right: -65,
  },
  heroIcon: {
    width: 57,
    height: 57,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
    backgroundColor: "#FCEBEC",
  },
  heroTitle: {
    ...textStyle("h3", "bold"),
    textAlign: "center",
  },
  heroDescription: {
    ...textStyle("bodySmall"),
    textAlign: "center",
    lineHeight: 20,
    marginTop: 7,
  },
  heroAccent: {
    width: 42,
    height: 4,
    borderRadius: 5,
    marginTop: 16,
  },

  sectionDivider: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    marginTop: 27,
    marginBottom: 17,
  },
  sectionLine: {
    flex: 1,
    height: 1.5,
    borderRadius: 5,
  },
  sectionStar: {
    fontSize: 17,
    fontWeight: "700",
  },
  sectionTitle: {
    ...textStyle("body", "bold"),
    textAlign: "center",
  },

  summaryList: {
    gap: 9,
  },
  summaryCard: {
    minHeight: 72,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: "center",
    overflow: "hidden",
  },
  summaryIcon: {
    width: 43,
    height: 43,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryText: {
    flex: 1,
    marginHorizontal: 13,
  },
  summaryLabel: {
    ...textStyle("caption", "medium"),
  },
  summaryValue: {
    ...textStyle("h3", "bold"),
    marginTop: 1,
  },
  summaryAccent: {
    width: 4,
    height: 34,
    borderRadius: 5,
  },

  gridDescription: {
    ...textStyle("caption"),
    marginTop: -6,
    marginBottom: 14,
    lineHeight: 19,
  },
  bloodGrid: {
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 11,
  },
  bloodCard: {
    width: "48%",
    borderRadius: 23,
    borderWidth: 1.2,
    padding: 12,
    marginBottom: 2,
    shadowColor: "#172033",
    shadowOpacity: 0.045,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  bloodCardTop: {
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 11,
  },
  bloodIcon: {
    width: 35,
    height: 35,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  bloodGroup: {
    ...textStyle("h3", "bold"),
  },
  selectedStatus: {
    minHeight: 29,
    borderRadius: 30,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
    marginBottom: 12,
    gap: 5,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 4,
  },
  selectedStatusText: {
    ...textStyle("caption", "semibold"),
  },
  optionsGrid: {
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 7,
  },
  levelButton: {
    width: "48%",
    minHeight: 38,
    borderRadius: 13,
    borderWidth: 1.2,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
  levelButtonText: {
    ...textStyle("caption", "semibold"),
    textAlign: "center",
  },
  activeIndicator: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 5,
    height: 5,
    borderRadius: 3,
  },

  actions: {
    gap: 11,
    marginTop: 3,
  },
  saveButton: {
    minHeight: 54,
    borderRadius: 30,
  },
  discardButton: {
    minHeight: 51,
    borderRadius: 30,
  },
});
