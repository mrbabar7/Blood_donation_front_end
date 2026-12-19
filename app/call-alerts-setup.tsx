import React from "react";
import { ScrollView, Text, View } from "react-native";
import { textStyle } from "../src/theme/typography";
import { useRouter } from "expo-router";
import { AuthHeader } from "../src/components/AuthKit";
import { SmallButton } from "../src/components/DesignKit";
import { useDesign } from "../src/theme/redesign";
import CallAlertsChecklist, { useCallCopy } from "../src/components/CallAlertsChecklist";

// Profile > "Call alerts setup": the same checklist as the first-launch sheet, reachable any time.
export default function CallAlertsSetupScreen() {
  const d = useDesign();
  const router = useRouter();
  const { c, isRTL } = useCallCopy();
  return (
    <View style={{ flex: 1, backgroundColor: d.canvasAlt }}>
      <AuthHeader title={c.title} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 17, paddingTop: 14, paddingBottom: 100 }}>
        <Text style={{ color: d.muted, ...textStyle("body"), textAlign: isRTL ? "right" : "left", marginBottom: 14 }}>{c.intro}</Text>
        <CallAlertsChecklist />
        <View style={{ marginTop: 18 }}>
          <SmallButton label={c.finish} onPress={() => router.back()} variant="primary" height={44} />
        </View>
      </ScrollView>
    </View>
  );
}
