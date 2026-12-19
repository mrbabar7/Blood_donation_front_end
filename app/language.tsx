import React from "react";
import { View, Text, Pressable, ScrollView, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { useLanguage } from "../src/context/LanguageContext";
import { Card, DetailHeader, SectionLabel } from "../src/components/DesignKit";
import { useDesign } from "../src/theme/redesign";
import { BUTTON_RADIUS } from "../src/theme/tokens";
import { textStyle } from "../src/theme/typography";
import Icon from "../src/components/Icon";

// Language (screen 45b): pick English or Urdu (live, via LanguageContext), with
// a fixed Urdu right-to-left preview so people can see the mirrored layout
// before they switch. The preview is always RTL, whatever language is active.
export default function Language() {
  const d = useDesign();
  const router = useRouter();
  const { language, setLanguage, t, isRTL } = useLanguage();
  const align = isRTL ? "right" : "left";
  const rowDir = isRTL ? "row-reverse" : "row";

  const options = [
    { code: "en" as const, label: "English", sub: t("lgEnglishSub") },
    { code: "ur" as const, label: t("lgUrdu"), sub: t("lgUrduSub") },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <DetailHeader title={t("lgTitle")} onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.intro, { color: d.text2, textAlign: align }]}>
          {t("lgIntro")}
        </Text>

        <Card style={{ overflow: "hidden" }}>
          {options.map((o, i) => {
            const on = language === o.code;
            return (
              <Pressable
                key={o.code}
                onPress={() => setLanguage(o.code)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                style={[
                  styles.optRow,
                  { flexDirection: rowDir },
                  i > 0 && { borderTopWidth: 1, borderTopColor: d.divider },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.optLabel,
                      { color: d.ink, textAlign: align },
                    ]}
                  >
                    {o.label}
                  </Text>
                  <Text
                    style={[
                      styles.optSub,
                      { color: d.muted, textAlign: align },
                    ]}
                  >
                    {o.sub}
                  </Text>
                </View>
                <View
                  style={[
                    styles.radio,
                    { borderColor: on ? d.teal : d.border },
                  ]}
                >
                  {on && (
                    <View
                      style={[styles.radioDot, { backgroundColor: d.teal }]}
                    />
                  )}
                </View>
              </Pressable>
            );
          })}
        </Card>

        <View
          style={{
            flexDirection: rowDir,
            alignItems: "baseline",
            marginTop: 22,
            marginBottom: 10,
          }}
        >
          <SectionLabel>{t("lgPreviewIn")}</SectionLabel>
          <Text
            style={[
              styles.previewUr,
              { color: d.muted },
              isRTL ? { marginRight: 8 } : { marginLeft: 8 },
            ]}
          >
            {t("lgPreviewLang")}
          </Text>
        </View>

        {/* Always right-to-left, regardless of the active language. */}
        <Card style={{ padding: 14 }}>
          <View style={styles.prRow}>
            <View
              style={[
                styles.prTag,
                {
                  backgroundColor: d.redTint,
                  borderColor: d.dark ? d.red + "66" : "#F1CFCB",
                },
              ]}
            >
              <Text
                style={{ ...textStyle("h3", "semibold", "mono"), color: d.red }}
              >
                O+
              </Text>
            </View>
            <View style={{ flex: 1, marginRight: 14, marginLeft: 12 }}>
              <Text style={[styles.prName, { color: d.ink }]}>حسن رضا</Text>
              <Text style={[styles.prMeta, { color: d.muted }]}>
                گلبرگ، لاہور · 2.1 کلومیٹر
              </Text>
            </View>
            <View
              style={[styles.prNotify, { backgroundColor: d.buttonBottom }]}
            >
              <Text
                style={{ ...textStyle("body", "semibold"), color: "#FFFFFF" }}
              >
                اطلاع دیں
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.prBand,
              { backgroundColor: d.okBg, borderColor: d.okBorder },
            ]}
          >
            <Icon symbol="verified" size="medium" color={d.okIcon} />
            <Text style={[styles.prBandText, { color: d.okText }]}>
              خون دینے کے لیے اہل
            </Text>
          </View>

          <View style={styles.prActions}>
            <View style={[styles.prBtn, { backgroundColor: d.buttonBottom }]}>
              <Text style={{ ...textStyle("button"), color: "#FFFFFF" }}>
                قبول کریں
              </Text>
            </View>
            <View
              style={[
                styles.prBtn,
                {
                  borderWidth: 1,
                  borderColor: d.border,
                  backgroundColor: d.surface,
                },
              ]}
            >
              <Text style={{ ...textStyle("button"), color: d.ink }}>
                منع کریں
              </Text>
            </View>
          </View>
        </Card>

        <View
          style={[
            styles.note,
            {
              backgroundColor: d.infoBg,
              borderColor: d.infoBorder,
              flexDirection: rowDir,
            },
          ]}
        >
          <Icon symbol="swapHoriz" size="medium" color={d.infoIcon} />
          <Text
            style={[
              styles.noteText,
              { color: d.infoText, textAlign: align },
              isRTL ? { marginRight: 14 } : { marginLeft: 14 },
            ]}
          >
            {t("lgNote")}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { ...textStyle("h3"), marginBottom: 18 },
  optRow: { alignItems: "center", paddingHorizontal: 16, paddingVertical: 20 },
  optLabel: { ...textStyle("h3") },
  optSub: { ...textStyle("bodyLarge", "regular"), marginTop: 2 },
  radio: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  radioDot: { width: 16, height: 16, borderRadius: 8 },
  previewUr: { ...textStyle("label", "regular") },

  prRow: { flexDirection: "row-reverse", alignItems: "center" },
  prTag: {
    width: 52,
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  prName: { ...textStyle("h3"), textAlign: "right" },
  prMeta: { ...textStyle("body"), textAlign: "right" },
  prNotify: {
    height: 46,
    borderRadius: BUTTON_RADIUS,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  prBand: {
    flexDirection: "row-reverse",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 52,
    marginTop: 14,
  },
  prBandText: {
    flex: 1,
    ...textStyle("bodyLarge"),
    textAlign: "right",
    marginRight: 12,
  },
  prActions: { flexDirection: "row-reverse", gap: 12, marginTop: 14 },
  prBtn: {
    flex: 1,
    height: 52,
    borderRadius: BUTTON_RADIUS,
    alignItems: "center",
    justifyContent: "center",
  },

  note: {
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginTop: 20,
  },
  noteText: { flex: 1, ...textStyle("bodyLarge", "regular") },
});
