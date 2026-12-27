// Requests tab: the lifecycle Requests screen (boards 12 to 15) for the role in use, and in
// Other Services the person's requests to blood banks, ambulances and hospitals.
// `lcTab` / `lcChip` choose the tab and chip to open; `n` re-opens the same choice.
import React from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import LifecycleRequestsView from "../../src/components/LifecycleRequestsView";
import MyServiceRequests from "../../src/organizations/MyServiceRequests";
import { useRole } from "../../src/context/RoleContext";
import { useLanguage } from "../../src/context/LanguageContext";
import { useDesign } from "../../src/theme/redesign";

export default function Requests() {
  const { role, mode } = useRole();
  const { t } = useLanguage();
  const d = useDesign();
  const { lcTab, lcChip, n } = useLocalSearchParams<{ lcTab?: string; lcChip?: string; n?: string }>();
  const side = role === "donor" ? "donor" : "seeker";
  if (mode === "services") return <MyServiceRequests />;
  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <LifecycleRequestsView
        key={`${side}:${lcTab ?? ""}:${lcChip ?? ""}:${n ?? ""}`}
        title={t(side === "seeker" ? "myRequests" : "lc2RequestsForYou")}
        role={side}
        initialTab={lcTab === "history" ? "history" : "active"}
        initialChip={lcChip || null}
      />
    </View>
  );
}
