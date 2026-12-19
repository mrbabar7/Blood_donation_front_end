import React, { useState } from "react";
import { View, Text, Modal, Pressable, StyleSheet, Image } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useAppTheme } from "../theme/ThemeContext";
import { radii, typography } from "../theme/tokens";
import Button from "./Button";
import { useLanguage } from "../context/LanguageContext";
import { useAnnouncements } from "../hooks/useAnnouncements";
import { textScale } from "../theme/typography";
import Icon from "./Icon";

// Backend-driven in-app announcement / promo popup — the mobile equivalent
// of the promo carousels seen on apps like JazzCash. Content, images,
// targeting and scheduling all live in the admin dashboard (see
// controllers/admin/announcementsController.js); shipping a new promo never
// needs an app update. All fetching/storage/frequency logic lives in
// useAnnouncements.ts — this component is just the presentation layer.
//
// Mounted once in app/(tabs)/_layout.tsx, same spot as WhatsNewModal — this
// fires first since a promo is timely/business-driven, WhatsNewModal's
// changelog is not.
export default function AnnouncementModal() {
  const { theme } = useAppTheme();
  const { isRTL, t } = useLanguage();
  const { visible, queue, index, current, dismissCurrent, runAction } =
    useAnnouncements();

  // "Don't show this again" — resets to unchecked for each new
  // announcement in the queue rather than carrying over between them.
  const [dontShowToday, setDontShowToday] = useState(false);

  if (!current) return null;

  const close = () => {
    dismissCurrent(dontShowToday);
    setDontShowToday(false);
  };

  const handleCta = () => {
    runAction(dontShowToday);
    setDontShowToday(false);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => current.dismissible && close()}
    >
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: theme.surface }]}>
          {current.imageUrl ? (
            <Image
              source={{ uri: current.imageUrl }}
              style={styles.banner}
              resizeMode="cover"
            />
          ) : (
            <LinearGradient
              colors={[
                current.gradientFrom || "#4F46E5",
                current.gradientTo || "#0EA5A4",
              ]}
              style={styles.banner}
            >
              {current.icon ? (
                <Text style={{ fontSize: 40 }}>{current.icon}</Text>
              ) : (
                <Icon name="megaphone-outline" size={44} color="#FFFFFF" />
              )}
            </LinearGradient>
          )}

          {current.dismissible && (
            <Pressable onPress={close} style={styles.close} hitSlop={10}>
              <Icon name="close" size={16} tone="white" />
            </Pressable>
          )}

          {queue.length > 1 && (
            <View style={styles.dots}>
              {queue.map((a, i) => (
                <View
                  key={a._id}
                  style={[
                    styles.dot,
                    {
                      backgroundColor:
                        i === index ? "#fff" : "rgba(255,255,255,0.5)",
                    },
                  ]}
                />
              ))}
            </View>
          )}

          <View style={{ padding: 20 }}>
            <Text
              style={[
                styles.title,
                {
                  color: theme.textPrimary,
                  textAlign: isRTL ? "right" : "left",
                },
              ]}
            >
              {current.title}
            </Text>
            <Text
              style={[
                styles.body,
                {
                  color: theme.textSecondary,
                  textAlign: isRTL ? "right" : "left",
                },
              ]}
            >
              {current.description}
            </Text>

            {current.dismissible && (
              <Pressable
                onPress={() => setDontShowToday((v) => !v)}
                style={[
                  styles.checkboxRow,
                  isRTL && { flexDirection: "row-reverse" },
                ]}
                hitSlop={6}
              >
                <Icon
                  name={dontShowToday ? "checkbox" : "square-outline"}
                  size="small"
                  color={dontShowToday ? theme.primary : theme.textSecondary}
                />
                <Text
                  style={[styles.checkboxLabel, { color: theme.textSecondary }]}
                >
                  {t("popupDontShowAgain")}
                </Text>
              </Pressable>
            )}

            {current.actionType !== "none" && current.actionText ? (
              <Button
                label={current.actionText}
                onPress={handleCta}
                style={{ marginTop: 14 }}
              />
            ) : (
              <Button
                label={index + 1 < queue.length ? "Next" : "Got it"}
                onPress={close}
                style={{ marginTop: 14 }}
              />
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 340,
    borderRadius: radii.xl,
    overflow: "hidden",
  },
  banner: {
    height: 160,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.lg,
  },
  close: {
    position: "absolute",
    top: 12,
    right: 12,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  dots: {
    position: "absolute",
    bottom: 10,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
  },
  dot: { width: 6, height: 6, borderRadius: 3, marginHorizontal: 3 },
  title: { ...typography.h3, marginBottom: 8 },
  body: { ...typography.body, marginBottom: 4 },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 14,
    gap: 8,
  },
  checkboxLabel: { ...textScale("label") },
});
