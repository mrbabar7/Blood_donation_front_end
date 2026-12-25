// One request item in the Requests list, Donor Home or the Home sheet: a campaign, a
// card that can be acted on where it is (`live`), or a short row that opens the card.
import React from "react";
import { useRouter } from "expo-router";
import type { LcListItem } from "../api/requests";
import type { LcCardView } from "../utils/lifecycleCardModel";
import { isCampaignItem, itemRoute } from "../utils/lifecycleListModel";
import { useNow } from "../hooks/useNow";
import LifecycleCampaignRow from "./LifecycleCampaignRow";
import LifecycleCardRow from "./LifecycleCardRow";
import LifecycleLiveCard from "./LifecycleLiveCard";

export default function LifecycleItemRow({
  item,
  live,
  onCard,
  onReload,
  onLeave,
}: {
  item: LcListItem;
  live?: "full" | "compact";
  onCard?: (card: LcCardView) => void;
  onReload?: () => void;
  /** Called before another screen opens. */
  onLeave?: () => void;
}) {
  const router = useRouter();
  const now = useNow();
  const open = () => {
    onLeave?.();
    router.push(itemRoute(item) as any);
  };
  if (isCampaignItem(item)) return <LifecycleCampaignRow item={item} now={now} onPress={open} />;
  if (!live) return <LifecycleCardRow card={item} needsYou={item.needsYou} onPress={open} />;
  const reload = () => onReload?.();
  return <LifecycleLiveCard card={item} compact={live === "compact"} linked onLeave={onLeave} onReload={reload} onHidden={reload} onCard={(c) => onCard?.(c)} />;
}
