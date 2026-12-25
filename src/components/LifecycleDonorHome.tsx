// Donor Home requests (UI/UX E, board 10): four tiles that
// open the Requests screen filtered, "Needs your reply" (nearest deadline first),
// "Waiting on the seeker", and the completed summary. Everything comes from the
// Home summary the dock already loaded.
import React from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import AppText from "./AppText";
import Icon from "./Icon";
import LifecycleMessage from "./LifecycleMessage";
import LifecycleItemRow from "./LifecycleItemRow";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import type { LcListItem } from "../api/requests";
import { lang, pktDate } from "../utils/lifecycleTime";
import { isCampaignItem } from "../utils/lifecycleListModel";
import { reloadHome, useLifecycleHome, useLifecycleHomeFailed } from "../utils/lifecycleHomeStore";

const TILES = [
  { key: "needs_reply", labelKey: "lc2TileNeedsReply", tab: "active", chip: "needs_you" },
  { key: "waiting_on_seeker", labelKey: "lc2TileWaitingOnSeeker", tab: "active", chip: "all" },
  { key: "on_hold", labelKey: "lc2TileOnHold", tab: "active", chip: "on_hold" },
  { key: "completed", labelKey: "lc2TileCompleted", tab: "history", chip: "completed" },
] as const;

export default function LifecycleDonorHome() {
  const summary = useLifecycleHome("donor");
  const failed = useLifecycleHomeFailed("donor");
  const d = useDesign();
  const router = useRouter();
  const { t, isRTL, language } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  if (!summary || !summary.tiles) {
    return failed ? (
      <LifecycleMessage testID="lc-donor-home-failed" symbol="error" title={tr("lc2HomeFailed")} action={{ label: tr("retryLabel"), onPress: reloadHome }} />
    ) : (
      <ActivityIndicator testID="lc-donor-home-loading" color={d.teal} style={{ marginVertical: 24 }} />
    );
  }
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const go = (tab: string, chip: string) => router.push({ pathname: "/(tabs)/requests", params: { lcTab: tab, lcChip: chip, n: String(Date.now()) } } as any);

  const needs = summary.groups.needs_you;
  // Waiting on the seeker: Pending in the seeker's decision window, and Accepted
  // cards the donor has not chosen yet are "in progress" without a move for the donor.
  const waiting = summary.groups.in_progress.filter((c) => !isCampaignItem(c) && ( c.label === "waiting_for_seeker_decision" || c.stage === "pending" || c.stage === "accepted"));

  const section = (titleKey: string, items: LcListItem[], testID: string) =>
    items.length ? (
      <View style={{ gap: 8, marginTop: 14 }} testID={testID}>
        <AppText variant="label" weight="semibold" style={{ color: d.text2, textAlign: align }}>
          {tr(titleKey)} · {items.length}
        </AppText>
        {items.slice(0, 3).map((c) => (
          <LifecycleItemRow key={c.id} item={c} live="compact" onCard={reloadHome} onReload={reloadHome} />
        ))}
        {items.length > 3 ? (
          <Pressable accessibilityRole="button" onPress={() => go("active", titleKey === "lc2SectionNeedsReply" ? "needs_you" : "all")} style={{ alignSelf: isRTL ? "flex-start" : "flex-end" }}>
            <AppText variant="label" weight="semibold" style={{ color: d.teal }}>{tr("lc2SeeAll")}</AppText>
          </Pressable>
        ) : null}
      </View>
    ) : null;

  return (
    <View style={{ marginBottom: 14 }} testID="lc-donor-home">
      <View style={{ flexDirection: row, gap: 8, marginTop: 10 }}>
        {TILES.map((x) => (
          <Pressable
            key={x.key}
            testID={`lc-tile-${x.key}`}
            accessibilityRole="button"
            accessibilityLabel={`${tr(x.labelKey)} ${summary.tiles![x.key]}`}
            onPress={() => go(x.tab, x.chip)}
            style={{ flex: 1, backgroundColor: d.surface, borderRadius: 16, borderWidth: 1, borderColor: x.key === "needs_reply" && summary.tiles![x.key] ? d.red + "66" : d.border, paddingHorizontal: 7, paddingVertical: 10, gap: 2 }}
          >
            <AppText variant="h3" weight="bold" style={{ color: x.key === "needs_reply" && summary.tiles![x.key] ? d.red : d.ink, textAlign: align }}>
              {summary.tiles![x.key]}
            </AppText>
            <AppText variant="caption" style={{ color: d.text2, textAlign: align }} numberOfLines={2} maxFontSizeMultiplier={1.15}>{tr(x.labelKey)}</AppText>
          </Pressable>
        ))}
      </View>
      {section("lc2SectionNeedsReply", needs, "lc-needs-reply")}
      {section("lc2SectionWaitingOnSeeker", waiting, "lc-waiting-seeker")}
      {summary.tiles.completed ? (
        <View style={{ gap: 8, marginTop: 14 }}>
          <AppText variant="label" weight="bold" style={{ color: d.text2, textAlign: align }}>{tr("lc2TileCompleted")}</AppText>
          <Pressable accessibilityRole="button" onPress={() => go("history", "completed")} style={{ flexDirection: row, alignItems: "center", gap: 10, backgroundColor: d.surface, borderWidth: 1, borderColor: d.border, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12 }}>
            <Icon symbol="taskAlt" size={22} color={d.green} />
            <View style={{ flex: 1 }}>
              <AppText variant="body" weight="bold" style={{ color: d.ink, textAlign: align }}>{tr("lc2CompletedSummary").replace("{n}", String(summary.tiles.completed))}</AppText>
              {summary.eligibility?.lastDonationDate ? (
                <AppText variant="caption" style={{ color: d.muted, textAlign: align }}>{tr("lc2LatestDonation").replace("{date}", pktDate(summary.eligibility.lastDonationDate, lang(language)))}</AppText>
              ) : null}
            </View>
            <AppText variant="label" weight="bold" style={{ color: d.teal }}>{tr("lc2TabHistory")}</AppText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
