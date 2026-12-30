// The green card at the top of every Home: who is signed in, where or as what, and the switch
// between Seeker, Donor and Other Services. It has the same size and place in all three, so
// only its second line changes when the mode does.
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { useDesign } from "../theme/redesign";
import AppText from "./AppText";
import LineIcon from "./LineIcon";
import ModeSwitch from "./ModeSwitch";
import Skeleton from "./Skeleton";

export type WelcomeCardProps = {
  /** The second line; null while it is being loaded. */
  line: string | null;
  /** The line is a place that can be changed. */
  place?: { label: string; accessibilityLabel: string; onPress: () => void; testID?: string };
  bloodGroup?: string | null;
  /** Used until the account has a name. */
  name?: string | null;
  ref?: React.Ref<View>;
};

export default function WelcomeCard({ line, place, bloodGroup, name, ref }: WelcomeCardProps) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const { user } = useAuth();
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const first = (user?.name || name || "").trim().split(/\s+/)[0];
  return (
    <View ref={ref} collapsable={false} testID="welcome-card" style={[styles.card, { backgroundColor: d.heroCard }]}>
      <View style={[styles.top, { flexDirection: row }]}>
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <AppText variant="h2" weight="bold" numberOfLines={2} accessibilityRole="header" maxFontSizeMultiplier={1.2} style={[styles.hello, isRTL && styles.helloUrdu, { textAlign: align }]}>
            {first ? t("homeHello").replace("{name}", first) : t("welcomeBack")}
          </AppText>
          {line === null ? (
            <View style={{ height: 22, justifyContent: "center", alignItems: isRTL ? "flex-end" : "flex-start" }}><Skeleton width={150} height={12} style={{ opacity: 0.35 }} /></View>
          ) : (
            <View style={{ flexDirection: row, alignItems: "center", gap: 6 }}>
              {place && <LineIcon name="pin" size={18} color={d.heroText} />}
              <AppText variant="body" weight="medium" numberOfLines={2} style={[styles.line, isRTL && styles.lineUrdu, { color: d.heroText, textAlign: align }]}>{line}</AppText>
              {place && (
                <Pressable testID={place.testID} onPress={place.onPress} hitSlop={12} accessibilityRole="button" accessibilityLabel={place.accessibilityLabel} style={({ pressed }) => pressed && { opacity: 0.6 }}>
                  <AppText variant="body" weight="bold" style={[styles.change, isRTL && styles.lineUrdu]}>{place.label}</AppText>
                </Pressable>
              )}
            </View>
          )}
        </View>
        {bloodGroup ? (
          <View testID="welcome-group" accessible accessibilityLabel={bloodGroup} style={styles.group}>
            <LineIcon name="drop" size={17} color="#C4223B" weight={2} />
            <AppText variant="button" weight="bold" mono maxFontSizeMultiplier={1.2} style={{ color: "#C4223B" }}>{bloodGroup.replace("-", "\u2212")}</AppText>
          </View>
        ) : null}
      </View>
      <ModeSwitch onCard />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, paddingTop: 18, paddingHorizontal: 14, paddingBottom: 14, gap: 16 },
  top: { minHeight: 56, alignItems: "center", gap: 12, paddingHorizontal: 4 },
  hello: { fontSize: 22, lineHeight: 29, color: "#FFFFFF" },
  helloUrdu: { lineHeight: 38 },
  line: { flexShrink: 1, fontSize: 14, lineHeight: 20 },
  lineUrdu: { lineHeight: 26 },
  change: { fontSize: 14, lineHeight: 20, color: "#FFFFFF", textDecorationLine: "underline" },
  group: { height: 36, borderRadius: 18, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#FFFFFF" },
});
