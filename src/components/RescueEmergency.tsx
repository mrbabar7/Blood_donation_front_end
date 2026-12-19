import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  Animated,
  Easing,
  Linking,
  Alert,
  StyleSheet,
} from "react-native";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import { textStyle } from "../theme/typography";
import Icon from "./Icon";
import GradientTile from "./GradientTile";

export default function RescueEmergency() {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const [expanded, setExpanded] = useState(false);

  const progress = useRef(new Animated.Value(0)).current;
  const rotation = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "180deg"],
  });

  useEffect(() => {
    Animated.timing(progress, {
      toValue: expanded ? 1 : 0,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [expanded, progress]);

  const callNumber = async (number: string) => {
    try {
      await Linking.openURL(`tel:${number}`);
    } catch {
      Alert.alert(t("rescueCallErrorTitle"), t("rescueCallErrorBody"));
    }
  };

  const services = [
    {
      key: "1122",
      number: "1122",
      title: t("rescue1122Title"),
      subtitle: t("rescue1122Subtitle"),
      icon: "medical" as const,
      color: d.red,
      background: d.redTint,
    },
    {
      key: "motorway",
      number: "130",
      title: t("rescueMotorwayTitle"),
      subtitle: t("rescueMotorwaySubtitle"),
      icon: "car" as const,
      color: d.teal,
      background: d.infoBg,
    },
  ];

  return (
    <View style={styles.wrapper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("rescueEmergencyTitle")}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((value) => !value)}
        style={({ pressed }) => [
          styles.toggle,
          {
            backgroundColor: d.dark ? "#2A1519" : "#FCEAEE",
            borderColor: d.dark ? "#5A2A33" : "#F3C4CD",
            opacity: pressed ? 0.8 : 1,
          },
        ]}
      >
        <GradientTile kind="red" size={44}>
          <Icon symbol="emergency" size="medium" color="#FFFFFF" />
        </GradientTile>

        <View style={{ flex: 1, marginHorizontal: 12 }}>
          <Text
            style={[
              styles.toggleLabel,
              { flex: 0, marginHorizontal: 0, color: d.ink, textAlign: isRTL ? "right" : "left" },
            ]}
          >
            {t("rescueEmergencyTitle")}
          </Text>
          <Text style={{ fontSize: 12, color: d.text2, marginTop: 2, textAlign: isRTL ? "right" : "left" }}>
            {t("rescueCallSub")}
          </Text>
        </View>

        <Animated.View style={{ transform: [{ rotate: rotation }] }}>
          <Icon name="chevron-down" size="medium" tone="active" />
        </Animated.View>
      </Pressable>

      <Animated.View
        pointerEvents={expanded ? "auto" : "none"}
        style={{
          maxHeight: progress.interpolate({
            inputRange: [0, 1],
            outputRange: [0, 300],
          }),
          opacity: progress,
          overflow: "hidden",
        }}
      >
        <View
          style={[
            styles.panel,
            {
              backgroundColor: d.surface,
              borderColor: d.border,
            },
          ]}
        >
          <View
            style={[
              styles.headingRow,
              { flexDirection: isRTL ? "row-reverse" : "row" },
            ]}
          >
            <View style={[styles.headingIcon, { backgroundColor: d.redTint }]}>
              <Icon symbol="emergency" size="medium" color={d.red} />
            </View>

            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.title,
                  {
                    color: d.ink,
                    textAlign: isRTL ? "right" : "left",
                  },
                ]}
              >
                {t("rescuePanelTitle")}
              </Text>
              <Text
                style={[
                  styles.description,
                  {
                    color: d.text2,
                    textAlign: isRTL ? "right" : "left",
                  },
                ]}
              >
                {t("rescuePanelSubtitle")}
              </Text>
            </View>
          </View>

          {services.map((service) => (
            <Pressable
              key={service.key}
              accessibilityRole="button"
              onPress={() => callNumber(service.number)}
              style={({ pressed }) => [
                styles.service,
                {
                  flexDirection: isRTL ? "row-reverse" : "row",
                  backgroundColor: d.canvasAlt,
                  borderColor: d.border,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <View
                style={[
                  styles.serviceIcon,
                  { backgroundColor: service.background },
                ]}
              >
                <Icon name={service.icon} size="medium" color={service.color} />
              </View>

              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.serviceTitle,
                    {
                      color: d.ink,
                      textAlign: isRTL ? "right" : "left",
                    },
                  ]}
                >
                  {service.title}
                </Text>
                <Text
                  style={[
                    styles.serviceSubtitle,
                    {
                      color: d.muted,
                      textAlign: isRTL ? "right" : "left",
                    },
                  ]}
                >
                  {service.subtitle}
                </Text>
              </View>

              <View
                style={[
                  styles.callIcon,
                  { backgroundColor: service.background },
                ]}
              >
                <Icon name="call-outline" size="small" color={service.color} />
              </View>
            </Pressable>
          ))}

          <Text
            style={[
              styles.disclaimer,
              {
                color: d.muted,
                textAlign: isRTL ? "right" : "left",
              },
            ]}
          >
            {t("rescueCallDisclaimer")}
          </Text>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginTop: 8,
    marginBottom: 18,
  },
  toggle: {
    minHeight: 54,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  toggleIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  toggleLabel: {
    flex: 1,
    ...textStyle("button"),
  },
  panel: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    marginTop: 10,
    gap: 10,
  },
  headingRow: {
    alignItems: "center",
    gap: 12,
    marginBottom: 2,
  },
  headingIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    ...textStyle("h3"),
  },
  description: {
    ...textStyle("label", "regular"),
    marginTop: 2,
  },
  service: {
    minHeight: 72,
    alignItems: "center",
    gap: 11,
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
  },
  serviceIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  serviceTitle: {
    ...textStyle("button"),
  },
  serviceSubtitle: {
    ...textStyle("bodySmall"),
    marginTop: 2,
  },
  callIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  disclaimer: {
    ...textStyle("bodySmall"),
    marginTop: 2,
  },
});
