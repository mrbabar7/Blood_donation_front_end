// Donor Home requests (UI/UX E, board 10): the active commitment first, four numbers that
// open the Requests screen filtered, "Needs your reply" (nearest deadline first),
// "Waiting on the seeker", and the completed summary. Everything comes from the
// Home summary the dock already loaded.
import React from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import AppText from "./AppText";
import { HomeCounts, HomeNotice, HomePanel, HomeRow, HomeTitle } from "./HomeKit";
import LineIcon from "./LineIcon";
import Skeleton from "./Skeleton";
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

/** `quietError`: the page already says that it couldn't be loaded, and offers to try again. */
export default function LifecycleDonorHome({ quietError = false }: { quietError?: boolean }) {
  const summary = useLifecycleHome("donor");
  const failed = useLifecycleHomeFailed("donor");
  const d = useDesign();
  const router = useRouter();
  const { t, isRTL, language } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  if (!summary || !summary.tiles) {
    if (failed && quietError) return null;
    return failed ? (
      <HomeNotice testID="lc-donor-home-failed" tone="warn" icon={{ line: "offline" }} title={tr("lc2HomeFailed")} actions={[{ label: tr("retryLabel"), onPress: reloadHome }]} />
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
    <View style={{ gap: 12 }} testID="lc-donor-home">
      {commitment ? (
        <View testID="lc-home-commitment">
          <HomeTitle title={tr("lc2YourCommitment")} />
          <LifecycleItemRow item={commitment} live="compact" onCard={reloadHome} onReload={reloadHome} />
        </View>
      ) : null}
      <View>
        <HomeTitle title={tr("homeDonorRequests")} />
        <HomeCounts items={TILES.map((x) => ({ id: `lc-tile-${x.key}`, n: summary.tiles![x.key], label: tr(x.labelKey), hot: x.key === "needs_reply", onPress: () => go(x.tab, x.chip) }))} />
      </View>
      {quiet ? (
        <View testID="lc-home-quiet" accessible style={{ flexDirection: row, alignItems: "flex-start", gap: 10, paddingHorizontal: 4 }}>
          <LineIcon name="done" size={20} color={d.teal} />
          <AppText variant="bodySmall" style={{ flex: 1, color: d.text2, textAlign: align }}>{`${tr("homeDonorQuietTitle")}${isRTL ? "۔" : "."} ${tr("homeDonorQuietBody")}`}</AppText>
        </View>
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
            title={summary.tiles.completed === 1 ? tr("lc2CompletedOne") : tr("lc2CompletedSummary").replace("{n}", String(summary.tiles.completed))}
            line={summary.eligibility?.lastDonationDate ? tr("lc2LatestDonation").replace("{date}", pktDate(summary.eligibility.lastDonationDate, lang(language))) : undefined}
            onPress={() => go("history", "completed")}
          />
        </HomePanel>
      ) : null}
    </View>
  );
}
