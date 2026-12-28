// Rescue 1122 and the Motorway Police: one row on Home, and a sheet with the numbers to call.
import React, { useState } from "react";
import { Linking, View } from "react-native";
import AppText from "./AppText";
import BottomSheet, { SheetTitle } from "./BottomSheet";
import { HomePanel, HomeRow } from "./HomeKit";
import Icon from "./Icon";
import { useDesign } from "../theme/redesign";
import { useLanguage } from "../context/LanguageContext";

export default function RescueEmergency({ line }: { line?: string }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const align = isRTL ? "right" : "left";
  const services = [
    { number: "1122", title: t("rescue1122Title"), line: t("rescue1122Subtitle"), icon: { name: "medical" as const }, bg: d.redTint, fg: d.red },
    { number: "130", title: t("rescueMotorwayTitle"), line: t("rescueMotorwaySubtitle"), icon: { name: "car" as const }, bg: d.tealTint, fg: d.teal },
  ];
  const call = async (number: string) => {
    setFailed(false);
    try {
      await Linking.openURL(`tel:${number}`);
    } catch {
      setFailed(true);
    }
  };
  const show = (visible: boolean) => {
    setFailed(false);
    setOpen(visible);
  };
  return (
    <>
      <HomePanel style={{ paddingVertical: 4 }}>
        <HomeRow testID="home-rescue" icon={{ line: "siren" }} bg={d.redTint} fg={d.red} title={t("rescueEmergencyTitle")} line={line ?? t("homeRescueLine")} onPress={() => show(true)} />
      </HomePanel>
      <BottomSheet visible={open} onClose={() => show(false)} testID="rescue-sheet" error={failed ? `${t("rescueCallErrorTitle")}. ${t("rescueCallErrorBody")}` : null}>
        <SheetTitle>{t("rescueEmergencyTitle")}</SheetTitle>
        <AppText variant="body" style={{ color: d.text2, textAlign: align }}>{t("rescuePanelSubtitle")}</AppText>
        <View style={{ gap: 10 }}>
          {services.map((x) => (
            <HomePanel key={x.number}>
              <HomeRow testID={`rescue-${x.number}`} icon={x.icon} bg={x.bg} fg={x.fg} title={x.title} line={x.line} onPress={() => call(x.number)} end={<Icon name="call-outline" size={22} color={x.fg} />} />
            </HomePanel>
          ))}
        </View>
        <AppText variant="bodySmall" style={{ color: d.muted, textAlign: align }}>{t("rescueCallDisclaimer")}</AppText>
      </BottomSheet>
    </>
  );
}
