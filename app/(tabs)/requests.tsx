// Requests tab: the lifecycle Requests screen (boards 12 to 15) for the role in use.
// `lcTab` / `lcChip` choose the tab and chip to open; `n` re-opens the same choice.
import React from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import LifecycleRequestsView from "../../src/components/LifecycleRequestsView";
import { TabHeader } from "../../src/components/DesignKit";
import { useRole } from "../../src/context/RoleContext";
import { useLanguage } from "../../src/context/LanguageContext";
import { useDesign } from "../../src/theme/redesign";

export default function Requests() {
  const { role } = useRole();
  const { t } = useLanguage();
  const d = useDesign();
  const { lcTab, lcChip, n } = useLocalSearchParams<{ lcTab?: string; lcChip?: string; n?: string }>();
  const side = role === "donor" ? "donor" : "seeker";
  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <TabHeader title={t(side === "seeker" ? "myRequests" : "lc2RequestsForYou")} />
      <LifecycleRequestsView
        key={`${side}:${lcTab ?? ""}:${lcChip ?? ""}:${n ?? ""}`}
        role={side}
        initialTab={lcTab === "history" ? "history" : "active"}
        initialChip={lcChip || null}
      />
    </View>
  );
}
