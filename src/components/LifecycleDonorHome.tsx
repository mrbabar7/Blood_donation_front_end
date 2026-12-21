// Donor Home with the new Request Lifecycle on (UI/UX E, board 10): four tiles that
// open the Requests screen filtered, "Needs your reply" (nearest deadline first),
// "Waiting on the seeker", and the completed summary. Everything comes from the
// Home summary the dock already loaded; nothing renders while the switch is off.
import React from "react";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import AppText from "./AppText";
import Icon from "./Icon";
import LifecycleCardRow from "./LifecycleCardRow";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";
import type { TranslationKey } from "../i18n/translations";
import type { LcListItem } from "../api/requests";
import { useLifecycleHome } from "../utils/lifecycleHomeStore";

const TILES = [
  { key: "needs_reply", labelKey: "lc2TileNeedsReply", icon: "alert-circle-outline", tab: "active", chip: "needs_you" },
  { key: "waiting_on_seeker", labelKey: "lc2TileWaitingOnSeeker", icon: "hourglass-outline", tab: "active", chip: "all" },
  { key: "on_hold", labelKey: "lc2TileOnHold", icon: "pause-circle-outline", tab: "active", chip: "on_hold" },
  { key: "completed", labelKey: "lc2TileCompleted", icon: "checkmark-done-outline", tab: "history", chip: "completed" },
] as const;

export default function LifecycleDonorHome() {
  const summary = useLifecycleHome("donor");
  const d = useDesign();
  const router = useRouter();
  const { t, isRTL } = useLanguage();
  const tr = (k: string) => t(k as TranslationKey);
  if (!summary || !summary.tiles) return null;
  const row = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";
  const open = (c: LcListItem) => router.push({ pathname: "/lifecycle/card/[cardId]", params: { cardId: c.id } } as any);
  const go = (tab: string, chip: string) => router.push({ pathname: "/(tabs)/requests", params: { lcTab: tab, lcChip: chip } } as any);

  const needs = summary.groups.needs_you;
  // Waiting on the seeker: Pending in the seeker's decision window, and Accepted
  // cards the donor has not chosen yet are "in progress" without a move for the donor.
  const waiting = summary.groups.in_progress.filter((c) => c.label === "waiting_for_seeker_decision" || c.stage === "pending" || c.stage === "accepted");

  const section = (titleKey: string, items: LcListItem[], testID: string) =>
    items.length ? (
      <View style={{ gap: 8, marginTop: 14 }} testID={testID}>
        <AppText variant="label" weight="semibold" style={{ color: d.text2, textAlign: align }}>
          {tr(titleKey)} · {items.length}
        </AppText>
        {items.slice(0, 3).map((c) => (
          <LifecycleCardRow key={c.id} card={c} needsYou={c.needsYou} onPress={() => open(c)} />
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
      <View style={{ flexDirection: row, flexWrap: "wrap", gap: 10 }}>
        {TILES.map((x) => (
          <Pressable
            key={x.key}
            testID={`lc-tile-${x.key}`}
            accessibilityRole="button"
            accessibilityLabel={`${tr(x.labelKey)} ${summary.tiles![x.key]}`}
            onPress={() => go(x.tab, x.chip)}
            style={{ flexBasis: "47%", flexGrow: 1, backgroundColor: d.surface, borderRadius: 16, borderWidth: 1, borderColor: d.border, padding: 12, gap: 4 }}
          >
            <Icon name={x.icon as any} size={18} tone={x.key === "needs_reply" && summary.tiles![x.key] ? "active" : "secondary"} />
            <AppText variant="h3" weight="bold" style={{ color: x.key === "needs_reply" && summary.tiles![x.key] ? d.red : d.ink, textAlign: align }}>
              {summary.tiles![x.key]}
            </AppText>
            <AppText variant="caption" style={{ color: d.text2, textAlign: align }} numberOfLines={1}>{tr(x.labelKey)}</AppText>
          </Pressable>
        ))}
      </View>
      {section("lc2SectionNeedsReply", needs, "lc-needs-reply")}
      {section("lc2SectionWaitingOnSeeker", waiting, "lc-waiting-seeker")}
      {summary.tiles.completed ? (
        <Pressable accessibilityRole="button" onPress={() => go("history", "completed")} style={{ flexDirection: row, alignItems: "center", gap: 8, marginTop: 14 }}>
          <Icon name="heart-outline" size={16} tone="active" />
          <AppText variant="bodySmall" style={{ color: d.text2, flex: 1, textAlign: align }}>
            {tr("lc2CompletedSummary").replace("{n}", String(summary.tiles.completed))}
          </AppText>
          <Icon name={isRTL ? "chevron-back" : "chevron-forward"} size={16} tone="secondary" />
        </Pressable>
      ) : null}
    </View>
  );
}
