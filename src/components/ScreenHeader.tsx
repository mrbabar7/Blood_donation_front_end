import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAppTheme } from "../theme/ThemeContext";
import { useLanguage } from "../context/LanguageContext";
import { typography, radii } from "../theme/tokens";
import Icon from "./Icon";

type Props = {
  title: string;
  onBack: () => void;
};

// Unified top bar for detail screens (Our Heroes, Ratings, Settings, Help
// Center, ...). Replaces the hand-rolled text "←" + padded scroll content:
//  - sits inside a top-edge SafeAreaView so it clears the notch / status bar
//    on every device instead of relying on a hard-coded paddingTop
//  - uses a real vector arrow (mirrored automatically for RTL languages)
//  - fixed 44pt touch target with a bordered surface, matching the rest of
//    the redesign's bordered-surface look
//  - the invisible spacer on the opposite side keeps the title truly centred
export default function ScreenHeader({ title, onBack }: Props) {
  const { theme } = useAppTheme();
  const { isRTL } = useLanguage();

  return (
    <SafeAreaView edges={["top"]} style={{ backgroundColor: theme.bg }}>
      <View style={[styles.bar, { borderBottomColor: theme.border, flexDirection: isRTL ? "row-reverse" : "row" }]}>
        <Pressable
          onPress={onBack}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [
            styles.backBtn,
            { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Icon name={isRTL ? "arrow-forward" : "arrow-back"} size="medium" tone="primary" />
        </Pressable>
        <Text
          numberOfLines={1}
          accessibilityRole="header"
          style={[typography.h3, styles.title, { color: theme.textPrimary }]}
        >
          {title}
        </Text>
        <View style={styles.spacer} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bar: {
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { flex: 1, textAlign: "center", marginHorizontal: 12 },
  spacer: { width: 40, height: 40 },
});
