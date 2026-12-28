// The three services on the Other Services home, for signed-in people and visitors.
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useOrgText } from "../i18n/organizationTranslations";
import { useDesign } from "../theme/redesign";
import type { OrgType } from "../api/directory";
import { BankText, LineIcon, useBankLook } from "./BankKit";

export default function ServiceCards({ onOpen }: { onOpen: (type: OrgType) => void }) {
  const { c, row } = useBankLook();
  const d = useDesign();
  const { t } = useOrgText();
  const cards = [
    { type: "bloodbanks", title: "servicesBloodBanks", body: "servicesBloodBanksBody", icon: "drop", bg: d.garnetTint, fg: d.garnetInk },
    { type: "ambulances", title: "servicesAmbulance", body: "servicesAmbulanceBody", icon: "ambulance", bg: c.amberTint, fg: c.amberInk },
    { type: "hospitals", title: "servicesHospitals", body: "servicesHospitalsBody", icon: "hospital", bg: c.greenTint, fg: c.greenInk },
  ] as const;
  return (
    <>
      {cards.map((x) => (
        <Pressable
          key={x.type}
          testID={`service-${x.type}`}
          onPress={() => onOpen(x.type)}
          accessibilityRole="button"
          accessibilityLabel={t(x.title)}
          accessibilityHint={t(x.body)}
          style={({ pressed }) => [styles.card, { flexDirection: row, backgroundColor: c.surface, borderColor: c.line, opacity: pressed ? 0.8 : 1 }]}
        >
          <View style={[styles.tile, { backgroundColor: x.bg }]}>
            <LineIcon name={x.icon} size={26} color={x.fg} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <BankText size="section" accessibilityRole="text">{t(x.title)}</BankText>
            <BankText>{t(x.body)}</BankText>
          </View>
          <LineIcon name="next" size={20} color={c.muted} />
        </Pressable>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: "center", gap: 14, borderWidth: 1, borderRadius: 18, padding: 16 },
  tile: { width: 56, height: 56, borderRadius: 14, alignItems: "center", justifyContent: "center" },
});
