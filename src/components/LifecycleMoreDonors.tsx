// The end of a paged donor list: loading the next donors, trying again after a failure,
// "Show More" when they don't load by themselves, and the last donor reached.
import React from "react";
import { ActivityIndicator, View } from "react-native";
import AppText from "./AppText";
import LifecycleButton from "./LifecycleButton";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";

export default function LifecycleMoreDonors({ more, hasMore, shown, onMore }: { more: "idle" | "loading" | "error"; hasMore: boolean; shown: number; onMore: () => void }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  if (more === "loading")
    return (
      <View testID="lc-more-loading" accessible accessibilityLiveRegion="polite" accessibilityLabel={t("searchingDonors")} style={{ minHeight: 44, flexDirection: isRTL ? "row-reverse" : "row", alignItems: "center", justifyContent: "center", gap: 10 }}>
        <ActivityIndicator size="small" color={d.teal} />
        <AppText variant="label" style={{ color: d.text2 }}>{t("searchingDonors")}</AppText>
      </View>
    );
  if (more === "error")
    return (
      <View testID="lc-more-error" accessibilityRole="alert" style={{ gap: 8, alignItems: "center", paddingVertical: 4 }}>
        <AppText variant="label" style={{ color: d.text2, textAlign: "center" }}>{t("loadMoreDonorsFailed")}</AppText>
        <LifecycleButton testID="lc-more-retry" label={t("retryLabel")} onPress={onMore} style={{ paddingHorizontal: 24 }} />
      </View>
    );
  if (hasMore) return <LifecycleButton testID="lc-show-more" label={t("lc2ShowMore")} onPress={onMore} />;
  return shown > 5 ? <AppText testID="lc-more-end" variant="caption" style={{ color: d.muted, textAlign: "center", paddingVertical: 6 }}>{t("selAllShown")}</AppText> : null;
}
