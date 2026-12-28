import React from "react";
import { ScrollView, View } from "react-native";
import { BottomInset } from "../src/components/StickyFooter";
import { useRouter } from "expo-router";
import CallAlertsChecklist from "../src/components/CallAlertsChecklist";
import { useCallAlertsText } from "../src/i18n/callAlertsTranslations";
import { DetailHeader } from "../src/components/DesignKit";
import { settingsPage } from "../src/components/SettingsKit";
import { useDesign } from "../src/theme/redesign";

// Profile > "Call alerts setup", and the hint above the Calls list.
export default function CallAlertsSetupScreen() {
  const d = useDesign();
  const router = useRouter();
  const { c } = useCallAlertsText();
  return (
    <View style={{ flex: 1, backgroundColor: d.canvas }}>
      <DetailHeader title={c.title} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={settingsPage} showsVerticalScrollIndicator={false}>
        <CallAlertsChecklist />
        <BottomInset />
      </ScrollView>
    </View>
  );
}
