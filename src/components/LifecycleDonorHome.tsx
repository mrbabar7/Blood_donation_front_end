// Donor Home requests (UI/UX E, board 10): the active commitment first, four numbers that
// open the Requests screen filtered, "Needs your reply" (nearest deadline first),
// "Waiting on the seeker", and the completed summary. Everything comes from the
// Home summary the dock already loaded.
import React from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import AppText from "./AppText";
import { HomePanel, HomeRow, HomeTitle } from "./HomeKit";
import Skeleton from "./Skeleton";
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
      <View testID="lc-donor-home-loading" style={{ gap: 10 }}>
        <Skeleton width="45%" height={18} />
        <Skeleton width="100%" height={84} radius={18} />
        <Skeleton width="100%" height={96} radius={18} />
      </View>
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
      <View style={{ gap: 8 }} testID={testID}>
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

  const commitment = summary.commitment;
  const quiet = !commitment && !needs.length && !waiting.length;

  return (
    <View style={{ gap: 14 }} testID="lc-donor-home">
      {commitment ? (
        <View testID="lc-home-commitment">
          <HomeTitle title={tr("lc2YourCommitment")} />
          <LifecycleItemRow item={commitment} live="compact" onCard={reloadHome} onReload={reloadHome} />
        </View>
      ) : null}
      <View>
        <HomeTitle title={tr("homeDonorRequests")} />
        <HomePanel style={{ flexDirection: row, paddingVertical: 4 }}>
          {TILES.map((x, i) => {
            const n = summary.tiles![x.key];
            const hot = x.key === "needs_reply" && n > 0;
            return (
              <Pressable
                key={x.key}
                testID={`lc-tile-${x.key}`}
                accessibilityRole="button"
                accessibilityLabel={`${tr(x.labelKey)} ${n}`}
                onPress={() => go(x.tab, x.chip)}
                style={({ pressed }) => ({ flex: 1, alignItems: "center", paddingHorizontal: 4, paddingVertical: 10, gap: 2, opacity: pressed ? 0.6 : 1, [isRTL ? "borderRightWidth" : "borderLeftWidth"]: i ? 1 : 0, borderColor: d.divider })}
              >
                <AppText variant="h3" weight="bold" style={{ color: hot ? d.red : d.ink }}>{n}</AppText>
                <AppText variant="caption" numberOfLines={2} maxFontSizeMultiplier={1.15} style={{ color: d.text2, textAlign: "center" }}>{tr(x.labelKey)}</AppText>
              </Pressable>
            );
          })}
        </HomePanel>
      </View>
      {quiet ? (
        <HomePanel testID="lc-home-quiet">
          <HomeRow icon={{ symbol: "taskAlt" }} title={tr("homeDonorQuietTitle")} line={tr("homeDonorQuietBody")} />
        </HomePanel>
      ) : null}
      {section("lc2SectionNeedsReply", needs, "lc-needs-reply")}
      {section("lc2SectionWaitingOnSeeker", waiting, "lc-waiting-seeker")}
      {summary.tiles.completed ? (
        <HomePanel>
          <HomeRow
            testID="lc-home-completed"
            icon={{ symbol: "volunteerActivismBold" }}
            bg={d.redTint}
            fg={d.red}
            title={tr("lc2CompletedSummary").replace("{n}", String(summary.tiles.completed))}
            line={summary.eligibility?.lastDonationDate ? tr("lc2LatestDonation").replace("{date}", pktDate(summary.eligibility.lastDonationDate, lang(language))) : undefined}
            onPress={() => go("history", "completed")}
          />
        </HomePanel>
      ) : null}
    </View>
  );
}
