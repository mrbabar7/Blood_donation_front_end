// Directories block: the four verified directories (guests can browse them without an account).
// Each card opens the existing guest directory list; the "N listed" line is the real count from the
// directory counts endpoint and only appears once it has loaded (and is above zero).
import React from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import Svg, { Path } from "react-native-svg";
import { F } from "../../theme/fonts";
import { useDesign } from "../../theme/redesign";
import { useLanguage } from "../../context/LanguageContext";
import { OrgType } from "../../api/directory";
import GradientTile from "../GradientTile";
import Icon from "../Icon";

const TYPES: OrgType[] = ["bloodbanks", "hospitals", "ambulances", "ngos"];

function Card({ type, count }: { type: OrgType; count?: number }) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const router = useRouter();
  const align = isRTL ? ("right" as const) : ("left" as const);
  const meta = {
    bloodbanks: { title: t("orgTypeBloodbanks"), desc: t("orgDescBloodbanks"), kind: "red" as const, icon: <Icon symbol="bloodtype" size={24} color="#FFFFFF" /> },
    hospitals: { title: t("orgTypeHospitals"), desc: t("orgDescHospitals"), kind: "teal" as const, icon: <Icon name="medkit-outline" size="medium" color="#FFFFFF" /> },
    ambulances: { title: t("orgTypeAmbulances"), desc: t("orgDescAmbulances"), kind: "amber" as const, icon: <Icon name="location-outline" size="medium" color="#FFFFFF" /> },
    ngos: { title: t("orgTypeNgos"), desc: t("orgDescNgos"), kind: "indigo" as const, icon: <Icon symbol="groups" size={24} color="#FFFFFF" /> },
  }[type];
  const listed = count && count > 0 ? t("guestListedCount").replace("{n}", count.toLocaleString()) : null;
  return (
    <Pressable
      style={{ flex: 1 }}
      accessibilityRole="button"
      accessibilityLabel={meta.title + (listed ? ", " + listed : "")}
      onPress={() => router.push({ pathname: "/guest/directory/[type]" as any, params: { type } })}
    >
      {({ pressed }) => (
        <View
          style={[
            styles.card,
            { backgroundColor: d.surface, borderColor: d.dark ? d.border : "#E3EEEA", transform: [{ scale: pressed ? 0.97 : 1 }] },
            Platform.OS === "ios" ? { shadowColor: "#0A3C32", shadowOpacity: d.dark ? 0.4 : 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 8 } } : { elevation: 2, shadowColor: "#0A3C32" },
          ]}
        >
          <View style={[styles.badge, { backgroundColor: d.okBg, borderColor: d.okBorder }, isRTL ? { left: 10 } : { right: 10 }]}>
            <Svg width={9} height={9} viewBox="0 0 24 24" fill="none" stroke={d.okIcon} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M5 12.500l4.500 4.500L19 7.500" />
            </Svg>
            <Text style={[styles.badgeText, { color: d.okText }]}>{t("verifiedWord")}</Text>
          </View>
          <View style={{ alignSelf: isRTL ? "flex-end" : "flex-start" }}>
            <GradientTile kind={meta.kind} size={42}>
              {meta.icon}
            </GradientTile>
          </View>
          <Text numberOfLines={1} style={[styles.title, isRTL ? styles.titleRTL : null, { color: d.ink, textAlign: align }]}>
            {meta.title}
          </Text>
          <Text numberOfLines={4} style={[styles.desc, { color: d.text2, textAlign: align }]}>
            {meta.desc}
          </Text>
          {listed ? (
            <View style={[styles.listedRow, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
              <View style={[styles.listedDot, { backgroundColor: d.teal }, isRTL ? { marginLeft: 6 } : { marginRight: 6 }]} />
              <Text style={[styles.listedText, { color: d.teal }]}>{listed}</Text>
            </View>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

export default function DirectoryCards({ counts }: { counts: Partial<Record<OrgType, number>> | null }) {
  const { isRTL } = useLanguage();
  const rowDir = isRTL ? ("row-reverse" as const) : ("row" as const);
  return (
    <View>
      {[TYPES.slice(0, 2), TYPES.slice(2)].map((pair, i) => (
        <View key={i} style={[{ flexDirection: rowDir, marginTop: i ? 10 : 0 }]}>
          {pair.map((ty, j) => (
            <View key={ty} style={[{ flex: 1 }, j ? (isRTL ? { marginRight: 10 } : { marginLeft: 10 }) : null]}>
              <Card type={ty} count={counts?.[ty]} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, borderWidth: 1, borderRadius: 22, padding: 12 },
  badge: { position: "absolute", top: 10, flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 9, paddingVertical: 2, paddingLeft: 4, paddingRight: 6, zIndex: 2 },
  badgeText: { fontFamily: F.sansXBold, fontSize: 9, marginLeft: 3, includeFontPadding: false },
  title: { fontFamily: F.displayBold, fontSize: 14, marginTop: 10, marginBottom: 3 },
  titleRTL: { fontFamily: F.sansXBold, fontSize: 15 },
  desc: { fontFamily: F.sans, fontSize: 11, lineHeight: 15.5 },
  listedRow: { alignItems: "center", marginTop: 8 },
  listedDot: { width: 6, height: 6, borderRadius: 3 },
  listedText: { fontFamily: F.sansBold, fontSize: 10.5, includeFontPadding: false },
});
