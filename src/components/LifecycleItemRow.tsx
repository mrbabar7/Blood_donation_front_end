// One item of the new engine in the dock sheet or the Requests list: a campaign or a card.
import React from "react";
import { useRouter } from "expo-router";
import type { LcListItem } from "../api/requests";
import { isCampaignItem, itemRoute } from "../utils/lifecycleListModel";
import LifecycleCampaignRow from "./LifecycleCampaignRow";
import LifecycleCardRow, { useNow } from "./LifecycleCardRow";

export default function LifecycleItemRow({ item, onOpen }: { item: LcListItem; onOpen?: () => void }) {
  const router = useRouter();
  const now = useNow();
  const open = () => {
    onOpen?.();
    router.push(itemRoute(item) as any);
  };
  if (isCampaignItem(item)) return <LifecycleCampaignRow item={item} now={now} onPress={open} />;
  return <LifecycleCardRow card={item} needsYou={item.needsYou} onPress={open} />;
}
