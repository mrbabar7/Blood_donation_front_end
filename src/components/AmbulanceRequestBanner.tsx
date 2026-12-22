import React, { useCallback, useState } from "react";
import { View, Text, Pressable, StyleSheet, Linking } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import Icon from "./Icon";
import { useDesign } from "../theme/redesign";
import { textStyle } from "../theme/typography";
import { useOrgText } from "../i18n/organizationTranslations";
import { ambulanceTripsApi, MyTrip } from "../api/ambulance";
import { OPEN_TRIP, tripStatusKey } from "../organizations/ambulance";

// Above the ambulance directory: the 1122 emergency line, always, and the person's open
// ambulance request (if any) with its status, so it is one tap away.
export default function AmbulanceRequestBanner({ signedIn }: { signedIn: boolean }) {
  const d = useDesign();
  const { t, isRTL } = useOrgText();
  const router = useRouter();
  const [open, setOpen] = useState<MyTrip | null>(null);
  const [hasAny, setHasAny] = useState(false);
  const rowDir = isRTL ? "row-reverse" : "row";
  const align = isRTL ? "right" : "left";

  useFocusEffect(
    useCallback(() => {
      if (!signedIn) return;
      let alive = true;
      ambulanceTripsApi
        .mine()
        .then((list) => {
          if (!alive) return;
          setHasAny(list.length > 0);
          setOpen(list.find((x) => OPEN_TRIP.includes(x.status)) ?? null);
        })
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, [signedIn]),
  );

  return (
    <View style={{ gap: 8, marginTop: 8 }}>
      <Pressable
        onPress={() => Linking.openURL("tel:1122")}
        accessibilityRole="button"
        style={[styles.row, { flexDirection: rowDir, backgroundColor: d.redTint, borderColor: d.red }]}
      >
        <Icon name="call" size="medium" color={d.red} />
        <Text style={[styles.text, { color: d.ink, textAlign: align }]}>{t("call1122Line")}</Text>
      </Pressable>
      {open ? (
        <Pressable
          onPress={() => router.push({ pathname: "/ambulance-trip/[id]", params: { id: open.id } })}
          accessibilityRole="button"
          style={[styles.row, { flexDirection: rowDir, backgroundColor: d.surface, borderColor: d.teal }]}
        >
          <Icon name="medkit-outline" size="medium" color={d.teal} />
          <Text style={[styles.text, { color: d.ink, textAlign: align }]}>
            {t("yourAmbulanceRequest", { name: open.serviceName, status: t(tripStatusKey(open.status)) })}
          </Text>
          <View style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}>
            <Icon symbol="chevronRight" size="medium" tone="secondary" />
          </View>
        </Pressable>
      ) : hasAny ? (
        <Pressable onPress={() => router.push("/ambulance-trips")} accessibilityRole="button">
          <Text style={[styles.link, { color: d.teal, textAlign: align }]}>{t("pastAmbulanceRequests")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: "center", gap: 10, borderWidth: 1, borderRadius: 12, padding: 12 },
  text: { flex: 1, ...textStyle("bodySmall", "semibold") },
  link: { ...textStyle("bodySmall", "semibold"), paddingVertical: 4 },
});
